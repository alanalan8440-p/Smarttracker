// BEAST MODE — Supabase Edge Function: dispatch-notifications
// Optional alternative/companion to the Next.js /api/notifications/dispatch endpoint.
// Deploy with: supabase functions deploy dispatch-notifications
// Secrets required:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, CRON_SECRET,
//   APP_URL (optional, defaults to relative path)
//
// NOTE: Web Push encryption in Deno Edge Functions works best with an npm specifier
// (npm:web-push). Ensure your Supabase Edge runtime supports npm specifiers.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const VAPID_PUBLIC_KEY = Deno.env.get('NEXT_PUBLIC_VAPID_PUBLIC_KEY') ?? '';
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@beastmode.app';
const CRON_SECRET = Deno.env.get('CRON_SECRET') ?? '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

function getBackoffMinutes(attempt: number): number {
  return Math.min(60, Math.pow(2, Math.max(0, attempt - 1)));
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 });
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  if (!CRON_SECRET || authHeader !== `Bearer ${CRON_SECRET}`) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return new Response(JSON.stringify({ error: 'Missing required server secrets' }), { status: 500 });
  }

  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const workerId = `edge-${crypto.randomUUID().slice(0, 8)}`;

  const { data: jobs, error: claimError } = await supabase.rpc('claim_due_notification_jobs', {
    p_limit: 50,
    p_worker_id: workerId,
  });

  if (claimError) {
    return new Response(JSON.stringify({ error: claimError.message }), { status: 500 });
  }

  let sent = 0;
  let failed = 0;
  let expired = 0;

  for (const job of jobs ?? []) {
    const { data: subs } = await supabase
      .from('notification_subscriptions')
      .select('*')
      .eq('user_id', job.user_id)
      .eq('is_active', true);

    if (!subs || subs.length === 0) {
      await supabase
        .from('notification_jobs')
        .update({ status: 'skipped', last_error: 'No active push subscriptions', locked_at: null, locked_by: null })
        .eq('id', job.id);
      continue;
    }

    let jobDelivered = false;
    let lastErr = '';

    for (const sub of subs) {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          JSON.stringify({
            title: job.title,
            body: job.body,
            url: job.target_url,
            tag: job.idempotency_key,
            occurrenceId: job.occurrence_id,
            activityId: job.activity_id,
            jobId: job.id,
          }),
          { TTL: 3600 }
        );

        jobDelivered = true;
        sent += 1;

        await supabase.from('notification_delivery_logs').insert({
          user_id: job.user_id,
          job_id: job.id,
          subscription_id: sub.id,
          status: 'sent',
          http_status: 201,
          attempt_number: job.attempts,
        });

        await supabase
          .from('notification_subscriptions')
          .update({ last_success_at: new Date().toISOString(), failure_count: 0 })
          .eq('id', sub.id);
      } catch (err: unknown) {
        const statusCode = (err as { statusCode?: number })?.statusCode ?? 0;
        const message = err instanceof Error ? err.message : 'Push delivery error';
        lastErr = message;

        const isExpired = statusCode === 404 || statusCode === 410;
        if (isExpired) {
          expired += 1;
          await supabase
            .from('notification_subscriptions')
            .update({ is_active: false, last_failure_at: new Date().toISOString(), last_error: message })
            .eq('id', sub.id);
        } else {
          failed += 1;
          await supabase
            .from('notification_subscriptions')
            .update({
              failure_count: (sub.failure_count ?? 0) + 1,
              last_failure_at: new Date().toISOString(),
              last_error: message,
            })
            .eq('id', sub.id);
        }

        await supabase.from('notification_delivery_logs').insert({
          user_id: job.user_id,
          job_id: job.id,
          subscription_id: sub.id,
          status: isExpired ? 'expired' : 'failed',
          http_status: statusCode || null,
          error_message: message,
          attempt_number: job.attempts,
        });
      }
    }

    if (jobDelivered) {
      await supabase
        .from('notification_jobs')
        .update({ status: 'sent', sent_at: new Date().toISOString(), locked_at: null, locked_by: null, last_error: null })
        .eq('id', job.id);
    } else {
      const retryAt = new Date(Date.now() + getBackoffMinutes(job.attempts) * 60_000).toISOString();
      await supabase
        .from('notification_jobs')
        .update({
          status: 'failed',
          next_retry_at: retryAt,
          locked_at: null,
          locked_by: null,
          last_error: lastErr || 'All active subscriptions failed',
        })
        .eq('id', job.id);
    }
  }

  return new Response(
    JSON.stringify({ ok: true, claimed: jobs?.length ?? 0, sent, failed, expired, workerId }),
    { headers: { 'Content-Type': 'application/json' } }
  );
});

