import { describe, expect, it } from 'vitest';
import {
  buildIdempotencyKey,
  classifyPushError,
  getRetryBackoffMinutes,
  planOccurrenceReminders,
} from './notifications';
import { computeEffectiveStatus } from './activity-status';

describe('notification scheduling & deduplication', () => {
  it('generates deterministic idempotency keys per occurrence and reminder type', () => {
    const k1 = buildIdempotencyKey('occ-123', 'pre_reminder');
    const k2 = buildIdempotencyKey('occ-123', 'pre_reminder');
    const k3 = buildIdempotencyKey('occ-123', 'start_reminder');
    expect(k1).toBe(k2);
    expect(k1).not.toBe(k3);
  });

  it('plans 4:50 AM pre-reminder and 5:00 AM start alert for 5:00 AM exercise', () => {
    const startUtc = new Date('2026-12-29T23:30:00.000Z'); // 5:00 AM IST
    const now = new Date('2026-12-29T22:00:00.000Z');

    const jobs = planOccurrenceReminders({
      occurrenceId: 'occ-ex',
      activityId: 'act-ex',
      activityName: 'Exercise',
      scheduledStartUtc: startUtc,
      reminderOffsetMinutes: 10,
      sendStartNotification: true,
      targetQuantity: 1,
      targetUnit: 'session',
      now,
    });

    expect(jobs).toHaveLength(2);
    expect(jobs[0]?.job_type).toBe('pre_reminder');
    expect(jobs[0]?.scheduled_for_utc).toBe('2026-12-29T23:20:00.000Z'); // 4:50 AM IST
    expect(jobs[0]?.title).toBe('BEAST MODE — EXERCISE');
    expect(jobs[1]?.job_type).toBe('start_reminder');
    expect(jobs[1]?.scheduled_for_utc).toBe('2026-12-29T23:30:00.000Z'); // 5:00 AM IST
  });

  it('skips past reminders and keeps upcoming ones', () => {
    const startUtc = new Date('2026-12-30T10:00:00.000Z');
    const now = new Date('2026-12-30T09:56:00.000Z'); // 4 min before start -> pre already missed

    const jobs = planOccurrenceReminders({
      occurrenceId: 'occ-2',
      activityId: 'act-2',
      activityName: 'Reading',
      scheduledStartUtc: startUtc,
      reminderOffsetMinutes: 10,
      sendStartNotification: true,
      targetQuantity: 1,
      targetUnit: 'session',
      now,
    });

    expect(jobs).toHaveLength(1);
    expect(jobs[0]?.job_type).toBe('start_reminder');
  });

  it('classifies push HTTP errors and computes exponential backoff', () => {
    expect(classifyPushError(410)).toBe('expired');
    expect(classifyPushError(404)).toBe('expired');
    expect(classifyPushError(429)).toBe('retryable');
    expect(classifyPushError(503)).toBe('retryable');
    expect(classifyPushError(401)).toBe('permanent');

    expect(getRetryBackoffMinutes(1)).toBe(1);
    expect(getRetryBackoffMinutes(2)).toBe(2);
    expect(getRetryBackoffMinutes(3)).toBe(4);
    expect(getRetryBackoffMinutes(10)).toBe(60);
  });

  it('computes effective activity status accurately', () => {
    const base = {
      storedStatus: 'upcoming' as const,
      scheduledStartUtc: '2026-12-30T10:00:00.000Z',
      scheduledEndUtc: '2026-12-30T11:00:00.000Z',
      completedQuantity: 0,
      targetQuantity: 1,
      isActive: true,
    };

    expect(computeEffectiveStatus({ ...base, now: new Date('2026-12-30T08:00:00.000Z') })).toBe('upcoming');
    expect(computeEffectiveStatus({ ...base, now: new Date('2026-12-30T09:45:00.000Z') })).toBe('due_soon');
    expect(computeEffectiveStatus({ ...base, now: new Date('2026-12-30T10:15:00.000Z') })).toBe('in_progress');
    expect(computeEffectiveStatus({ ...base, now: new Date('2026-12-30T13:00:00.000Z') })).toBe('missed');
    expect(
      computeEffectiveStatus({ ...base, storedStatus: 'completed', now: new Date('2026-12-30T13:00:00.000Z') })
    ).toBe('completed');
    expect(
      computeEffectiveStatus({ ...base, isActive: false, now: new Date('2026-12-30T10:15:00.000Z') })
    ).toBe('paused');
  });
});

