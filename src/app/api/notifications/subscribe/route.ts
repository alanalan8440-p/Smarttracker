import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { pushSubscriptionSchema } from '@/lib/validation/schemas';
import { isSameOriginRequest } from '@/lib/security/csrf';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit';

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Invalid origin' }, { status: 403 });
  }

  const rl = checkRateLimit(`sub:${getClientIp(request)}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = pushSubscriptionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid push subscription', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { subscription, deviceLabel, oldEndpoint } = parsed.data;
  const userAgent = request.headers.get('user-agent') ?? '';

  if (oldEndpoint && oldEndpoint !== subscription.endpoint) {
    await supabase
      .from('notification_subscriptions')
      .update({ is_active: false })
      .eq('user_id', user.id)
      .eq('endpoint', oldEndpoint);
  }

  const { data, error } = await supabase
    .from('notification_subscriptions')
    .upsert(
      {
        user_id: user.id,
        endpoint: subscription.endpoint,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
        device_label: deviceLabel || 'Browser Device',
        user_agent: userAgent.slice(0, 300),
        is_active: true,
        failure_count: 0,
        last_error: null,
      },
      { onConflict: 'endpoint' }
    )
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, subscription: data });
}

export async function DELETE(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Invalid origin' }, { status: 403 });
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let endpoint = '';
  let id = '';
  try {
    const body = (await request.json()) as { endpoint?: string; id?: string };
    endpoint = body.endpoint ?? '';
    id = body.id ?? '';
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!endpoint && !id) {
    return NextResponse.json({ error: 'Provide endpoint or id' }, { status: 400 });
  }

  let query = supabase.from('notification_subscriptions').delete().eq('user_id', user.id);
  query = id ? query.eq('id', id) : query.eq('endpoint', endpoint);

  const { error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

