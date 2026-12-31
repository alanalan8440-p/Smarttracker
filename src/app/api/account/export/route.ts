import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function GET() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const tables = [
    'profiles',
    'user_settings',
    'activities',
    'activity_occurrences',
    'activity_completions',
    'learning_categories',
    'learning_topics',
    'learning_progress',
    'exercise_logs',
    'coding_logs',
    'social_logs',
    'reading_logs',
    'german_logs',
    'certification_records',
    'weekly_reviews',
    'notification_jobs',
    'notification_delivery_logs',
  ] as const;

  const exportData: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    app: 'BEAST MODE',
    userId: user.id,
    email: user.email,
  };

  for (const table of tables) {
    const col = table === 'profiles' ? 'id' : 'user_id';
    const { data } = await supabase.from(table).select('*').eq(col, user.id);
    exportData[table] = data ?? [];
  }

  return new NextResponse(JSON.stringify(exportData, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="beast-mode-export-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}

