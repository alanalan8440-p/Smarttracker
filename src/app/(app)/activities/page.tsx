import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getTodayLocalDate } from '@/lib/domain/recurrence';
import { ActivitiesClient } from '@/components/activities/activities-client';
import type { Activity } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function ActivitiesPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  await supabase.rpc('ensure_my_defaults');

  const [{ data: settings }, { data: activities }] = await Promise.all([
    supabase.from('user_settings').select('timezone').eq('user_id', user.id).maybeSingle(),
    supabase
      .from('activities')
      .select('*')
      .eq('user_id', user.id)
      .order('sort_order', { ascending: true })
      .order('scheduled_time', { ascending: true }),
  ]);

  const timezone = settings?.timezone ?? 'Asia/Kolkata';
  const today = getTodayLocalDate(timezone);

  return (
    <ActivitiesClient
      initialActivities={(activities ?? []) as Activity[]}
      todayLocalDate={today}
      timezone={timezone}
    />
  );
}

