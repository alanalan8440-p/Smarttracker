export type ActivityCategory =
  | 'exercise'
  | 'linkedin'
  | 'leetcode'
  | 'hackerrank'
  | 'github'
  | 'technical_learning'
  | 'reading'
  | 'german'
  | 'general';

export type RecurrenceType = 'daily' | 'every_n_days' | 'weekly' | 'once';

export type OccurrenceStatus =
  | 'upcoming'
  | 'due_soon'
  | 'in_progress'
  | 'completed'
  | 'missed'
  | 'skipped'
  | 'paused';

export type NotificationJobType = 'pre_reminder' | 'start_reminder' | 'snooze' | 'test';
export type NotificationJobStatus =
  | 'pending'
  | 'processing'
  | 'sent'
  | 'failed'
  | 'cancelled'
  | 'skipped';

export type CertificationStatus =
  | 'not_started'
  | 'learning'
  | 'preparing'
  | 'exam_scheduled'
  | 'passed'
  | 'failed';

export type ExamBookingStatus =
  | 'not_booked'
  | 'voucher_ready'
  | 'booked'
  | 'rescheduled'
  | 'completed';

export type CEFRLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  timezone: string;
  tagline: string;
  created_at: string;
  updated_at: string;
}

export interface UserSettings {
  user_id: string;
  timezone: string;
  default_reminder_offset_minutes: number;
  send_start_notification: boolean;
  notifications_enabled: boolean;
  notification_sound: boolean;
  in_app_reminders_enabled: boolean;
  start_of_day_hour: number;
  theme: 'dark-neon' | 'dark-minimal';
  snooze_duration_minutes: number;
  created_at: string;
  updated_at: string;
}

export interface Activity {
  id: string;
  user_id: string;
  name: string;
  description: string;
  category: ActivityCategory;
  recurrence_type: RecurrenceType;
  recurrence_interval: number;
  recurrence_weekdays: number[] | null;
  anchor_date: string; // YYYY-MM-DD in user's local timezone
  scheduled_time: string; // HH:MM:SS or HH:MM
  duration_minutes: number;
  target_quantity: number;
  target_unit: string;
  reminder_offset_minutes: number;
  send_start_notification: boolean;
  is_active: boolean;
  paused_at: string | null;
  paused_until: string | null;
  is_default: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface ActivityOccurrence {
  id: string;
  user_id: string;
  activity_id: string;
  local_date: string; // YYYY-MM-DD
  scheduled_start_utc: string;
  scheduled_end_utc: string;
  timezone: string;
  target_quantity: number;
  completed_quantity: number;
  status: OccurrenceStatus;
  is_rest_day: boolean;
  snoozed_until_utc: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
  activity?: Activity;
}

export interface ActivityCompletion {
  id: string;
  user_id: string;
  activity_id: string;
  occurrence_id: string | null;
  local_date: string;
  quantity: number;
  duration_minutes: number | null;
  notes: string;
  completed_at: string;
  created_at: string;
}

export interface NotificationSubscription {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string;
  device_label: string;
  is_active: boolean;
  failure_count: number;
  last_success_at: string | null;
  last_failure_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationJob {
  id: string;
  user_id: string;
  activity_id: string | null;
  occurrence_id: string | null;
  idempotency_key: string;
  job_type: NotificationJobType;
  title: string;
  body: string;
  target_url: string;
  scheduled_for_utc: string;
  status: NotificationJobStatus;
  attempts: number;
  max_attempts: number;
  next_retry_at: string | null;
  locked_at: string | null;
  locked_by: string | null;
  sent_at: string | null;
  last_error: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface NotificationDeliveryLog {
  id: string;
  user_id: string;
  job_id: string | null;
  subscription_id: string | null;
  status: 'sent' | 'failed' | 'expired' | 'skipped';
  http_status: number | null;
  error_message: string | null;
  attempt_number: number;
  provider_response: Record<string, unknown>;
  delivered_at: string;
}

export interface LearningCategory {
  id: string;
  user_id: string;
  slug: string;
  name: string;
  description: string;
  icon: string;
  sort_order: number;
  created_at: string;
}

export interface LearningTopic {
  id: string;
  user_id: string;
  category_id: string;
  title: string;
  description: string;
  resource_url: string | null;
  project_url: string | null;
  lab_completed: boolean;
  lab_notes: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface LearningProgress {
  id: string;
  user_id: string;
  topic_id: string;
  status: 'not_started' | 'in_progress' | 'completed';
  notes: string;
  resource_url: string | null;
  project_url: string | null;
  lab_status: 'not_started' | 'in_progress' | 'completed';
  time_spent_minutes: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExerciseLog {
  id: string;
  user_id: string;
  occurrence_id: string | null;
  local_date: string;
  exercise_type: string;
  duration_minutes: number;
  intensity: 'light' | 'moderate' | 'intense';
  is_rest_recovery: boolean;
  workout_notes: string;
  recovery_notes: string;
  created_at: string;
  updated_at: string;
}

export interface CodingLog {
  id: string;
  user_id: string;
  occurrence_id: string | null;
  platform: 'leetcode' | 'hackerrank';
  title: string;
  topic: string;
  difficulty: 'easy' | 'medium' | 'hard';
  status: 'attempted' | 'completed' | 'review_needed';
  problem_url: string | null;
  notes: string;
  local_date: string;
  created_at: string;
  updated_at: string;
}

export interface SocialLog {
  id: string;
  user_id: string;
  occurrence_id: string | null;
  platform: 'linkedin' | 'github';
  title: string;
  topic: string;
  external_url: string | null;
  notes: string;
  local_date: string;
  created_at: string;
  updated_at: string;
}

export interface ReadingLog {
  id: string;
  user_id: string;
  occurrence_id: string | null;
  book_name: string;
  author: string;
  pages_read: number;
  daily_target_pages: number;
  duration_minutes: number;
  notes: string;
  local_date: string;
  created_at: string;
  updated_at: string;
}

export interface GermanLog {
  id: string;
  user_id: string;
  occurrence_id: string | null;
  cefr_level: CEFRLevel;
  vocabulary_learned: string;
  grammar_topics: string;
  listening_minutes: number;
  speaking_minutes: number;
  notes: string;
  local_date: string;
  created_at: string;
  updated_at: string;
}

export interface CertificationRecord {
  id: string;
  user_id: string;
  name: string;
  code: string;
  organization: string;
  official_exam_url: string | null;
  status: CertificationStatus;
  target_date: string | null;
  progress_percent: number;
  exam_booking_status: ExamBookingStatus;
  exam_result: string | null;
  result_verified: boolean;
  credential_url: string | null;
  completion_date: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface WeeklyReview {
  id: string;
  user_id: string;
  week_start_date: string;
  wins: string;
  challenges: string;
  focus_next_week: string;
  consistency_score: number | null;
  discipline_rating: number | null;
  created_at: string;
  updated_at: string;
}

