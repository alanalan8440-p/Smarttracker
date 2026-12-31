-- BEAST MODE — RPC Functions, Seeding Trigger & Scheduler Locking
-- Implements concurrency-safe job claiming (FOR UPDATE SKIP LOCKED) and default account seeding.

-- ============================================================================
-- 1. SEED USER DEFAULTS (idempotent)
-- ============================================================================
create or replace function public.seed_user_defaults(
  p_user_id uuid,
  p_email text default '',
  p_full_name text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date;
  v_cat_net uuid;
  v_cat_sec uuid;
  v_cat_cloud uuid;
  v_cat_ml uuid;
  v_cat_ai uuid;
  v_topic text;
  v_idx int;
begin
  v_today := (timezone('Asia/Kolkata', now()))::date;

  insert into public.profiles (id, email, full_name, timezone)
  values (p_user_id, coalesce(p_email, ''), coalesce(p_full_name, ''), 'Asia/Kolkata')
  on conflict (id) do nothing;

  insert into public.user_settings (user_id, timezone, default_reminder_offset_minutes)
  values (p_user_id, 'Asia/Kolkata', 10)
  on conflict (user_id) do nothing;

  -- Default 8 core activities (only if user has no activities yet)
  if not exists (select 1 from public.activities where user_id = p_user_id) then
    insert into public.activities (
      user_id, name, description, category, recurrence_type, recurrence_interval,
      anchor_date, scheduled_time, duration_minutes, target_quantity, target_unit,
      reminder_offset_minutes, send_start_notification, is_default, sort_order
    ) values
      (p_user_id, 'Exercise', 'Daily physical training for strength, endurance, and mental discipline.', 'exercise', 'daily', 1, v_today, '05:00:00', 60, 1, 'session', 10, true, true, 1),
      (p_user_id, 'LinkedIn', 'Share a meaningful update, insight, or learning reflection every 3 days.', 'linkedin', 'every_n_days', 3, v_today, '19:00:00', 30, 1, 'update', 10, true, true, 2),
      (p_user_id, 'LeetCode', 'Solve 3 algorithmic problems daily to sharpen problem-solving speed.', 'leetcode', 'daily', 1, v_today, '10:00:00', 90, 3, 'problems', 10, true, true, 3),
      (p_user_id, 'HackerRank', 'Complete 2 focused coding challenges daily.', 'hackerrank', 'daily', 1, v_today, '11:00:00', 45, 2, 'problems', 10, true, true, 4),
      (p_user_id, 'GitHub', 'Push a meaningful code update, project milestone, or documentation commit every 3 days.', 'github', 'every_n_days', 3, v_today, '20:00:00', 60, 1, 'update', 10, true, true, 5),
      (p_user_id, 'Technical Learning', 'Deep study session across Networking, Cybersecurity, Cloud, ML, or AI.', 'technical_learning', 'daily', 1, v_today, '18:00:00', 60, 1, 'session', 10, true, true, 6),
      (p_user_id, 'Reading', 'Focused non-fiction or technical reading session.', 'reading', 'daily', 1, v_today, '21:30:00', 30, 1, 'session', 10, true, true, 7),
      (p_user_id, 'German Learning', 'Daily vocabulary, grammar, listening, and speaking practice.', 'german', 'daily', 1, v_today, '20:45:00', 30, 1, 'session', 10, true, true, 8);
  end if;

  -- Default 5 learning categories
  insert into public.learning_categories (user_id, slug, name, description, icon, sort_order)
  values
    (p_user_id, 'networking', 'Computer Networking', 'Core protocols, routing, switching, and network troubleshooting.', 'network', 1),
    (p_user_id, 'cybersecurity', 'Cybersecurity', 'Defensive security, IAM, SOC operations, SIEM, and incident response.', 'shield-check', 2),
    (p_user_id, 'cloud', 'Cloud Computing', 'Microsoft Azure architecture, networking, compute, storage, and security.', 'cloud', 3),
    (p_user_id, 'machine-learning', 'Machine Learning', 'Python data stack, supervised/unsupervised models, and evaluation.', 'cpu', 4),
    (p_user_id, 'ai', 'Artificial Intelligence', 'LLMs, prompt engineering, RAG, AI agents, and responsible AI.', 'sparkles', 5)
  on conflict (user_id, slug) do nothing;

  select id into v_cat_net from public.learning_categories where user_id = p_user_id and slug = 'networking';
  select id into v_cat_sec from public.learning_categories where user_id = p_user_id and slug = 'cybersecurity';
  select id into v_cat_cloud from public.learning_categories where user_id = p_user_id and slug = 'cloud';
  select id into v_cat_ml from public.learning_categories where user_id = p_user_id and slug = 'machine-learning';
  select id into v_cat_ai from public.learning_categories where user_id = p_user_id and slug = 'ai';

  -- Seed topics per category
  v_idx := 1;
  foreach v_topic in array array[
    'TCP/IP', 'OSI model', 'IP addressing', 'Subnetting',
    'Routing and switching', 'DNS and DHCP', 'Firewalls', 'Network troubleshooting'
  ] loop
    insert into public.learning_topics (user_id, category_id, title, sort_order)
    values (p_user_id, v_cat_net, v_topic, v_idx)
    on conflict (category_id, title) do nothing;
    v_idx := v_idx + 1;
  end loop;

  v_idx := 1;
  foreach v_topic in array array[
    'Linux security', 'IAM', 'Encryption', 'Vulnerability management',
    'SOC operations', 'SIEM', 'Incident response', 'Cloud security'
  ] loop
    insert into public.learning_topics (user_id, category_id, title, sort_order)
    values (p_user_id, v_cat_sec, v_topic, v_idx)
    on conflict (category_id, title) do nothing;
    v_idx := v_idx + 1;
  end loop;

  v_idx := 1;
  foreach v_topic in array array[
    'Microsoft Azure', 'Cloud architecture', 'Virtual networking', 'Storage',
    'Compute', 'Identity and access management', 'Monitoring', 'Cloud security'
  ] loop
    insert into public.learning_topics (user_id, category_id, title, sort_order)
    values (p_user_id, v_cat_cloud, v_topic, v_idx)
    on conflict (category_id, title) do nothing;
    v_idx := v_idx + 1;
  end loop;

  v_idx := 1;
  foreach v_topic in array array[
    'Python', 'NumPy', 'Pandas', 'Scikit-learn',
    'Supervised learning', 'Unsupervised learning', 'Model evaluation'
  ] loop
    insert into public.learning_topics (user_id, category_id, title, sort_order)
    values (p_user_id, v_cat_ml, v_topic, v_idx)
    on conflict (category_id, title) do nothing;
    v_idx := v_idx + 1;
  end loop;

  v_idx := 1;
  foreach v_topic in array array[
    'Generative AI', 'Large Language Models', 'Prompt engineering',
    'RAG', 'AI agents', 'AI security', 'Responsible AI'
  ] loop
    insert into public.learning_topics (user_id, category_id, title, sort_order)
    values (p_user_id, v_cat_ai, v_topic, v_idx)
    on conflict (category_id, title) do nothing;
    v_idx := v_idx + 1;
  end loop;

  -- Default 3 certifications (only if none exist for user)
  if not exists (select 1 from public.certification_records where user_id = p_user_id) then
    insert into public.certification_records (
      user_id, name, code, organization, official_exam_url, status, exam_booking_status, progress_percent
    ) values
      (p_user_id, 'Cisco Certified Network Associate', 'CCNA', 'Cisco', 'https://www.cisco.com/site/us/en/learn/training-certifications/certifications/enterprise/ccna/index.html', 'not_started', 'not_booked', 0),
      (p_user_id, 'Microsoft Azure Administrator Associate', 'AZ-104', 'Microsoft', 'https://learn.microsoft.com/en-us/credentials/certifications/azure-administrator/', 'not_started', 'not_booked', 0),
      (p_user_id, 'Microsoft Security Operations Analyst', 'SC-200', 'Microsoft', 'https://learn.microsoft.com/en-us/credentials/certifications/security-operations-analyst/', 'not_started', 'not_booked', 0);
  end if;
end;
$$;

-- Trigger on auth.users signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.seed_user_defaults(
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- 2. CONCURRENCY-SAFE NOTIFICATION JOB CLAIMING
-- Uses FOR UPDATE SKIP LOCKED so overlapping cron/edge runs never double-send.
-- ============================================================================
create or replace function public.claim_due_notification_jobs(
  p_limit integer default 50,
  p_worker_id text default 'dispatcher'
)
returns setof public.notification_jobs
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Release stale locks older than 5 minutes (crashed worker recovery)
  update public.notification_jobs
  set status = 'failed',
      locked_at = null,
      locked_by = null,
      next_retry_at = timezone('utc', now()),
      last_error = coalesce(last_error, 'Released stale processing lock')
  where status = 'processing'
    and locked_at < timezone('utc', now()) - interval '5 minutes';

  return query
  with due_jobs as (
    select j.id
    from public.notification_jobs j
    where (
      (j.status = 'pending' and j.scheduled_for_utc <= timezone('utc', now()))
      or (
        j.status = 'failed'
        and j.attempts < j.max_attempts
        and coalesce(j.next_retry_at, j.scheduled_for_utc) <= timezone('utc', now())
      )
    )
    order by j.scheduled_for_utc asc
    limit greatest(1, least(p_limit, 200))
    for update skip locked
  )
  update public.notification_jobs target
  set status = 'processing',
      attempts = target.attempts + 1,
      locked_at = timezone('utc', now()),
      locked_by = p_worker_id,
      updated_at = timezone('utc', now())
  from due_jobs
  where target.id = due_jobs.id
  returning target.*;
end;
$$;

-- Restrict RPC execution to service_role only (never anon/authenticated client)
revoke all on function public.claim_due_notification_jobs(integer, text) from public, anon, authenticated;
grant execute on function public.claim_due_notification_jobs(integer, text) to service_role;

-- Allow authenticated user to trigger idempotent seed for themselves only if needed
create or replace function public.ensure_my_defaults()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  select email into v_email from auth.users where id = v_uid;
  perform public.seed_user_defaults(v_uid, v_email, '');
end;
$$;

revoke all on function public.ensure_my_defaults() from public, anon;
grant execute on function public.ensure_my_defaults() to authenticated;

-- Account self-deletion helper (optional; server API using admin client also recommended)
create or replace function public.delete_my_data()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  delete from public.notification_delivery_logs where user_id = v_uid;
  delete from public.notification_jobs where user_id = v_uid;
  delete from public.notification_subscriptions where user_id = v_uid;
  delete from public.exercise_logs where user_id = v_uid;
  delete from public.coding_logs where user_id = v_uid;
  delete from public.social_logs where user_id = v_uid;
  delete from public.reading_logs where user_id = v_uid;
  delete from public.german_logs where user_id = v_uid;
  delete from public.learning_progress where user_id = v_uid;
  delete from public.learning_topics where user_id = v_uid;
  delete from public.learning_categories where user_id = v_uid;
  delete from public.certification_records where user_id = v_uid;
  delete from public.weekly_reviews where user_id = v_uid;
  delete from public.activity_completions where user_id = v_uid;
  delete from public.activity_occurrences where user_id = v_uid;
  delete from public.activities where user_id = v_uid;
end;
$$;

revoke all on function public.seed_user_defaults(uuid, text, text) from public, anon, authenticated;
grant execute on function public.seed_user_defaults(uuid, text, text) to service_role;

revoke all on function public.handle_new_user() from public, anon, authenticated;

revoke all on function public.delete_my_data() from public, anon;
grant execute on function public.delete_my_data() to authenticated;

