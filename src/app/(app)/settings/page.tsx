import { createServerSupabaseClient } from '@/lib/supabase/server';
import { SettingsClient } from '@/components/settings/settings-client';
import type { Profile, UserSettings } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  await supabase.rpc('ensure_my_defaults');

  const [{ data: profile }, { data: settings }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).single(),
    supabase.from('user_settings').select('*').eq('user_id', user.id).single(),
  ]);

  if (!profile || !settings) {
    return (
      <div className="rounded-2xl border border-[#F5B942]/40 bg-[#161E19] p-6 text-sm text-[#F5F7F5]">
        Unable to load your profile settings. Please confirm the database migrations in{' '}
        <code className="text-[#39FF88]">supabase/migrations/</code> have been applied, then
        refresh this page.
      </div>
    );
  }

  return (
    <SettingsClient
      profile={profile as Profile}
      settings={settings as UserSettings}
    />
  );
}

