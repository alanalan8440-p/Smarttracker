import { describe, expect, it } from 'vitest';
import {
  addDaysToLocalDate,
  diffLocalDays,
  generateOccurrencesInRange,
  getNextIntervalOccurrence,
  isScheduledOnDate,
  localDateTimeToUtc,
  utcToLocalParts,
} from './recurrence';

describe('recurrence engine', () => {
  it('calculates calendar date arithmetic without DST drift', () => {
    expect(addDaysToLocalDate('2026-03-07', 3)).toBe('2026-03-10');
    expect(diffLocalDays('2026-03-10', '2026-03-07')).toBe(3);
    expect(getNextIntervalOccurrence('2026-12-30', 3)).toBe('2027-01-02');
  });

  it('schedules every-3-day activities strictly from anchor date, not weekdays', () => {
    const rule = {
      recurrence_type: 'every_n_days' as const,
      recurrence_interval: 3,
      anchor_date: '2026-12-30',
      is_active: true,
    };

    expect(isScheduledOnDate(rule, '2026-12-29')).toBe(false);
    expect(isScheduledOnDate(rule, '2026-12-30')).toBe(true);
    expect(isScheduledOnDate(rule, '2026-12-31')).toBe(false);
    expect(isScheduledOnDate(rule, '2027-01-01')).toBe(false);
    expect(isScheduledOnDate(rule, '2027-01-02')).toBe(true);
    expect(isScheduledOnDate(rule, '2027-01-05')).toBe(true);
  });

  it('skips dates when activity is paused', () => {
    const pausedRule = {
      recurrence_type: 'daily' as const,
      recurrence_interval: 1,
      anchor_date: '2026-12-01',
      is_active: false,
    };
    expect(isScheduledOnDate(pausedRule, '2026-12-30')).toBe(false);

    const pausedUntil = {
      recurrence_type: 'daily' as const,
      recurrence_interval: 1,
      anchor_date: '2026-12-01',
      is_active: true,
      paused_until: '2026-12-31',
    };
    expect(isScheduledOnDate(pausedUntil, '2026-12-30')).toBe(false);
    expect(isScheduledOnDate(pausedUntil, '2027-01-01')).toBe(true);
  });

  it('handles Asia/Kolkata (+05:30) conversions accurately', () => {
    const utc = localDateTimeToUtc('2026-12-30', '05:00', 'Asia/Kolkata');
    expect(utc.toISOString()).toBe('2026-12-29T23:30:00.000Z');

    const parts = utcToLocalParts(utc, 'Asia/Kolkata');
    expect(parts.localDate).toBe('2026-12-30');
    expect(parts.timeHHMM).toBe('05:00');
  });

  it('handles America/New_York DST spring-forward transition accurately', () => {
    // 2026-03-08 is DST spring-forward in America/New_York (EST -05:00 -> EDT -04:00)
    const beforeDst = localDateTimeToUtc('2026-03-07', '09:00', 'America/New_York');
    const afterDst = localDateTimeToUtc('2026-03-09', '09:00', 'America/New_York');
    expect(beforeDst.toISOString()).toBe('2026-03-07T14:00:00.000Z'); // UTC-5
    expect(afterDst.toISOString()).toBe('2026-03-09T13:00:00.000Z'); // UTC-4
  });

  it('generates occurrences across a date range for every-3-days rule', () => {
    const occs = generateOccurrencesInRange(
      {
        id: 'act-1',
        recurrence_type: 'every_n_days',
        recurrence_interval: 3,
        recurrence_weekdays: null,
        anchor_date: '2026-12-30',
        scheduled_time: '19:00:00',
        duration_minutes: 30,
        target_quantity: 1,
        is_active: true,
        paused_until: null,
      },
      '2026-12-30',
      '2027-01-06',
      'Asia/Kolkata'
    );
    expect(occs.map((o) => o.local_date)).toEqual(['2026-12-30', '2027-01-02', '2027-01-05']);
  });
});

