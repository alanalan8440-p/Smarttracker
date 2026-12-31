import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { sendPushToSubscriptions } from '@/lib/server/push-service';
import { isServiceRoleConfigured, isWebPushConfigured } from '@/lib/env';
import { isSameOriginRequest } from '@/lib/security/csrf';
import { checkRateLimit } from '@/lib/security/rate-limit';
import type { NotificationSubscription } from '@/types/database';

export async function POST(request: Request) {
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

  const rl = checkRateLimit(`test-push:${user.id}`, 5, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Rate limit exceeded. Wait a minute before sending another test push.' },
      { status: 429 }
    );
  }

  if (!isWebPushConfigured()) {
    return NextResponse.json(
      {
        error:
          'Server VAPID keys are not configured. Set NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY.',
      },
      { status: 503 }
    );
  }

  if (!isServiceRoleConfigured()) {
    return NextResponse.json(
      {
        error:
          'SUPABASE_SERVICE_ROLE_KEY is not configured on the server. Delivery logging requires it.',
      },
      { status: 503 }
    );
  }

  const { data: subs, error: subErr } = await supabase
    .from('notification_subscriptions')
    .select('*')
    .eq('user_id', user.id)
    .eq('is_active', true);

  if (subErr) {
    return NextResponse.json({ error: subErr.message }, { status: 500 });
  }

  const activeSubs = (subs ?? []) as NotificationSubscription[];
  if (activeSubs.length === 0) {
    return NextResponse.json(
      {
        error: 'No active push subscriptions found for your account. Enable browser push first.',
      },
      { status: 400 }
    );
  }

  const admin = createAdminSupabaseClient();
  const idempotencyKey = `test:${user.id}:${Date.now()}`;
  const { data: job, error: jobErr } = await admin
    .from('notification_jobs')
    .insert({
      user_id: user.id,
      idempotency_key: idempotencyKey,
      job_type: 'test',
      title: 'BEAST MODE — Test Push',
      body: 'Push delivery is active on this device. Discipline. Consistency. Execution.',
      target_url: '/settings/notifications',
      scheduled_for_utc: new Date().toISOString(),
      status: 'processing',
      attempts: 1,
    })
    .select()
    .single();

  if (jobErr || !job) {
    return NextResponse.json(
      { error: jobErr?.message ?? 'Failed to record test notification job' },
      { status: 500 }
    );
  }

  const result = await sendPushToSubscriptions({
    userId: user.id,
    job,
    subscriptions: activeSubs,
  });

  await admin
    .from('notification_jobs')
    .update({
      status: result.sent > 0 ? 'sent' : 'failed',
      sent_at: result.sent > 0 ? new Date().toISOString() : null,
      last_error: result.errors.length > 0 ? result.errors.join('; ') : null,
    })
    .eq('id', job.id);

  if (result.sent === 0) {
    return NextResponse.json(
      {
        ok: false,
        sent: 0,
        failed: result.failed,
        expired: result.expired,
        errors: result.errors,
        error: 'Push delivery failed on all registered devices.',
      },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    ...result,
    jobId: job.id,
  });
}

