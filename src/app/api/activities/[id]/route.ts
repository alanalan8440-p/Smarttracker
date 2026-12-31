import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { activitySchema } from '@/lib/validation/schemas';
import { rebuildFutureScheduleForActivity } from '@/lib/server/scheduler-service';
import { isSameOriginRequest } from '@/lib/security/csrf';
import { normalizeTimeString } from '@/lib/domain/recurrence';
import type { Activity } from '@/types/database';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Invalid origin' }, { status: 403 });
  }

  const { id } = await context.params;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = activitySchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const updateData: Record<string, unknown> = { ...parsed.data };
  if (typeof parsed.data.scheduled_time === 'string') {
    updateData.scheduled_time = normalizeTimeString(parsed.data.scheduled_time);
  }
  if (parsed.data.is_active === false) {
    updateData.paused_at = new Date().toISOString();
  } else if (parsed.data.is_active === true) {
    updateData.paused_at = null;
    updateData.paused_until = null;
  }

  const { data: updated, error } = await supabase
    .from('activities')
    .update(updateData)
    .eq('id', id)
    .eq('user_id', user.id)
    .select()
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: error?.message ?? 'Activity not found' }, { status: 404 });
  }

  const { data: settings } = await supabase
    .from('user_settings')
    .select('timezone')
    .eq('user_id', user.id)
    .maybeSingle();
  const timezone = settings?.timezone ?? 'Asia/Kolkata';

  try {
    await rebuildFutureScheduleForActivity({
      supabase,
      userId: user.id,
      activity: updated as Activity,
      timezone,
    });
  } catch (err) {
    console.error('Schedule rebuild failed:', err);
  }

  return NextResponse.json({ ok: true, activity: updated });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Invalid origin' }, { status: 403 });
  }

  const { id } = await context.params;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { error } = await supabase
    .from('activities')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

