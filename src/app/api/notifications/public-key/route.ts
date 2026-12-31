import { NextResponse } from 'next/server';
import { isWebPushConfigured } from '@/lib/env';

export async function GET() {
  if (!isWebPushConfigured()) {
    return NextResponse.json(
      { configured: false, publicKey: null },
      { status: 200 }
    );
  }
  return NextResponse.json({
    configured: true,
    publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
  });
}

