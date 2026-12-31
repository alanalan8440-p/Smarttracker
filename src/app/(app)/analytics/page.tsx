import { createServerSupabaseClient } from '@/lib/supabase/server';
import { addDaysToLocalDate, getTodayLocalDate, getWeekStartMonday } from '@/lib/domain/recurrence';
import { calculateStreak } from '@/lib/domain/streaks';
import { CATEGORY_LABELS } from '@/lib/utils';
import { AnalyticsClient } from '@/components/analytics/analytics-client';
import { formatInTimeZone } from 'date-fns-tz';
import type { ActivityCategory, WeeklyReview } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function AnalyticsPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: settings } = await supabase
    .from('user_settings')
    .select('timezone')
    .eq('user_id', user.id)
    .maybeSingle();

  const timezone = settings?.timezone ?? 'Asia/Kolkata';
  const today = getTodayLocalDate(timezone);
  const start30 = addDaysToLocalDate(today, -29);
  const start7 = addDaysToLocalDate(today, -6);
  const start90 = addDaysToLocalDate(today, -90);
  const weekStart = getWeekStartMonday(today);

  const [
    { data: occs },
    { data: exerciseLogs },
    { data: codingLogs },
    { data: readingLogs },
    { data: germanLogs },
    { data: topics },
    { data: progress },
    { data: certs },
    { data: review },
  ] = await Promise.all([
    supabase
      .from('activity_occurrences')
      .select('local_date, status, is_rest_day, activity:activities(category)')
      .eq('user_id', user.id)
      .gte('local_date', start90)
      .lte('local_date', today),
    supabase
      .from('exercise_logs')
      .select('duration_minutes, local_date')
      .eq('user_id', user.id)
      .gte('local_date', start7),
    supabase
      .from('coding_logs')
      .select('local_date, status')
      .eq('user_id', user.id)
      .eq('status', 'completed')
      .gte('local_date', start30),
    supabase
      .from('reading_logs')
      .select('pages_read, local_date')
      .eq('user_id', user.id)
      .gte('local_date', start7),
    supabase
      .from('german_logs')
      .select('listening_minutes, speaking_minutes, local_date')
      .eq('user_id', user.id)
      .gte('local_date', start7),
    supabase.from('learning_topics').select('id').eq('user_id', user.id),
    supabase.from('learning_progress').select('status').eq('user_id', user.id),
    supabase.from('certification_records').select('status, result_verified, progress_percent').eq('user_id', user.id),
    supabase
      .from('weekly_reviews')
      .select('*')
      .eq('user_id', user.id)
      .eq('week_start_date', weekStart)
      .maybeSingle(),
  ]);

  type RawOcc = {
    local_date: string;
    status: 'upcoming' | 'due_soon' | 'in_progress' | 'completed' | 'missed' | 'skipped' | 'paused';
    is_rest_day: boolean;
    activity: { category: ActivityCategory } | { category: ActivityCategory }[] | null;
  };
  const allOccs = (occs ?? []) as RawOcc[];
  const streak = calculateStreak(allOccs, today);

  // 30-day trend
  const trend30 = [];
  for (let i = 0; i < 30; i++) {
    const d = addDaysToLocalDate(start30, i);
    const items = allOccs.filter(
      (o) => o.local_date === d && !o.is_rest_day && o.status !== 'paused' && o.status !== 'skipped'
    );
    const completed = items.filter((o) => o.status === 'completed').length;
    const missed = items.filter((o) => o.status === 'missed').length;
    trend30.push({
      date: d,
      label: formatInTimeZone(new Date(`${d}T12:00:00Z`), 'UTC', 'd MMM'),
      completed,
      missed,
      pct: items.length === 0 ? 0 : Math.round((completed / items.length) * 100),
    });
  }

  // Daily/Weekly/Monthly metrics
  const todayItems = trend30[trend30.length - 1] ?? { completed: 0, missed: 0, pct: 0 };
  const weekItems = allOccs.filter(
    (o) => o.local_date >= start7 && !o.is_rest_day && o.status !== 'paused' && o.status !== 'skipped'
  );
  const monthItems = allOccs.filter(
    (o) => o.local_date >= start30 && !o.is_rest_day && o.status !== 'paused' && o.status !== 'skipped'
  );

  const weeklyConsistency =
    weekItems.length === 0
      ? 0
      : Math.round((weekItems.filter((o) => o.status === 'completed').length / weekItems.length) * 100);
  const monthlyConsistency =
    monthItems.length === 0
      ? 0
      : Math.round(
          (monthItems.filter((o) => o.status === 'completed').length / monthItems.length) * 100
        );

  // Category breakdown (30d)
  const catStats = new Map<ActivityCategory, { completed: number; total: number }>();
  for (const o of monthItems) {
    const actObj = Array.isArray(o.activity) ? o.activity[0] : o.activity;
    const cat = actObj?.category ?? 'general';
    const curr = catStats.get(cat) ?? { completed: 0, total: 0 };
    curr.total += 1;
    if (o.status === 'completed') curr.completed += 1;
    catStats.set(cat, curr);
  }
  const categoryBreakdown = Array.from(catStats.entries())
    .map(([cat, s]) => ({
      category: CATEGORY_LABELS[cat],
      completed: s.completed,
      total: s.total,
      pct: s.total === 0 ? 0 : Math.round((s.completed / s.total) * 100),
    }))
    .sort((a, b) => b.pct - a.pct);

  const certList = certs ?? [];
  const certAvgProgress =
    certList.length === 0
      ? 0
      : Math.round(certList.reduce((acc, c) => acc + c.progress_percent, 0) / certList.length);

  return (
    <AnalyticsClient
      todayLocalDate={today}
      weekStartDate={weekStart}
      trend30={trend30}
      categoryBreakdown={categoryBreakdown}
      summary={{
        dailyPct: todayItems.pct,
        dailyCompleted: todayItems.completed,
        dailyMissed: todayItems.missed,
        weeklyConsistency,
        monthlyConsistency,
        currentStreak: streak.currentStreak,
        longestStreak: streak.longestStreak,
        exerciseSessionsWeek: (exerciseLogs ?? []).length,
        exerciseMinutesWeek: (exerciseLogs ?? []).reduce((a, e) => a + e.duration_minutes, 0),
        codingTotalWeek: (codingLogs ?? []).filter((c) => c.local_date >= start7).length,
        codingTotalMonth: (codingLogs ?? []).length,
        pagesReadWeek: (readingLogs ?? []).reduce((a, r) => a + r.pages_read, 0),
        germanMinutesWeek: (germanLogs ?? []).reduce(
          (a, g) => a + g.listening_minutes + g.speaking_minutes,
          0
        ),
        learningCompleted: (progress ?? []).filter((p) => p.status === 'completed').length,
        learningTotal: (topics ?? []).length,
        certAvgProgress,
        certPassed: certList.filter((c) => c.status === 'passed' && c.result_verified).length,
        certTotal: certList.length,
      }}
      initialReview={(review as WeeklyReview | null) ?? null}
    />
  );
}

