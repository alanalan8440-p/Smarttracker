import { createServerSupabaseClient } from '@/lib/supabase/server';
import { syncUserOccurrencesAndJobs } from '@/lib/server/scheduler-service';
import { addDaysToLocalDate, getTodayLocalDate } from '@/lib/domain/recurrence';
import { CalendarClient, type CalendarOccurrence } from '@/components/calendar/calendar-client';
import type { NotificationJob } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function CalendarPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  await supabase.rpc('ensure_my_defaults');

  const { data: settings } = await supabase
    .from('user_settings')
    .select('timezone')
    .eq('user_id', user.id)
    .maybeSingle();

  const timezone = settings?.timezone ?? 'Asia/Kolkata';
  const today = getTodayLocalDate(timezone);
  const startRange = addDaysToLocalDate(today, -30);
  const endRange = addDaysToLocalDate(today, 35);

  try {
    await syncUserOccurrencesAndJobs({
      supabase,
      userId: user.id,
      timezone,
      startLocalDate: today,
      endLocalDate: endRange,
    });
  } catch (err) {
    console.error('Calendar sync error:', err);
  }

  const [{ data: occurrences }, { data: jobs }] = await Promise.all([
    supabase
      .from('activity_occurrences')
      .select('*, activity:activities(id, name, category, scheduled_time, target_unit)')
      .eq('user_id', user.id)
      .gte('local_date', startRange)
      .lte('local_date', endRange)
      .order('scheduled_start_utc', { ascending: true }),
    supabase
      .from('notification_jobs')
      .select('id, occurrence_id, scheduled_for_utc, job_type')
      .eq('user_id', user.id)
      .eq('status', 'pending')
      .order('scheduled_for_utc', { ascending: true }),
  ]);

  return (
    <CalendarClient
      timezone={timezone}
      todayLocalDate={today}
      initialOccurrences={(occurrences ?? []) as CalendarOccurrence[]}
      upcomingJobs={
        (jobs ?? []) as Pick<NotificationJob, 'id' | 'occurrence_id' | 'scheduled_for_utc' | 'job_type'>[]
      }
    />
  );
}

