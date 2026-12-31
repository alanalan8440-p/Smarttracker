import 'server-only';
import crypto from 'node:crypto';

function getActionSecret(): string {
  const secret = process.env.NOTIFICATION_ACTION_SECRET || process.env.VAPID_PRIVATE_KEY;
  if (!secret) {
    throw new Error('NOTIFICATION_ACTION_SECRET (or VAPID_PRIVATE_KEY) must be set.');
  }
  return secret;
}

/**
 * Generates an HMAC-SHA256 token authorizing a service-worker Snooze / Complete
 * button click for a specific occurrence + user without requiring an open tab.
 */
export function signNotificationActionToken(
  userId: string,
  occurrenceId: string,
  expiresAtUnix: number
): string {
  const payload = `${userId}.${occurrenceId}.${expiresAtUnix}`;
  const sig = crypto.createHmac('sha256', getActionSecret()).update(payload).digest('base64url');
  return `${expiresAtUnix}.${sig}`;
}

export function verifyNotificationActionToken(
  userId: string,
  occurrenceId: string,
  token: string
): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const expiresAtUnix = Number(parts[0]);
  const providedSig = parts[1];
  if (!Number.isFinite(expiresAtUnix) || !providedSig) return false;
  if (Date.now() / 1000 > expiresAtUnix) return false;

  const expected = signNotificationActionToken(userId, occurrenceId, expiresAtUnix).split('.')[1];
  if (!expected) return false;

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

