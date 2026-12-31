-- BEAST MODE — Initial Normalized PostgreSQL Schema
-- All timestamps stored in UTC (timestamptz).
-- User timezone stored in profiles/user_settings (default: Asia/Kolkata) for recurring schedule calculations.

create extension if not exists "pgcrypto";

-- Generic updated_at trigger function
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- ============================================================================
-- 1. PROFILES
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  avatar_url text,
  timezone text not null default 'Asia/Kolkata',
  tagline text not null default 'Discipline. Consistency. Execution.',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

-- ============================================================================
-- 2. USER SETTINGS
-- ============================================================================
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  timezone text not null default 'Asia/Kolkata',
  default_reminder_offset_minutes integer not null default 10 check (default_reminder_offset_minutes >= 0 and default_reminder_offset_minutes <= 180),
  send_start_notification boolean not null default true,
  notifications_enabled boolean not null default true,
  notification_sound boolean not null default true,
  in_app_reminders_enabled boolean not null default true,
  start_of_day_hour integer not null default 4 check (start_of_day_hour >= 0 and start_of_day_hour <= 12),
  theme text not null default 'dark-neon' check (theme in ('dark-neon', 'dark-minimal')),
  snooze_duration_minutes integer not null default 10 check (snooze_duration_minutes >= 5 and snooze_duration_minutes <= 60),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger set_user_settings_updated_at
  before update on public.user_settings
  for each row execute function public.handle_updated_at();

-- ============================================================================
-- 3. ACTIVITIES
-- ============================================================================
create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  description text not null default '',
  category text not null default 'general' check (category in (
    'exercise', 'linkedin', 'leetcode', 'hackerrank', 'github',
    'technical_learning', 'reading', 'german', 'general'
  )),
  recurrence_type text not null default 'daily' check (recurrence_type in (
    'daily', 'every_n_days', 'weekly', 'once'
  )),
  recurrence_interval integer not null default 1 check (recurrence_interval >= 1 and recurrence_interval <= 365),
  recurrence_weekdays smallint[] default null, -- 0=Sun..6=Sat for 'weekly'
  anchor_date date not null default current_date, -- User local anchor date for every_n_days
  scheduled_time time not null default '09:00:00',
  duration_minutes integer not null default 45 check (duration_minutes >= 5 and duration_minutes <= 480),
  target_quantity integer not null default 1 check (target_quantity >= 1 and target_quantity <= 1000),
  target_unit text not null default 'session',
  reminder_offset_minutes integer not null default 10 check (reminder_offset_minutes >= 0 and reminder_offset_minutes <= 180),
  send_start_notification boolean not null default true,
  is_active boolean not null default true,
  paused_at timestamptz,
  paused_until date,
  is_default boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_activities_user_active on public.activities(user_id, is_active);
create index if not exists idx_activities_user_category on public.activities(user_id, category);

create trigger set_activities_updated_at
  before update on public.activities
  for each row execute function public.handle_updated_at();

-- ============================================================================
-- 4. ACTIVITY OCCURRENCES
-- ============================================================================
create table if not exists public.activity_occurrences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  local_date date not null,
  scheduled_start_utc timestamptz not null,
  scheduled_end_utc timestamptz not null,
  timezone text not null default 'Asia/Kolkata',
  target_quantity integer not null default 1 check (target_quantity >= 1),
  completed_quantity integer not null default 0 check (completed_quantity >= 0),
  status text not null default 'upcoming' check (status in (
    'upcoming', 'due_soon', 'in_progress', 'completed', 'missed', 'skipped', 'paused'
  )),
  is_rest_day boolean not null default false,
  snoozed_until_utc timestamptz,
  notes text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_activity_occurrence_date unique (activity_id, local_date)
);

create index if not exists idx_occurrences_user_date on public.activity_occurrences(user_id, local_date);
create index if not exists idx_occurrences_user_start on public.activity_occurrences(user_id, scheduled_start_utc);
create index if not exists idx_occurrences_activity_date on public.activity_occurrences(activity_id, local_date desc);

create trigger set_activity_occurrences_updated_at
  before update on public.activity_occurrences
  for each row execute function public.handle_updated_at();

-- ============================================================================
-- 5. ACTIVITY COMPLETIONS
-- ============================================================================
create table if not exists public.activity_completions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  occurrence_id uuid references public.activity_occurrences(id) on delete set null,
  local_date date not null,
  quantity integer not null default 1 check (quantity >= 1),
  duration_minutes integer check (duration_minutes is null or duration_minutes >= 0),
  notes text not null default '',
  completed_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_completions_user_date on public.activity_completions(user_id, local_date desc);
create index if not exists idx_completions_activity on public.activity_completions(activity_id, local_date desc);

-- ============================================================================
-- 6. NOTIFICATION SUBSCRIPTIONS (Web Push)
-- ============================================================================
create table if not exists public.notification_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  user_agent text not null default '',
  device_label text not null default 'Browser Device',
  is_active boolean not null default true,
  failure_count integer not null default 0,
  last_success_at timestamptz,
  last_failure_at timestamptz,
  last_error text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_notification_endpoint unique (endpoint)
);

create index if not exists idx_notif_subs_user_active on public.notification_subscriptions(user_id, is_active);

create trigger set_notification_subscriptions_updated_at
  before update on public.notification_subscriptions
  for each row execute function public.handle_updated_at();

-- ============================================================================
-- 7. NOTIFICATION JOBS (Database-backed Scheduler Queue)
-- ============================================================================
create table if not exists public.notification_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_id uuid references public.activities(id) on delete cascade,
  occurrence_id uuid references public.activity_occurrences(id) on delete cascade,
  idempotency_key text not null,
  job_type text not null check (job_type in ('pre_reminder', 'start_reminder', 'snooze', 'test')),
  title text not null,
  body text not null,
  target_url text not null default '/dashboard',
  scheduled_for_utc timestamptz not null,
  status text not null default 'pending' check (status in (
    'pending', 'processing', 'sent', 'failed', 'cancelled', 'skipped'
  )),
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  next_retry_at timestamptz,
  locked_at timestamptz,
  locked_by text,
  sent_at timestamptz,
  last_error text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_notification_idempotency unique (idempotency_key)
);

create index if not exists idx_notif_jobs_due on public.notification_jobs(status, scheduled_for_utc)
  where status in ('pending', 'failed');
create index if not exists idx_notif_jobs_user_scheduled on public.notification_jobs(user_id, scheduled_for_utc desc);
create index if not exists idx_notif_jobs_occurrence on public.notification_jobs(occurrence_id);

create trigger set_notification_jobs_updated_at
  before update on public.notification_jobs
  for each row execute function public.handle_updated_at();

-- ============================================================================
-- 8. NOTIFICATION DELIVERY LOGS
-- ============================================================================
create table if not exists public.notification_delivery_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid references public.notification_jobs(id) on delete set null,
  subscription_id uuid references public.notification_subscriptions(id) on delete set null,
  status text not null check (status in ('sent', 'failed', 'expired', 'skipped')),
  http_status integer,
  error_message text,
  attempt_number integer not null default 1,
  provider_response jsonb not null default '{}'::jsonb,
  delivered_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_delivery_logs_user_date on public.notification_delivery_logs(user_id, delivered_at desc);
create index if not exists idx_delivery_logs_job on public.notification_delivery_logs(job_id);

-- ============================================================================
-- 9. LEARNING CATEGORIES
-- ============================================================================
create table if not exists public.learning_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null,
  name text not null,
  description text not null default '',
  icon text not null default 'book-open',
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  constraint uq_learning_category_user_slug unique (user_id, slug)
);

-- ============================================================================
-- 10. LEARNING TOPICS
-- ============================================================================
create table if not exists public.learning_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid not null references public.learning_categories(id) on delete cascade,
  title text not null,
  description text not null default '',
  resource_url text,
  project_url text,
  lab_completed boolean not null default false,
  lab_notes text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_learning_topic_cat_title unique (category_id, title)
);

create index if not exists idx_learning_topics_user on public.learning_topics(user_id, category_id);

create trigger set_learning_topics_updated_at
  before update on public.learning_topics
  for each row execute function public.handle_updated_at();

-- ============================================================================
-- 11. LEARNING PROGRESS
-- ============================================================================
create table if not exists public.learning_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  topic_id uuid not null references public.learning_topics(id) on delete cascade,
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'completed')),
  notes text not null default '',
  resource_url text,
  project_url text,
  lab_status text not null default 'not_started' check (lab_status in ('not_started', 'in_progress', 'completed')),
  time_spent_minutes integer not null default 0 check (time_spent_minutes >= 0),
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_learning_progress_user_topic unique (user_id, topic_id)
);

create trigger set_learning_progress_updated_at
  before update on public.learning_progress
  for each row execute function public.handle_updated_at();

-- ============================================================================
-- 12. ACTIVITY-SPECIFIC TRACKERS
-- ============================================================================

-- Exercise logs
create table if not exists public.exercise_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  occurrence_id uuid references public.activity_occurrences(id) on delete set null,
  local_date date not null default current_date,
  exercise_type text not null,
  duration_minutes integer not null check (duration_minutes >= 1 and duration_minutes <= 600),
  intensity text not null default 'moderate' check (intensity in ('light', 'moderate', 'intense')),
  is_rest_recovery boolean not null default false,
  workout_notes text not null default '',
  recovery_notes text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_exercise_logs_user_date on public.exercise_logs(user_id, local_date desc);

create trigger set_exercise_logs_updated_at
  before update on public.exercise_logs
  for each row execute function public.handle_updated_at();

-- Coding logs (LeetCode & HackerRank)
create table if not exists public.coding_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  occurrence_id uuid references public.activity_occurrences(id) on delete set null,
  platform text not null check (platform in ('leetcode', 'hackerrank')),
  title text not null,
  topic text not null default '',
  difficulty text not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  status text not null default 'completed' check (status in ('attempted', 'completed', 'review_needed')),
  problem_url text,
  notes text not null default '',
  local_date date not null default current_date,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_coding_logs_user_date on public.coding_logs(user_id, platform, local_date desc);

create trigger set_coding_logs_updated_at
  before update on public.coding_logs
  for each row execute function public.handle_updated_at();

-- Social / Build-in-Public logs (LinkedIn & GitHub — strictly manual user logs, no fake sync)
create table if not exists public.social_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  occurrence_id uuid references public.activity_occurrences(id) on delete set null,
  platform text not null check (platform in ('linkedin', 'github')),
  title text not null, -- Post title or repository name
  topic text not null default '', -- Post topic or commit summary
  external_url text,
  notes text not null default '',
  local_date date not null default current_date,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_social_logs_user_date on public.social_logs(user_id, platform, local_date desc);

create trigger set_social_logs_updated_at
  before update on public.social_logs
  for each row execute function public.handle_updated_at();

-- Reading logs
create table if not exists public.reading_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  occurrence_id uuid references public.activity_occurrences(id) on delete set null,
  book_name text not null,
  author text not null default '',
  pages_read integer not null check (pages_read >= 0 and pages_read <= 2000),
  daily_target_pages integer not null default 20 check (daily_target_pages >= 1 and daily_target_pages <= 500),
  duration_minutes integer not null default 30 check (duration_minutes >= 0 and duration_minutes <= 600),
  notes text not null default '',
  local_date date not null default current_date,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_reading_logs_user_date on public.reading_logs(user_id, local_date desc);

create trigger set_reading_logs_updated_at
  before update on public.reading_logs
  for each row execute function public.handle_updated_at();

-- German language logs
create table if not exists public.german_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  occurrence_id uuid references public.activity_occurrences(id) on delete set null,
  cefr_level text not null default 'A1' check (cefr_level in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  vocabulary_learned text not null default '',
  grammar_topics text not null default '',
  listening_minutes integer not null default 0 check (listening_minutes >= 0 and listening_minutes <= 360),
  speaking_minutes integer not null default 0 check (speaking_minutes >= 0 and speaking_minutes <= 360),
  notes text not null default '',
  local_date date not null default current_date,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_german_logs_user_date on public.german_logs(user_id, local_date desc);

create trigger set_german_logs_updated_at
  before update on public.german_logs
  for each row execute function public.handle_updated_at();

-- ============================================================================
-- 13. CERTIFICATION RECORDS
-- ============================================================================
create table if not exists public.certification_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  code text not null default '',
  organization text not null,
  official_exam_url text,
  status text not null default 'not_started' check (status in (
    'not_started', 'learning', 'preparing', 'exam_scheduled', 'passed', 'failed'
  )),
  target_date date,
  progress_percent integer not null default 0 check (progress_percent >= 0 and progress_percent <= 100),
  exam_booking_status text not null default 'not_booked' check (exam_booking_status in (
    'not_booked', 'voucher_ready', 'booked', 'rescheduled', 'completed'
  )),
  exam_result text,
  result_verified boolean not null default false,
  credential_url text,
  completion_date date,
  notes text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  -- Never allow completion_date or passed status unless result is explicitly recorded
  constraint chk_cert_verified_completion check (
    status <> 'passed' or (result_verified = true and completion_date is not null)
  )
);

create index if not exists idx_certs_user on public.certification_records(user_id, target_date);

create trigger set_certification_records_updated_at
  before update on public.certification_records
  for each row execute function public.handle_updated_at();

-- ============================================================================
-- 14. WEEKLY REVIEWS
-- ============================================================================
create table if not exists public.weekly_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start_date date not null,
  wins text not null default '',
  challenges text not null default '',
  focus_next_week text not null default '',
  consistency_score integer check (consistency_score is null or (consistency_score >= 0 and consistency_score <= 100)),
  discipline_rating integer check (discipline_rating is null or (discipline_rating >= 1 and discipline_rating <= 10)),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_weekly_review_user_week unique (user_id, week_start_date)
);

create trigger set_weekly_reviews_updated_at
  before update on public.weekly_reviews
  for each row execute function public.handle_updated_at();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) ON EVERY USER-OWNED TABLE
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.activities enable row level security;
alter table public.activity_occurrences enable row level security;
alter table public.activity_completions enable row level security;
alter table public.notification_subscriptions enable row level security;
alter table public.notification_jobs enable row level security;
alter table public.notification_delivery_logs enable row level security;
alter table public.learning_categories enable row level security;
alter table public.learning_topics enable row level security;
alter table public.learning_progress enable row level security;
alter table public.exercise_logs enable row level security;
alter table public.coding_logs enable row level security;
alter table public.social_logs enable row level security;
alter table public.reading_logs enable row level security;
alter table public.german_logs enable row level security;
alter table public.certification_records enable row level security;
alter table public.weekly_reviews enable row level security;

-- Profiles
create policy "profiles_select_own" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "profiles_update_own" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "profiles_delete_own" on public.profiles for delete to authenticated using ((select auth.uid()) = id);

-- User settings
create policy "user_settings_all_own" on public.user_settings for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Activities
create policy "activities_all_own" on public.activities for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Occurrences
create policy "occurrences_all_own" on public.activity_occurrences for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Completions
create policy "completions_all_own" on public.activity_completions for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Notification subscriptions
create policy "notif_subs_all_own" on public.notification_subscriptions for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Notification jobs
create policy "notif_jobs_select_own" on public.notification_jobs for select to authenticated using ((select auth.uid()) = user_id);
create policy "notif_jobs_insert_own" on public.notification_jobs for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "notif_jobs_update_own" on public.notification_jobs for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "notif_jobs_delete_own" on public.notification_jobs for delete to authenticated using ((select auth.uid()) = user_id);

-- Notification delivery logs (read-only to owner; writes happen via service role dispatcher)
create policy "delivery_logs_select_own" on public.notification_delivery_logs for select to authenticated using ((select auth.uid()) = user_id);

-- Learning
create policy "learning_categories_all_own" on public.learning_categories for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "learning_topics_all_own" on public.learning_topics for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "learning_progress_all_own" on public.learning_progress for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Trackers
create policy "exercise_logs_all_own" on public.exercise_logs for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "coding_logs_all_own" on public.coding_logs for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "social_logs_all_own" on public.social_logs for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "reading_logs_all_own" on public.reading_logs for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "german_logs_all_own" on public.german_logs for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Certifications
create policy "certifications_all_own" on public.certification_records for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Weekly reviews
create policy "weekly_reviews_all_own" on public.weekly_reviews for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

