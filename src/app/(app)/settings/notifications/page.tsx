import { createServerSupabaseClient } from '@/lib/supabase/server';
import { isWebPushConfigured } from '@/lib/env';
import { NotificationDiagnosticsClient } from '@/components/settings/notification-diagnostics-client';
import type {
  NotificationDeliveryLog,
  NotificationJob,
  NotificationSubscription,
} from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function NotificationDiagnosticsPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: settings }, { data: subs }, { data: logs }, { data: jobs }] = await Promise.all([
    supabase.from('user_settings').select('timezone').eq('user_id', user.id).maybeSingle(),
    supabase
      .from('notification_subscriptions')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('notification_delivery_logs')
      .select('*')
      .eq('user_id', user.id)
      .order('delivered_at', { ascending: false })
      .limit(30),
    supabase
      .from('notification_jobs')
      .select('*')
      .eq('user_id', user.id)
      .eq('status', 'pending')
      .order('scheduled_for_utc', { ascending: true })
      .limit(20),
  ]);

  const logList = (logs ?? []) as NotificationDeliveryLog[];
  const lastSuccessAt = logList.find((l) => l.status === 'sent')?.delivered_at ?? null;
  const lastFailureAt =
    logList.find((l) => l.status === 'failed' || l.status === 'expired')?.delivered_at ?? null;

  return (
    <NotificationDiagnosticsClient
      timezone={settings?.timezone ?? 'Asia/Kolkata'}
      serverVapidConfigured={isWebPushConfigured()}
      initialSubscriptions={(subs ?? []) as NotificationSubscription[]}
      initialLogs={logList}
      initialUpcomingJobs={(jobs ?? []) as NotificationJob[]}
      lastSuccessAt={lastSuccessAt}
      lastFailureAt={lastFailureAt}
    />
  );
}

