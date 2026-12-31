import { createServerSupabaseClient } from '@/lib/supabase/server';
import { CertificationsClient } from '@/components/certifications/certifications-client';
import type { CertificationRecord } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function CertificationsPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  await supabase.rpc('ensure_my_defaults');

  const { data } = await supabase
    .from('certification_records')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true });

  return (
    <CertificationsClient initialCertifications={(data ?? []) as CertificationRecord[]} />
  );
}

