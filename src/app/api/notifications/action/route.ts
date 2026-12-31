import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { notificationActionSchema } from '@/lib/validation/schemas';
import { verifyNotificationActionToken } from '@/lib/security/action-token';
import { buildIdempotencyKey, buildNotificationCopy } from '@/lib/domain/notifications';
import { isServiceRoleConfigured } from '@/lib/env';

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = notificationActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { action, occurrenceId, minutes, token } = parsed.data;

  // Authorize either via active Supabase session OR signed service-worker action token
  let userId: string | null = null;
  let useAdmin = false;

  if (token && isServiceRoleConfigured()) {
    const admin = createAdminSupabaseClient();
    const { data: occOwner } = await admin
      .from('activity_occurrences')
      .select('user_id')
      .eq('id', occurrenceId)
      .maybeSingle();

    if (occOwner?.user_id && verifyNotificationActionToken(occOwner.user_id, occurrenceId, token)) {
      userId = occOwner.user_id;
      useAdmin = true;
    } else {
      return NextResponse.json({ error: 'Invalid or expired action token' }, { status: 401 });
    }
  } else {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    userId = user.id;
  }

  const db = useAdmin ? createAdminSupabaseClient() : await createServerSupabaseClient();

  const { data: occ, error: occErr } = await db
    .from('activity_occurrences')
    .select('*, activity:activities(*)')
    .eq('id', occurrenceId)
    .eq('user_id', userId)
    .single();

  if (occErr || !occ) {
    return NextResponse.json({ error: 'Occurrence not found' }, { status: 404 });
  }

  const activity = occ.activity as {
    id: string;
    name: string;
    target_quantity: number;
    target_unit: string;
  } | null;

  if (action === 'complete') {
    if (occ.status === 'completed') {
      return NextResponse.json({ ok: true, status: 'completed', alreadyCompleted: true });
    }

    await db
      .from('activity_occurrences')
      .update({
        status: 'completed',
        completed_quantity: occ.target_quantity,
      })
      .eq('id', occ.id)
      .eq('user_id', userId);

    await db.from('activity_completions').insert({
      user_id: userId,
      activity_id: occ.activity_id,
      occurrence_id: occ.id,
      local_date: occ.local_date,
      quantity: Math.max(1, occ.target_quantity - occ.completed_quantity),
      notes: token ? 'Completed via push notification action' : 'Completed from app',
    });

    await db
      .from('notification_jobs')
      .update({ status: 'cancelled', last_error: 'Occurrence completed' })
      .eq('user_id', userId)
      .eq('occurrence_id', occ.id)
      .in('status', ['pending', 'failed']);

    return NextResponse.json({ ok: true, status: 'completed' });
  }

  // Snooze action
  const snoozeUntil = new Date(Date.now() + minutes * 60_000);
  await db
    .from('activity_occurrences')
    .update({ snoozed_until_utc: snoozeUntil.toISOString() })
    .eq('id', occ.id)
    .eq('user_id', userId);

  const { count } = await db
    .from('notification_jobs')
    .select('id', { count: 'exact', head: true })
    .eq('occurrence_id', occ.id)
    .eq('job_type', 'snooze');

  const snoozeSeq = (count ?? 0) + 1;
  const idempotencyKey = buildIdempotencyKey(occ.id, 'snooze', String(snoozeSeq));
  const { title, body: notifBody } = buildNotificationCopy(
    activity?.name ?? 'Activity',
    'snooze',
    minutes,
    occ.target_quantity,
    activity?.target_unit ?? 'session'
  );

  const { data: snoozeJob, error: jobErr } = await db
    .from('notification_jobs')
    .insert({
      user_id: userId,
      activity_id: occ.activity_id,
      occurrence_id: occ.id,
      idempotency_key: idempotencyKey,
      job_type: 'snooze',
      title,
      body: notifBody,
      target_url: `/activities/${occ.activity_id}?occurrence=${occ.id}`,
      scheduled_for_utc: snoozeUntil.toISOString(),
      status: 'pending',
    })
    .select()
    .single();

  if (jobErr) {
    return NextResponse.json({ error: jobErr.message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    snoozedUntil: snoozeUntil.toISOString(),
    job: snoozeJob,
  });
}

