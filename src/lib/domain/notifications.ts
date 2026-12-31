import type { NotificationJobType } from '@/types/database';
import { formatInTimeZone } from 'date-fns-tz';

export interface PlannedNotificationJob {
  idempotency_key: string;
  job_type: Exclude<NotificationJobType, 'test'>;
  title: string;
  body: string;
  target_url: string;
  scheduled_for_utc: string;
}

/**
 * Deterministic idempotency key preventing duplicate reminders for the same
 * activity occurrence and reminder type.
 */
export function buildIdempotencyKey(
  occurrenceId: string,
  jobType: NotificationJobType,
  suffix = '0'
): string {
  return `occ:${occurrenceId}:${jobType}:${suffix}`;
}

export function buildNotificationCopy(
  activityName: string,
  jobType: Exclude<NotificationJobType, 'test'>,
  offsetMinutes: number,
  targetQuantity: number,
  targetUnit: string
): { title: string; body: string } {
  const upperName = activityName.toUpperCase();
  const goalText = targetQuantity > 1 ? ` Target: ${targetQuantity} ${targetUnit}.` : '';

  if (jobType === 'pre_reminder') {
    return {
      title: `BEAST MODE — ${upperName}`,
      body: `Your ${activityName.toLowerCase()} session begins in ${offsetMinutes} minutes. Get ready. No excuses.${goalText}`,
    };
  }
  if (jobType === 'snooze') {
    return {
      title: `BEAST MODE — ${upperName} (Snoozed)`,
      body: `Snooze complete. Time to execute ${activityName.toLowerCase()}.${goalText}`,
    };
  }
  return {
    title: `BEAST MODE — ${upperName}`,
    body: `Your ${activityName.toLowerCase()} session starts now. Execute with focus.${goalText}`,
  };
}

/**
 * Computes reminder timestamps (UTC ISO strings) for a given occurrence.
 * Skips reminders that are already meaningfully in the past (grace window: 2 minutes).
 */
export function planOccurrenceReminders(params: {
  occurrenceId: string;
  activityId: string;
  activityName: string;
  scheduledStartUtc: Date | string;
  reminderOffsetMinutes: number;
  sendStartNotification: boolean;
  targetQuantity: number;
  targetUnit: string;
  now?: Date;
}): PlannedNotificationJob[] {
  const start =
    typeof params.scheduledStartUtc === 'string'
      ? new Date(params.scheduledStartUtc)
      : params.scheduledStartUtc;
  const now = params.now ?? new Date();
  const pastGraceMs = 2 * 60_000;
  const jobs: PlannedNotificationJob[] = [];

  if (params.reminderOffsetMinutes > 0) {
    const preTime = new Date(start.getTime() - params.reminderOffsetMinutes * 60_000);
    if (preTime.getTime() >= now.getTime() - pastGraceMs) {
      const { title, body } = buildNotificationCopy(
        params.activityName,
        'pre_reminder',
        params.reminderOffsetMinutes,
        params.targetQuantity,
        params.targetUnit
      );
      jobs.push({
        idempotency_key: buildIdempotencyKey(params.occurrenceId, 'pre_reminder'),
        job_type: 'pre_reminder',
        title,
        body,
        target_url: `/activities/${params.activityId}?occurrence=${params.occurrenceId}`,
        scheduled_for_utc: preTime.toISOString(),
      });
    }
  }

  if (params.sendStartNotification && start.getTime() >= now.getTime() - pastGraceMs) {
    const { title, body } = buildNotificationCopy(
      params.activityName,
      'start_reminder',
      0,
      params.targetQuantity,
      params.targetUnit
    );
    jobs.push({
      idempotency_key: buildIdempotencyKey(params.occurrenceId, 'start_reminder'),
      job_type: 'start_reminder',
      title,
      body,
      target_url: `/activities/${params.activityId}?occurrence=${params.occurrenceId}`,
      scheduled_for_utc: start.toISOString(),
    });
  }

  return jobs;
}

/**
 * Exponential backoff delay in minutes: 1, 2, 4, 8, 16, capped at 60.
 */
export function getRetryBackoffMinutes(attemptNumber: number): number {
  const exp = Math.max(0, attemptNumber - 1);
  return Math.min(60, Math.pow(2, exp));
}

export function getNextRetryTimestamp(attemptNumber: number, now: Date = new Date()): Date {
  return new Date(now.getTime() + getRetryBackoffMinutes(attemptNumber) * 60_000);
}

/**
 * Classifies HTTP status returned by a Web Push service endpoint (FCM, Mozilla, Windows WNS, Apple).
 */
export function classifyPushError(statusCode: number): 'expired' | 'retryable' | 'permanent' {
  if (statusCode === 404 || statusCode === 410) return 'expired';
  if (statusCode === 429 || statusCode >= 500 || statusCode === 0) return 'retryable';
  return 'permanent';
}

export function formatReminderLabel(
  scheduledForUtc: string,
  timezone: string,
  jobType: NotificationJobType
): string {
  const time = formatInTimeZone(new Date(scheduledForUtc), timezone, 'h:mm a');
  if (jobType === 'pre_reminder') return `Pre-reminder at ${time}`;
  if (jobType === 'snooze') return `Snoozed until ${time}`;
  if (jobType === 'start_reminder') return `Start alert at ${time}`;
  return `Test at ${time}`;
}

