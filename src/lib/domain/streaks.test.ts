import { describe, expect, it } from 'vitest';
import { calculateStreak } from './streaks';

describe('streak calculation', () => {
  it('computes current and longest streaks cleanly', () => {
    const res = calculateStreak(
      [
        { local_date: '2026-12-25', status: 'completed' },
        { local_date: '2026-12-26', status: 'completed' },
        { local_date: '2026-12-27', status: 'missed' },
        { local_date: '2026-12-28', status: 'completed' },
        { local_date: '2026-12-29', status: 'completed' },
        { local_date: '2026-12-30', status: 'upcoming' }, // today still active
      ],
      '2026-12-30'
    );
    expect(res.currentStreak).toBe(2);
    expect(res.longestStreak).toBe(2);
    expect(res.totalCompleted).toBe(4);
    expect(res.totalScheduled).toBe(6);
  });

  it('does not break streaks on rest days, paused days, or excused outages', () => {
    const res = calculateStreak(
      [
        { local_date: '2026-12-26', status: 'completed' },
        { local_date: '2026-12-27', status: 'paused' },
        { local_date: '2026-12-28', status: 'missed', is_rest_day: true },
        { local_date: '2026-12-29', status: 'missed', excused_system_issue: true },
        { local_date: '2026-12-30', status: 'completed' },
      ],
      '2026-12-30'
    );
    expect(res.currentStreak).toBe(2);
    expect(res.longestStreak).toBe(2);
    expect(res.consistencyPercent).toBe(100);
  });

  it('returns zeros when no occurrences exist', () => {
    expect(calculateStreak([], '2026-12-30')).toEqual({
      currentStreak: 0,
      longestStreak: 0,
      totalScheduled: 0,
      totalCompleted: 0,
      consistencyPercent: 0,
    });
  });
});

