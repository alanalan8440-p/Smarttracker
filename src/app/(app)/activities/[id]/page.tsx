import { notFound } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { addDaysToLocalDate, getTodayLocalDate } from '@/lib/domain/recurrence';
import { calculateStreak } from '@/lib/domain/streaks';
import { ActivityDetailClient } from '@/components/activities/activity-trackers';
import type {
  Activity,
  ActivityOccurrence,
  CodingLog,
  ExerciseLog,
  GermanLog,
  NotificationJob,
  ReadingLog,
  SocialLog,
} from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function ActivityDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: settings }, { data: activity }] = await Promise.all([
    supabase.from('user_settings').select('timezone').eq('user_id', user.id).maybeSingle(),
    supabase
      .from('activities')
      .select('*')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle(),
  ]);

  if (!activity) notFound();

  const timezone = settings?.timezone ?? 'Asia/Kolkata';
  const today = getTodayLocalDate(timezone);
  const startHistory = addDaysToLocalDate(today, -90);

  const [
    { data: occurrences },
    { data: jobs },
    { data: exerciseLogs },
    { data: codingLogs },
    { data: socialLogs },
    { data: readingLogs },
    { data: germanLogs },
  ] = await Promise.all([
    supabase
      .from('activity_occurrences')
      .select('*')
      .eq('user_id', user.id)
      .eq('activity_id', id)
      .gte('local_date', startHistory)
      .order('local_date', { ascending: false }),
    supabase
      .from('notification_jobs')
      .select('*')
      .eq('user_id', user.id)
      .eq('activity_id', id)
      .eq('status', 'pending')
      .order('scheduled_for_utc', { ascending: true })
      .limit(12),
    supabase
      .from('exercise_logs')
      .select('*')
      .eq('user_id', user.id)
      .order('local_date', { ascending: false })
      .limit(30),
    supabase
      .from('coding_logs')
      .select('*')
      .eq('user_id', user.id)
      .eq('platform', activity.category === 'hackerrank' ? 'hackerrank' : 'leetcode')
      .order('local_date', { ascending: false })
      .limit(40),
    supabase
      .from('social_logs')
      .select('*')
      .eq('user_id', user.id)
      .eq('platform', activity.category === 'github' ? 'github' : 'linkedin')
      .order('local_date', { ascending: false })
      .limit(30),
    supabase
      .from('reading_logs')
      .select('*')
      .eq('user_id', user.id)
      .order('local_date', { ascending: false })
      .limit(30),
    supabase
      .from('german_logs')
      .select('*')
      .eq('user_id', user.id)
      .order('local_date', { ascending: false })
      .limit(30),
  ]);

  const occList = (occurrences ?? []) as ActivityOccurrence[];
  const streak = calculateStreak(occList, today);

  return (
    <ActivityDetailClient
      activity={activity as Activity}
      todayLocalDate={today}
      timezone={timezone}
      occurrences={occList}
      upcomingJobs={(jobs ?? []) as NotificationJob[]}
      currentStreak={streak.currentStreak}
      longestStreak={streak.longestStreak}
      consistencyPercent={streak.consistencyPercent}
      initialExerciseLogs={(exerciseLogs ?? []) as ExerciseLog[]}
      initialCodingLogs={(codingLogs ?? []) as CodingLog[]}
      initialSocialLogs={(socialLogs ?? []) as SocialLog[]}
      initialReadingLogs={(readingLogs ?? []) as ReadingLog[]}
      initialGermanLogs={(germanLogs ?? []) as GermanLog[]}
    />
  );
}

