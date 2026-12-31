import { createServerSupabaseClient } from '@/lib/supabase/server';
import { syncUserOccurrencesAndJobs } from '@/lib/server/scheduler-service';
import { addDaysToLocalDate, getTodayLocalDate } from '@/lib/domain/recurrence';
import { calculateStreak } from '@/lib/domain/streaks';
import {
  DashboardClient,
  type DashboardOccurrenceItem,
  type WeeklyDayPoint,
} from '@/components/dashboard/dashboard-client';
import { formatInTimeZone } from 'date-fns-tz';
import type { ActivityOccurrence, NotificationJob } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  // Ensure default rows exist if signup trigger didn't run
  await supabase.rpc('ensure_my_defaults');

  const [{ data: profile }, { data: settings }] = await Promise.all([
    supabase.from('profiles').select('full_name, timezone').eq('id', user.id).maybeSingle(),
    supabase
      .from('user_settings')
      .select('timezone, snooze_duration_minutes')
      .eq('user_id', user.id)
      .maybeSingle(),
  ]);

  const timezone = settings?.timezone || profile?.timezone || 'Asia/Kolkata';
  const today = getTodayLocalDate(timezone);

  // Idempotently ensure occurrences & queued notification jobs exist for the next 14 days
  try {
    await syncUserOccurrencesAndJobs({
      supabase,
      userId: user.id,
      timezone,
      startLocalDate: today,
      endLocalDate: addDaysToLocalDate(today, 14),
    });
  } catch (err) {
    console.error('Failed to sync occurrences:', err);
  }

  const weekStart = addDaysToLocalDate(today, -6);
  const streakStart = addDaysToLocalDate(today, -90);

  const [{ data: todayOccs }, { data: historyOccs }, { data: pendingJobs }, { count: subCount }] =
    await Promise.all([
      supabase
        .from('activity_occurrences')
        .select('*, activity:activities(*)')
        .eq('user_id', user.id)
        .eq('local_date', today)
        .order('scheduled_start_utc', { ascending: true }),
      supabase
        .from('activity_occurrences')
        .select('local_date, status, is_rest_day')
        .eq('user_id', user.id)
        .gte('local_date', streakStart)
        .lte('local_date', today),
      supabase
        .from('notification_jobs')
        .select('id, occurrence_id, job_type, scheduled_for_utc, status')
        .eq('user_id', user.id)
        .eq('status', 'pending')
        .order('scheduled_for_utc', { ascending: true }),
      supabase
        .from('notification_subscriptions')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('is_active', true),
    ]);

  const nextReminderByOcc = new Map<
    string,
    Pick<NotificationJob, 'id' | 'job_type' | 'scheduled_for_utc' | 'status'>
  >();
  for (const job of pendingJobs ?? []) {
    if (job.occurrence_id && !nextReminderByOcc.has(job.occurrence_id)) {
      nextReminderByOcc.set(job.occurrence_id, {
        id: job.id,
        job_type: job.job_type,
        scheduled_for_utc: job.scheduled_for_utc,
        status: job.status,
      });
    }
  }

  const initialOccurrences: DashboardOccurrenceItem[] = ((todayOccs ?? []) as DashboardOccurrenceItem[]).map(
    (occ) => ({
      ...occ,
      nextReminder: nextReminderByOcc.get(occ.id) ?? null,
    })
  );

  // Weekly chart data (last 7 days inclusive of today)
  const history = (historyOccs ?? []) as Pick<
    ActivityOccurrence,
    'local_date' | 'status' | 'is_rest_day'
  >[];

  const weeklyData: WeeklyDayPoint[] = [];
  for (let i = 0; i < 7; i++) {
    const d = addDaysToLocalDate(weekStart, i);
    const items = history.filter(
      (h) => h.local_date === d && !h.is_rest_day && h.status !== 'paused' && h.status !== 'skipped'
    );
    const completed = items.filter((h) => h.status === 'completed').length;
    const total = items.length;
    const middayUtc = new Date(`${d}T12:00:00Z`);
    weeklyData.push({
      date: d,
      label: formatInTimeZone(middayUtc, 'UTC', 'EEE'),
      completed,
      total,
      pct: total === 0 ? 0 : Math.round((completed / total) * 100),
    });
  }

  const streak = calculateStreak(history, today);

  return (
    <DashboardClient
      userName={profile?.full_name || user.user_metadata?.full_name || ''}
      timezone={timezone}
      todayLocalDate={today}
      initialOccurrences={initialOccurrences}
      weeklyData={weeklyData}
      currentStreak={streak.currentStreak}
      longestStreak={streak.longestStreak}
      hasActivePushSub={(subCount ?? 0) > 0}
      snoozeMinutes={settings?.snooze_duration_minutes ?? 10}
    />
  );
}

