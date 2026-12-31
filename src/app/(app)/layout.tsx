import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import { AppShell } from '@/components/layout/app-shell';
import { SetupRequiredCard } from '@/components/layout/setup-required';

export default async function ProtectedAppLayout({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured()) {
    return <SetupRequiredCard />;
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, email')
    .eq('id', user.id)
    .maybeSingle();

  return (
    <AppShell
      userEmail={profile?.email || user.email || ''}
      userName={profile?.full_name || user.user_metadata?.full_name || ''}
    >
      {children}
    </AppShell>
  );
}

