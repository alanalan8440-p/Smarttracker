import 'server-only';
import { createClient } from '@supabase/supabase-js';

/**
 * Server-only admin client using SUPABASE_SERVICE_ROLE_KEY.
 * Protected by `server-only` so Next.js refuses to bundle it into any client module.
 * Use strictly for:
 *  - Scheduled notification dispatch & delivery logs
 *  - Verified HMAC push action callbacks (snooze/complete from closed browser)
 *  - Authenticated account deletion
 */
export function createAdminSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY on server.'
    );
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

