import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { dispatchDueNotificationJobs } from '@/lib/server/push-service';
import { isServiceRoleConfigured, isWebPushConfigured } from '@/lib/env';

function safeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get('authorization') ?? '';

  if (!cronSecret) {
    return NextResponse.json(
      { error: 'CRON_SECRET is not configured on the server.' },
      { status: 503 }
    );
  }

  if (!authHeader.startsWith('Bearer ') || !safeEquals(authHeader.slice(7), cronSecret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!isServiceRoleConfigured() || !isWebPushConfigured()) {
    return NextResponse.json(
      { error: 'Server missing SUPABASE_SERVICE_ROLE_KEY or VAPID keys.' },
      { status: 503 }
    );
  }

  try {
    const summary = await dispatchDueNotificationJobs(50);
    return NextResponse.json({ ok: true, ...summary, timestamp: new Date().toISOString() });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Dispatch failed';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function GET(request: Request) {
  // Vercel Cron issues GET requests with Authorization: Bearer <CRON_SECRET>
  return POST(request);
}

