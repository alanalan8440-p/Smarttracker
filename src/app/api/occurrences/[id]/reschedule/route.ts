import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { isSameOriginRequest } from '@/lib/security/csrf';
import { localDateTimeToUtc } from '@/lib/domain/recurrence';
import { planOccurrenceReminders } from '@/lib/domain/notifications';

const rescheduleSchema = z.object({
  local_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  scheduled_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/).optional(),
});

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

  const parsed = rescheduleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid date/time' }, { status: 400 });
  }

  const { data: occ, error: occErr } = await supabase
    .from('activity_occurrences')
    .select('*, activity:activities(*)')
    .eq('id', id)
    .eq('user_id', user.id)
    .single();

  if (occErr || !occ) {
    return NextResponse.json({ error: 'Occurrence not found' }, { status: 404 });
  }

  const act = occ.activity as {
    id: string;
    name: string;
    scheduled_time: string;
    duration_minutes: number;
    target_quantity: number;
    target_unit: string;
    reminder_offset_minutes: number;
    send_start_notification: boolean;
    is_active: boolean;
  };

  const timeToUse = parsed.data.scheduled_time ?? act.scheduled_time;
  const newStartUtc = localDateTimeToUtc(parsed.data.local_date, timeToUse, occ.timezone);
  const newEndUtc = new Date(newStartUtc.getTime() + act.duration_minutes * 60_000);

  const { data: updated, error: updErr } = await supabase
    .from('activity_occurrences')
    .update({
      local_date: parsed.data.local_date,
      scheduled_start_utc: newStartUtc.toISOString(),
      scheduled_end_utc: newEndUtc.toISOString(),
      status: occ.status === 'missed' ? 'upcoming' : occ.status,
    })
    .eq('id', id)
    .eq('user_id', user.id)
    .select()
    .single();

  if (updErr) {
    if (updErr.code === '23505') {
      return NextResponse.json(
        { error: 'This activity already has an occurrence scheduled on that date.' },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: updErr.message }, { status: 500 });
  }

  // Cancel old reminders and create new ones with timestamp suffix so idempotency allows reschedule
  await supabase
    .from('notification_jobs')
    .update({ status: 'cancelled', last_error: 'Occurrence rescheduled' })
    .eq('user_id', user.id)
    .eq('occurrence_id', id)
    .in('status', ['pending', 'failed']);

  if (act.is_active && updated.status !== 'completed' && updated.status !== 'skipped') {
    const suffix = String(Date.now());
    const jobs = planOccurrenceReminders({
      occurrenceId: id,
      activityId: act.id,
      activityName: act.name,
      scheduledStartUtc: newStartUtc,
      reminderOffsetMinutes: act.reminder_offset_minutes,
      sendStartNotification: act.send_start_notification,
      targetQuantity: updated.target_quantity,
      targetUnit: act.target_unit,
    });

    if (jobs.length > 0) {
      await supabase.from('notification_jobs').insert(
        jobs.map((j) => ({
          user_id: user.id,
          activity_id: act.id,
          occurrence_id: id,
          ...j,
          idempotency_key: `${j.idempotency_key}:r${suffix}`,
          status: 'pending',
        }))
      );
    }
  }

  return NextResponse.json({ ok: true, occurrence: updated });
}

