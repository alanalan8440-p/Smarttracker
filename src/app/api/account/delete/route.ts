import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { isSameOriginRequest } from '@/lib/security/csrf';
import { isServiceRoleConfigured } from '@/lib/env';

export async function DELETE(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Invalid origin' }, { status: 403 });
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  // Delete all user-owned data via RLS-scoped RPC first
  const { error: dataErr } = await supabase.rpc('delete_my_data');
  if (dataErr) {
    return NextResponse.json({ error: dataErr.message }, { status: 500 });
  }

  // Delete auth user if service role is configured
  if (isServiceRoleConfigured()) {
    const admin = createAdminSupabaseClient();
    const { error: authErr } = await admin.auth.admin.deleteUser(user.id);
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: 500 });
    }
  }

  await supabase.auth.signOut();
  return NextResponse.json({ ok: true, authDeleted: isServiceRoleConfigured() });
}

