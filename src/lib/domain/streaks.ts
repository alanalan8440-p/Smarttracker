import { diffLocalDays } from './recurrence';
import type { OccurrenceStatus } from '@/types/database';

export interface StreakOccurrence {
  local_date: string;
  status: OccurrenceStatus;
  is_rest_day?: boolean;
  /** Optional flag marking days excluded due to system outage or notification failure */
  excused_system_issue?: boolean;
}

export interface StreakResult {
  currentStreak: number;
  longestStreak: number;
  totalScheduled: number;
  totalCompleted: number;
  consistencyPercent: number;
}

/**
 * Computes activity-level streak across its scheduled occurrences using local calendar dates.
 * Rules:
 * - Paused, rest days, skipped-rest, and excused system-issue days do NOT break streaks.
 * - Today's incomplete occurrence does NOT break the current streak (day is still active).
 * - Multiple occurrences on the same local date are aggregated: day counts as completed
 *   only if all non-excluded occurrences on that date are completed.
 */
export function calculateStreak(
  occurrences: StreakOccurrence[],
  todayLocalDate: string
): StreakResult {
  if (occurrences.length === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      totalScheduled: 0,
      totalCompleted: 0,
      consistencyPercent: 0,
    };
  }

  // Group by local_date
  const byDate = new Map<string, StreakOccurrence[]>();
  for (const occ of occurrences) {
    const list = byDate.get(occ.local_date) ?? [];
    list.push(occ);
    byDate.set(occ.local_date, list);
  }

  const sortedDates = Array.from(byDate.keys()).sort((a, b) => diffLocalDays(a, b));

  let totalScheduled = 0;
  let totalCompleted = 0;
  let longestStreak = 0;
  let running = 0;

  // Evaluate each date chronologically for longest streak
  const dateOutcome = new Map<string, 'completed' | 'excluded' | 'pending_today' | 'missed'>();

  for (const date of sortedDates) {
    const dayItems = byDate.get(date) ?? [];
    const activeItems = dayItems.filter(
      (i) =>
        !i.is_rest_day &&
        !i.excused_system_issue &&
        i.status !== 'paused' &&
        i.status !== 'skipped'
    );

    if (activeItems.length === 0) {
      dateOutcome.set(date, 'excluded');
      continue;
    }

    const allCompleted = activeItems.every((i) => i.status === 'completed');
    const isFuture = diffLocalDays(date, todayLocalDate) > 0;
    const isToday = date === todayLocalDate;

    if (isFuture) {
      dateOutcome.set(date, 'excluded');
      continue;
    }

    totalScheduled += activeItems.length;
    totalCompleted += activeItems.filter((i) => i.status === 'completed').length;

    if (allCompleted) {
      dateOutcome.set(date, 'completed');
      running += 1;
      if (running > longestStreak) longestStreak = running;
    } else if (isToday) {
      // Do not break streak for today while it's still in progress
      dateOutcome.set(date, 'pending_today');
    } else {
      dateOutcome.set(date, 'missed');
      running = 0;
    }
  }

  // Current streak walks backwards from the latest date <= today
  let currentStreak = 0;
  for (let i = sortedDates.length - 1; i >= 0; i--) {
    const date = sortedDates[i]!;
    if (diffLocalDays(date, todayLocalDate) > 0) continue;
    const outcome = dateOutcome.get(date);
    if (outcome === 'excluded' || outcome === 'pending_today') continue;
    if (outcome === 'completed') {
      currentStreak += 1;
    } else {
      break;
    }
  }

  const consistencyPercent =
    totalScheduled === 0 ? 0 : Math.round((totalCompleted / totalScheduled) * 100);

  return {
    currentStreak,
    longestStreak,
    totalScheduled,
    totalCompleted,
    consistencyPercent,
  };
}

