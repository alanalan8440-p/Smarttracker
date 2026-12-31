import 'server-only';
import webpush from 'web-push';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { classifyPushError, getNextRetryTimestamp } from '@/lib/domain/notifications';
import { signNotificationActionToken } from '@/lib/security/action-token';
import { isWebPushConfigured } from '@/lib/env';
import type { NotificationJob, NotificationSubscription } from '@/types/database';

function configureVapid() {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || 'mailto:admin@beastmode.app';
  if (!pub || !priv) {
    throw new Error('VAPID keys are not configured on the server.');
  }
  webpush.setVapidDetails(subject, pub, priv);
}

export interface SendPushResult {
  sent: number;
  failed: number;
  expired: number;
  errors: string[];
}

export async function sendPushToSubscriptions(params: {
  userId: string;
  job: Pick<
    NotificationJob,
    'id' | 'idempotency_key' | 'title' | 'body' | 'target_url' | 'occurrence_id' | 'activity_id' | 'attempts'
  >;
  subscriptions: NotificationSubscription[];
  silent?: boolean;
  snoozeMinutes?: number;
}): Promise<SendPushResult> {
  if (!isWebPushConfigured()) {
    return {
      sent: 0,
      failed: params.subscriptions.length,
      expired: 0,
      errors: ['VAPID keys are not configured on the server.'],
    };
  }

  configureVapid();
  const admin = createAdminSupabaseClient();

  let actionToken: string | null = null;
  if (params.job.occurrence_id) {
    try {
      const expiresAt = Math.floor(Date.now() / 1000) + 60 * 60 * 24; // 24h
      actionToken = signNotificationActionToken(params.userId, params.job.occurrence_id, expiresAt);
    } catch {
      actionToken = null;
    }
  }

  const payload = JSON.stringify({
    title: params.job.title,
    body: params.job.body,
    url: params.job.target_url || '/dashboard',
    tag: params.job.idempotency_key,
    requireInteraction: true,
    silent: Boolean(params.silent),
    occurrenceId: params.job.occurrence_id,
    activityId: params.job.activity_id,
    jobId: params.job.id,
    actionToken,
    snoozeMinutes: params.snoozeMinutes ?? 10,
    actions: params.job.occurrence_id
      ? [
          { action: 'start', title: 'Start Activity' },
          { action: 'snooze', title: `Snooze ${params.snoozeMinutes ?? 10} min` },
        ]
      : [{ action: 'start', title: 'Open BEAST MODE' }],
  });

  const result: SendPushResult = { sent: 0, failed: 0, expired: 0, errors: [] };

  for (const sub of params.subscriptions) {
    try {
      const response = await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        payload,
        { TTL: 3600, urgency: 'high' }
      );

      result.sent += 1;

      await admin.from('notification_delivery_logs').insert({
        user_id: params.userId,
        job_id: params.job.id,
        subscription_id: sub.id,
        status: 'sent',
        http_status: response.statusCode ?? 201,
        attempt_number: Math.max(1, params.job.attempts),
        provider_response: { headers: response.headers ?? {} },
      });

      await admin
        .from('notification_subscriptions')
        .update({
          last_success_at: new Date().toISOString(),
          failure_count: 0,
          last_error: null,
        })
        .eq('id', sub.id);
    } catch (err: unknown) {
      const statusCode =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? Number((err as { statusCode: unknown }).statusCode) || 0
          : 0;
      const message = err instanceof Error ? err.message : 'Unknown push delivery failure';
      const classification = classifyPushError(statusCode);
      result.errors.push(`${sub.device_label}: ${message} (HTTP ${statusCode || 'n/a'})`);

      if (classification === 'expired') {
        result.expired += 1;
        await admin
          .from('notification_subscriptions')
          .update({
            is_active: false,
            last_failure_at: new Date().toISOString(),
            last_error: `Subscription expired (HTTP ${statusCode}): ${message}`,
          })
          .eq('id', sub.id);

        await admin.from('notification_delivery_logs').insert({
          user_id: params.userId,
          job_id: params.job.id,
          subscription_id: sub.id,
          status: 'expired',
          http_status: statusCode || null,
          error_message: message,
          attempt_number: Math.max(1, params.job.attempts),
        });
      } else {
        result.failed += 1;
        const nextFailCount = (sub.failure_count ?? 0) + 1;
        await admin
          .from('notification_subscriptions')
          .update({
            failure_count: nextFailCount,
            is_active: nextFailCount < 15, // Auto-deactivate after 15 consecutive failures
            last_failure_at: new Date().toISOString(),
            last_error: message,
          })
          .eq('id', sub.id);

        await admin.from('notification_delivery_logs').insert({
          user_id: params.userId,
          job_id: params.job.id,
          subscription_id: sub.id,
          status: 'failed',
          http_status: statusCode || null,
          error_message: message,
          attempt_number: Math.max(1, params.job.attempts),
        });
      }
    }
  }

  return result;
}

export async function dispatchDueNotificationJobs(limit = 50) {
  const admin = createAdminSupabaseClient();
  const workerId = `node-${process.pid}-${Date.now()}`;

  const { data: claimedJobs, error: claimError } = await admin.rpc(
    'claim_due_notification_jobs',
    {
      p_limit: limit,
      p_worker_id: workerId,
    }
  );

  if (claimError) {
    throw new Error(`Failed to claim due jobs: ${claimError.message}`);
  }

  const jobs = (claimedJobs ?? []) as NotificationJob[];
  let sentCount = 0;
  let failedCount = 0;
  let skippedCount = 0;
  let expiredSubsCount = 0;

  for (const job of jobs) {
    // Check user notification settings & activity/occurrence state before sending
    const [{ data: settings }, { data: subs }] = await Promise.all([
      admin
        .from('user_settings')
        .select('notifications_enabled, notification_sound, snooze_duration_minutes')
        .eq('user_id', job.user_id)
        .maybeSingle(),
      admin
        .from('notification_subscriptions')
        .select('*')
        .eq('user_id', job.user_id)
        .eq('is_active', true),
    ]);

    if (settings && !settings.notifications_enabled && job.job_type !== 'test') {
      await admin
        .from('notification_jobs')
        .update({
          status: 'skipped',
          last_error: 'User disabled notifications in settings',
          locked_at: null,
          locked_by: null,
        })
        .eq('id', job.id);
      skippedCount += 1;
      continue;
    }

    // Skip if activity is paused or occurrence already completed/skipped
    if (job.activity_id) {
      const { data: activity } = await admin
        .from('activities')
        .select('is_active')
        .eq('id', job.activity_id)
        .maybeSingle();
      if (activity && !activity.is_active) {
        await admin
          .from('notification_jobs')
          .update({
            status: 'cancelled',
            last_error: 'Activity is paused',
            locked_at: null,
            locked_by: null,
          })
          .eq('id', job.id);
        skippedCount += 1;
        continue;
      }
    }

    if (job.occurrence_id) {
      const { data: occ } = await admin
        .from('activity_occurrences')
        .select('status')
        .eq('id', job.occurrence_id)
        .maybeSingle();
      if (occ && (occ.status === 'completed' || occ.status === 'skipped' || occ.status === 'paused')) {
        await admin
          .from('notification_jobs')
          .update({
            status: 'cancelled',
            last_error: `Occurrence already ${occ.status}`,
            locked_at: null,
            locked_by: null,
          })
          .eq('id', job.id);
        skippedCount += 1;
        continue;
      }
    }

    const activeSubs = (subs ?? []) as NotificationSubscription[];
    if (activeSubs.length === 0) {
      await admin
        .from('notification_jobs')
        .update({
          status: 'skipped',
          last_error: 'No active push subscriptions for user',
          locked_at: null,
          locked_by: null,
        })
        .eq('id', job.id);
      await admin.from('notification_delivery_logs').insert({
        user_id: job.user_id,
        job_id: job.id,
        status: 'skipped',
        error_message: 'No active push subscriptions registered',
        attempt_number: Math.max(1, job.attempts),
      });
      skippedCount += 1;
      continue;
    }

    const sendResult = await sendPushToSubscriptions({
      userId: job.user_id,
      job,
      subscriptions: activeSubs,
      silent: settings ? !settings.notification_sound : false,
      snoozeMinutes: settings?.snooze_duration_minutes ?? 10,
    });

    expiredSubsCount += sendResult.expired;

    if (sendResult.sent > 0) {
      sentCount += 1;
      await admin
        .from('notification_jobs')
        .update({
          status: 'sent',
          sent_at: new Date().toISOString(),
          locked_at: null,
          locked_by: null,
          last_error: null,
        })
        .eq('id', job.id);
    } else {
      failedCount += 1;
      const reachedMax = job.attempts >= job.max_attempts;
      await admin
        .from('notification_jobs')
        .update({
          status: 'failed',
          next_retry_at: reachedMax ? null : getNextRetryTimestamp(job.attempts).toISOString(),
          locked_at: null,
          locked_by: null,
          last_error: sendResult.errors.join('; ') || 'Delivery failed',
        })
        .eq('id', job.id);
    }
  }

  return {
    claimed: jobs.length,
    sent: sentCount,
    failed: failedCount,
    skipped: skippedCount,
    expiredSubscriptions: expiredSubsCount,
    workerId,
  };
}

