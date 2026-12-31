import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { isSameOriginRequest } from '@/lib/security/csrf';

const bodySchema = z.object({
  status: z.enum(['completed', 'in_progress', 'skipped', 'upcoming']).default('completed'),
  quantity: z.coerce.number().int().min(0).max(1000).optional(),
  duration_minutes: z.coerce.number().int().min(0).max(600).nullable().optional(),
  notes: z.string().trim().max(1000).optional(),
});

export async function POST(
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

  let raw: unknown = {};
  try {
    raw = await request.json();
  } catch {
    // Allow empty POST body for quick complete
  }

  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }

  const { data: occ, error: occErr } = await supabase
    .from('activity_occurrences')
    .select('*')
    .eq('id', id)
    .eq('user_id', user.id)
    .single();

  if (occErr || !occ) {
    return NextResponse.json({ error: 'Occurrence not found' }, { status: 404 });
  }

  const nextStatus = parsed.data.status;
  const wasCompleted = occ.status === 'completed';
  const nextQuantity =
    nextStatus === 'completed'
      ? Math.max(1, parsed.data.quantity ?? occ.target_quantity)
      : nextStatus === 'in_progress'
        ? Math.min(occ.target_quantity, Math.max(0, parsed.data.quantity ?? occ.completed_quantity))
        : nextStatus === 'upcoming'
          ? 0
          : occ.completed_quantity;

  const { data: updated, error: updErr } = await supabase
    .from('activity_occurrences')
    .update({
      status: nextStatus,
      completed_quantity: nextQuantity,
      notes: parsed.data.notes ?? occ.notes,
    })
    .eq('id', id)
    .eq('user_id', user.id)
    .select()
    .single();

  if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 });

  if (nextStatus === 'completed' && !wasCompleted) {
    await supabase.from('activity_completions').insert({
      user_id: user.id,
      activity_id: occ.activity_id,
      occurrence_id: occ.id,
      local_date: occ.local_date,
      quantity: Math.max(1, nextQuantity),
      duration_minutes: parsed.data.duration_minutes ?? null,
      notes: parsed.data.notes ?? '',
    });

    await supabase
      .from('notification_jobs')
      .update({ status: 'cancelled', last_error: 'Occurrence completed' })
      .eq('user_id', user.id)
      .eq('occurrence_id', occ.id)
      .in('status', ['pending', 'failed']);
  } else if (nextStatus === 'skipped') {
    await supabase
      .from('notification_jobs')
      .update({ status: 'cancelled', last_error: 'Occurrence skipped' })
      .eq('user_id', user.id)
      .eq('occurrence_id', occ.id)
      .in('status', ['pending', 'failed']);
  }

  return NextResponse.json({ ok: true, occurrence: updated });
}

