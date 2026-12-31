import { fromZonedTime, toZonedTime, formatInTimeZone } from 'date-fns-tz';
import type { Activity, RecurrenceType } from '@/types/database';

/**
 * Pure calendar-date arithmetic (YYYY-MM-DD) completely immune to DST and server local timezone.
 */
export function parseLocalDate(dateStr: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    throw new Error(`Invalid local date format (expected YYYY-MM-DD): ${dateStr}`);
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

export function toEpochDay(dateStr: string): number {
  const { year, month, day } = parseLocalDate(dateStr);
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

export function fromEpochDay(epochDay: number): string {
  const dt = new Date(epochDay * 86_400_000);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToLocalDate(dateStr: string, days: number): string {
  return fromEpochDay(toEpochDay(dateStr) + days);
}

export function diffLocalDays(laterDate: string, earlierDate: string): number {
  return toEpochDay(laterDate) - toEpochDay(earlierDate);
}

export function getWeekdayOfLocalDate(dateStr: string): number {
  const { year, month, day } = parseLocalDate(dateStr);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0=Sun..6=Sat
}

export function getTodayLocalDate(timezone: string, now: Date = new Date()): string {
  return formatInTimeZone(now, timezone, 'yyyy-MM-dd');
}

export function normalizeTimeString(timeStr: string): string {
  const parts = timeStr.split(':');
  const hh = String(Math.min(23, Math.max(0, Number(parts[0] ?? 0)))).padStart(2, '0');
  const mm = String(Math.min(59, Math.max(0, Number(parts[1] ?? 0)))).padStart(2, '0');
  const ss = String(Math.min(59, Math.max(0, Number(parts[2] ?? 0)))).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

/**
 * Converts a user's local calendar date + wall-clock time (in their IANA timezone)
 * to a UTC Date, properly respecting Daylight Saving Time transitions.
 */
export function localDateTimeToUtc(localDate: string, timeStr: string, timezone: string): Date {
  const normalized = normalizeTimeString(timeStr);
  return fromZonedTime(`${localDate}T${normalized}`, timezone);
}

/**
 * Formats a UTC instant as a local date & time in the user's timezone.
 */
export function utcToLocalParts(utcDate: Date | string, timezone: string): {
  localDate: string;
  timeHHMM: string;
  displayTime: string;
} {
  const d = typeof utcDate === 'string' ? new Date(utcDate) : utcDate;
  return {
    localDate: formatInTimeZone(d, timezone, 'yyyy-MM-dd'),
    timeHHMM: formatInTimeZone(d, timezone, 'HH:mm'),
    displayTime: formatInTimeZone(d, timezone, 'h:mm a'),
  };
}

export interface RecurrenceRule {
  recurrence_type: RecurrenceType;
  recurrence_interval: number;
  recurrence_weekdays?: number[] | null;
  anchor_date: string;
  is_active: boolean;
  paused_until?: string | null;
}

/**
 * Determines whether an activity is scheduled on `targetLocalDate`.
 * For `every_n_days`, recurrence is strictly calculated from `anchor_date`
 * (the initial/previous scheduled occurrence), NOT weekday numbers.
 */
export function isScheduledOnDate(rule: RecurrenceRule, targetLocalDate: string): boolean {
  if (!rule.is_active) return false;
  if (rule.paused_until && targetLocalDate <= rule.paused_until) return false;

  const delta = diffLocalDays(targetLocalDate, rule.anchor_date);

  switch (rule.recurrence_type) {
    case 'daily':
      return delta >= 0;
    case 'once':
      return delta === 0;
    case 'every_n_days': {
      const interval = Math.max(1, rule.recurrence_interval);
      if (delta < 0) return false;
      return delta % interval === 0;
    }
    case 'weekly': {
      if (delta < 0) return false;
      const weekday = getWeekdayOfLocalDate(targetLocalDate);
      if (!rule.recurrence_weekdays || rule.recurrence_weekdays.length === 0) {
        return weekday === getWeekdayOfLocalDate(rule.anchor_date);
      }
      return rule.recurrence_weekdays.includes(weekday);
    }
    default:
      return false;
  }
}

/**
 * Computes the next scheduled local date strictly on or after `fromLocalDate`,
 * optionally using `lastScheduledDate` as the reference anchor for every_n_days.
 */
export function getNextScheduledDate(
  rule: RecurrenceRule,
  fromLocalDate: string,
  maxSearchDays = 365
): string | null {
  if (!rule.is_active) return null;
  for (let offset = 0; offset <= maxSearchDays; offset++) {
    const candidate = addDaysToLocalDate(fromLocalDate, offset);
    if (isScheduledOnDate(rule, candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Given a previous scheduled occurrence date and an interval, computes the next occurrence date.
 * Used for explicit "every 3 days from previous occurrence" semantics.
 */
export function getNextIntervalOccurrence(previousScheduledDate: string, intervalDays: number): string {
  return addDaysToLocalDate(previousScheduledDate, Math.max(1, intervalDays));
}

export interface PlannedOccurrence {
  activity_id: string;
  local_date: string;
  scheduled_start_utc: string;
  scheduled_end_utc: string;
  timezone: string;
  target_quantity: number;
}

/**
 * Generates planned occurrences for an activity over an inclusive local date range.
 */
export function generateOccurrencesInRange(
  activity: Pick<
    Activity,
    | 'id'
    | 'recurrence_type'
    | 'recurrence_interval'
    | 'recurrence_weekdays'
    | 'anchor_date'
    | 'scheduled_time'
    | 'duration_minutes'
    | 'target_quantity'
    | 'is_active'
    | 'paused_until'
  >,
  startLocalDate: string,
  endLocalDate: string,
  timezone: string
): PlannedOccurrence[] {
  const days = diffLocalDays(endLocalDate, startLocalDate);
  if (days < 0) return [];

  const results: PlannedOccurrence[] = [];
  for (let i = 0; i <= days; i++) {
    const localDate = addDaysToLocalDate(startLocalDate, i);
    if (!isScheduledOnDate(activity, localDate)) continue;

    const startUtc = localDateTimeToUtc(localDate, activity.scheduled_time, timezone);
    const endUtc = new Date(startUtc.getTime() + activity.duration_minutes * 60_000);

    results.push({
      activity_id: activity.id,
      local_date: localDate,
      scheduled_start_utc: startUtc.toISOString(),
      scheduled_end_utc: endUtc.toISOString(),
      timezone,
      target_quantity: activity.target_quantity,
    });
  }
  return results;
}

/**
 * Returns local calendar hour/minute in the user's timezone for display clocks.
 */
export function getLocalNowInfo(timezone: string, now: Date = new Date()): {
  localDate: string;
  weekdayName: string;
  displayDate: string;
  displayTime: string;
  zoned: Date;
} {
  return {
    localDate: formatInTimeZone(now, timezone, 'yyyy-MM-dd'),
    weekdayName: formatInTimeZone(now, timezone, 'EEEE'),
    displayDate: formatInTimeZone(now, timezone, 'd MMMM yyyy'),
    displayTime: formatInTimeZone(now, timezone, 'hh:mm:ss a'),
    zoned: toZonedTime(now, timezone),
  };
}

/**
 * Returns the Monday local date (YYYY-MM-DD) for the week containing `localDate`.
 */
export function getWeekStartMonday(localDate: string): string {
  const wd = getWeekdayOfLocalDate(localDate); // 0=Sun..6=Sat
  const offset = wd === 0 ? -6 : 1 - wd;
  return addDaysToLocalDate(localDate, offset);
}

