import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { activitySchema } from '@/lib/validation/schemas';
import { rebuildFutureScheduleForActivity } from '@/lib/server/scheduler-service';
import { isSameOriginRequest } from '@/lib/security/csrf';
import { normalizeTimeString } from '@/lib/domain/recurrence';
import type { Activity } from '@/types/database';

export async function GET() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { data, error } = await supabase
    .from('activities')
    .select('*')
    .eq('user_id', user.id)
    .order('sort_order', { ascending: true })
    .order('scheduled_time', { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ activities: data ?? [] });
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Invalid origin' }, { status: 403 });
  }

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

  const parsed = activitySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { data: settings } = await supabase
    .from('user_settings')
    .select('timezone')
    .eq('user_id', user.id)
    .maybeSingle();
  const timezone = settings?.timezone ?? 'Asia/Kolkata';

  const { data: created, error } = await supabase
    .from('activities')
    .insert({
      user_id: user.id,
      ...parsed.data,
      scheduled_time: normalizeTimeString(parsed.data.scheduled_time),
      recurrence_weekdays: parsed.data.recurrence_weekdays ?? null,
    })
    .select()
    .single();

  if (error || !created) {
    return NextResponse.json({ error: error?.message ?? 'Create failed' }, { status: 500 });
  }

  try {
    await rebuildFutureScheduleForActivity({
      supabase,
      userId: user.id,
      activity: created as Activity,
      timezone,
    });
  } catch (err) {
    console.error('Schedule build failed:', err);
  }

  return NextResponse.json({ ok: true, activity: created }, { status: 201 });
}

