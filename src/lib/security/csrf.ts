import 'server-only';

/**
 * Verifies Origin / Host match for cookie-authenticated state-changing requests
 * as defense-in-depth against CSRF.
 */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true; // Same-origin fetch or non-browser client without Origin header
  try {
    const originHost = new URL(origin).host;
    const reqHost = request.headers.get('x-forwarded-host') || request.headers.get('host');
    if (!reqHost) return false;
    return originHost === reqHost;
  } catch {
    return false;
  }
}

