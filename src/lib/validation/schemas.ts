import { z } from 'zod';

const timeHHMMRegex = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const optionalHttpUrl = z
  .string()
  .trim()
  .optional()
  .nullable()
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const u = new URL(val);
        return u.protocol === 'https:' || u.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'Enter a valid http:// or https:// URL' }
  )
  .transform((val) => (val ? val : null));

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const signupSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your name').max(100),
  email: z.string().trim().email('Enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

export const resetPasswordSchema = z.object({
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const activityCategorySchema = z.enum([
  'exercise',
  'linkedin',
  'leetcode',
  'hackerrank',
  'github',
  'technical_learning',
  'reading',
  'german',
  'general',
]);

export const activitySchema = z.object({
  name: z.string().trim().min(1, 'Activity name is required').max(100),
  description: z.string().trim().max(500).default(''),
  category: activityCategorySchema.default('general'),
  recurrence_type: z.enum(['daily', 'every_n_days', 'weekly', 'once']).default('daily'),
  recurrence_interval: z.coerce.number().int().min(1).max(365).default(1),
  recurrence_weekdays: z.array(z.number().int().min(0).max(6)).nullable().optional(),
  anchor_date: z.string().regex(dateRegex, 'Invalid date (YYYY-MM-DD)'),
  scheduled_time: z.string().regex(timeHHMMRegex, 'Invalid time (HH:MM)'),
  duration_minutes: z.coerce.number().int().min(5).max(480).default(45),
  target_quantity: z.coerce.number().int().min(1).max(1000).default(1),
  target_unit: z.string().trim().min(1).max(40).default('session'),
  reminder_offset_minutes: z.coerce.number().int().min(0).max(180).default(10),
  send_start_notification: z.boolean().default(true),
  is_active: z.boolean().default(true),
});

export const pushSubscriptionSchema = z.object({
  subscription: z.object({
    endpoint: z.string().url().startsWith('https://'),
    keys: z.object({
      p256dh: z.string().min(10),
      auth: z.string().min(6),
    }),
  }),
  deviceLabel: z.string().trim().max(120).optional().default('Browser Device'),
  oldEndpoint: z.string().url().nullable().optional(),
});

export const exerciseLogSchema = z.object({
  occurrence_id: z.string().uuid().nullable().optional(),
  local_date: z.string().regex(dateRegex),
  exercise_type: z.string().trim().min(1, 'Enter workout type').max(100),
  duration_minutes: z.coerce.number().int().min(1).max(600),
  intensity: z.enum(['light', 'moderate', 'intense']).default('moderate'),
  is_rest_recovery: z.boolean().default(false),
  workout_notes: z.string().trim().max(1000).default(''),
  recovery_notes: z.string().trim().max(1000).default(''),
});

export const codingLogSchema = z.object({
  occurrence_id: z.string().uuid().nullable().optional(),
  platform: z.enum(['leetcode', 'hackerrank']),
  title: z.string().trim().min(1, 'Problem title is required').max(160),
  topic: z.string().trim().max(100).default(''),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  status: z.enum(['attempted', 'completed', 'review_needed']).default('completed'),
  problem_url: optionalHttpUrl,
  notes: z.string().trim().max(1000).default(''),
  local_date: z.string().regex(dateRegex),
});

export const socialLogSchema = z.object({
  occurrence_id: z.string().uuid().nullable().optional(),
  platform: z.enum(['linkedin', 'github']),
  title: z.string().trim().min(1, 'Title or repository name is required').max(160),
  topic: z.string().trim().max(200).default(''),
  external_url: optionalHttpUrl,
  notes: z.string().trim().max(1500).default(''),
  local_date: z.string().regex(dateRegex),
});

export const readingLogSchema = z.object({
  occurrence_id: z.string().uuid().nullable().optional(),
  book_name: z.string().trim().min(1, 'Book name is required').max(160),
  author: z.string().trim().max(120).default(''),
  pages_read: z.coerce.number().int().min(0).max(2000),
  daily_target_pages: z.coerce.number().int().min(1).max(500).default(20),
  duration_minutes: z.coerce.number().int().min(0).max(600).default(30),
  notes: z.string().trim().max(1000).default(''),
  local_date: z.string().regex(dateRegex),
});

export const germanLogSchema = z.object({
  occurrence_id: z.string().uuid().nullable().optional(),
  cefr_level: z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']).default('A1'),
  vocabulary_learned: z.string().trim().max(1500).default(''),
  grammar_topics: z.string().trim().max(1000).default(''),
  listening_minutes: z.coerce.number().int().min(0).max(360).default(0),
  speaking_minutes: z.coerce.number().int().min(0).max(360).default(0),
  notes: z.string().trim().max(1000).default(''),
  local_date: z.string().regex(dateRegex),
});

export const certificationSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    code: z.string().trim().max(40).default(''),
    organization: z.string().trim().min(2).max(120),
    official_exam_url: optionalHttpUrl,
    status: z.enum([
      'not_started',
      'learning',
      'preparing',
      'exam_scheduled',
      'passed',
      'failed',
    ]),
    target_date: z.string().regex(dateRegex).nullable().optional(),
    progress_percent: z.coerce.number().int().min(0).max(100).default(0),
    exam_booking_status: z
      .enum(['not_booked', 'voucher_ready', 'booked', 'rescheduled', 'completed'])
      .default('not_booked'),
    exam_result: z.string().trim().max(120).nullable().optional(),
    result_verified: z.boolean().default(false),
    credential_url: optionalHttpUrl,
    completion_date: z.string().regex(dateRegex).nullable().optional(),
    notes: z.string().trim().max(1500).default(''),
  })
  .refine(
    (data) => {
      if (data.status === 'passed') {
        return data.result_verified && Boolean(data.completion_date);
      }
      return true;
    },
    {
      message:
        'A certification can only be marked Passed after you verify the exam result and enter a completion date.',
      path: ['result_verified'],
    }
  );

export const settingsSchema = z.object({
  full_name: z.string().trim().max(100),
  timezone: z.string().trim().min(1).max(80),
  default_reminder_offset_minutes: z.coerce.number().int().min(0).max(180),
  send_start_notification: z.boolean(),
  notifications_enabled: z.boolean(),
  notification_sound: z.boolean(),
  in_app_reminders_enabled: z.boolean(),
  start_of_day_hour: z.coerce.number().int().min(0).max(12),
  snooze_duration_minutes: z.coerce.number().int().min(5).max(60),
  theme: z.enum(['dark-neon', 'dark-minimal']),
});

export const weeklyReviewSchema = z.object({
  week_start_date: z.string().regex(dateRegex),
  wins: z.string().trim().max(2000).default(''),
  challenges: z.string().trim().max(2000).default(''),
  focus_next_week: z.string().trim().max(2000).default(''),
  consistency_score: z.coerce.number().int().min(0).max(100).nullable().optional(),
  discipline_rating: z.coerce.number().int().min(1).max(10).nullable().optional(),
});

export const notificationActionSchema = z.object({
  action: z.enum(['snooze', 'complete']),
  occurrenceId: z.string().uuid(),
  activityId: z.string().uuid().nullable().optional(),
  jobId: z.string().uuid().nullable().optional(),
  minutes: z.coerce.number().int().min(5).max(60).optional().default(10),
  token: z.string().min(16).optional(),
});

