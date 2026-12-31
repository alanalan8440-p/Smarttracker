import { createServerSupabaseClient } from '@/lib/supabase/server';
import { LearningHubClient } from '@/components/learning/learning-client';
import type { LearningCategory, LearningProgress, LearningTopic } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function LearningPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  await supabase.rpc('ensure_my_defaults');

  const [{ data: categories }, { data: topics }, { data: progress }] = await Promise.all([
    supabase
      .from('learning_categories')
      .select('*')
      .eq('user_id', user.id)
      .order('sort_order', { ascending: true }),
    supabase
      .from('learning_topics')
      .select('*')
      .eq('user_id', user.id)
      .order('sort_order', { ascending: true }),
    supabase.from('learning_progress').select('*').eq('user_id', user.id),
  ]);

  return (
    <LearningHubClient
      categories={(categories ?? []) as LearningCategory[]}
      initialTopics={(topics ?? []) as LearningTopic[]}
      initialProgress={(progress ?? []) as LearningProgress[]}
    />
  );
}

