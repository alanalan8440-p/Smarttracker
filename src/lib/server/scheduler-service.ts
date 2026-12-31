import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  addDaysToLocalDate,
  generateOccurrencesInRange,
  getTodayLocalDate,
} from '@/lib/domain/recurrence';
import { planOccurrenceReminders } from '@/lib/domain/notifications';
import type { Activity, ActivityOccurrence } from '@/types/database';

/**
 * Ensures `activity_occurrences` and idempotent `notification_jobs` exist for a user
 * across the given local date range (default: yesterday through +14 days).
 * Safe to call repeatedly — uses UNIQUE constraints on (activity_id, local_date)
 * and notification_jobs.idempotency_key so duplicates are impossible.
 */
export async function syncUserOccurrencesAndJobs(params: {
  supabase: SupabaseClient;
  userId: string;
  timezone: string;
  startLocalDate?: string;
  endLocalDate?: string;
  activityId?: string;
}): Promise<{ occurrencesEnsured: number; jobsQueued: number }> {
  const { supabase, userId, timezone } = params;
  const today = getTodayLocalDate(timezone);
  const startDate = params.startLocalDate ?? today;
  const endDate = params.endLocalDate ?? addDaysToLocalDate(today, 14);

  let actQuery = supabase
    .from('activities')
    .select('*')
    .eq('user_id', userId)
    .eq('is_active', true);

  if (params.activityId) {
    actQuery = actQuery.eq('id', params.activityId);
  }

  const { data: activities, error: actError } = await actQuery;
  if (actError) throw new Error(actError.message);

  const actList = (activities ?? []) as Activity[];
  if (actList.length === 0) {
    return { occurrencesEnsured: 0, jobsQueued: 0 };
  }

  const plannedRows = actList.flatMap((act) =>
    generateOccurrencesInRange(act, startDate, endDate, timezone).map((p) => ({
      user_id: userId,
      ...p,
    }))
  );

  if (plannedRows.length === 0) {
    return { occurrencesEnsured: 0, jobsQueued: 0 };
  }

  // Insert missing occurrences without overwriting completed/skipped/notes
  const { error: upsertErr } = await supabase
    .from('activity_occurrences')
    .upsert(plannedRows, {
      onConflict: 'activity_id,local_date',
      ignoreDuplicates: true,
    });
  if (upsertErr) throw new Error(upsertErr.message);

  // Fetch occurrences in window to queue notification jobs
  let occQuery = supabase
    .from('activity_occurrences')
    .select('*')
    .eq('user_id', userId)
    .gte('local_date', startDate)
    .lte('local_date', endDate);
  if (params.activityId) {
    occQuery = occQuery.eq('activity_id', params.activityId);
  }

  const { data: occurrences, error: occErr } = await occQuery;
  if (occErr) throw new Error(occErr.message);

  const activityMap = new Map(actList.map((a) => [a.id, a]));
  const jobRows: Array<Record<string, unknown>> = [];
  const now = new Date();

  for (const occ of (occurrences ?? []) as ActivityOccurrence[]) {
    if (occ.status === 'completed' || occ.status === 'skipped' || occ.status === 'paused') {
      continue;
    }
    const act = activityMap.get(occ.activity_id);
    if (!act || !act.is_active) continue;

    const planned = planOccurrenceReminders({
      occurrenceId: occ.id,
      activityId: act.id,
      activityName: act.name,
      scheduledStartUtc: occ.scheduled_start_utc,
      reminderOffsetMinutes: act.reminder_offset_minutes,
      sendStartNotification: act.send_start_notification,
      targetQuantity: occ.target_quantity,
      targetUnit: act.target_unit,
      now,
    });

    for (const j of planned) {
      jobRows.push({
        user_id: userId,
        activity_id: act.id,
        occurrence_id: occ.id,
        ...j,
        status: 'pending',
      });
    }
  }

  if (jobRows.length > 0) {
    const { error: jobErr } = await supabase
      .from('notification_jobs')
      .upsert(jobRows, {
        onConflict: 'idempotency_key',
        ignoreDuplicates: true,
      });
    if (jobErr) throw new Error(jobErr.message);
  }

  return {
    occurrencesEnsured: plannedRows.length,
    jobsQueued: jobRows.length,
  };
}

/**
 * Cancels future pending reminder jobs for an activity (called on pause, delete, or schedule change)
 * and optionally rebuilds upcoming occurrences/jobs.
 */
export async function rebuildFutureScheduleForActivity(params: {
  supabase: SupabaseClient;
  userId: string;
  activity: Activity;
  timezone: string;
}): Promise<void> {
  const { supabase, userId, activity, timezone } = params;
  const nowIso = new Date().toISOString();
  const today = getTodayLocalDate(timezone);

  // Cancel all future pending/failed reminder jobs for this activity
  await supabase
    .from('notification_jobs')
    .update({ status: 'cancelled', last_error: 'Schedule updated or activity paused' })
    .eq('user_id', userId)
    .eq('activity_id', activity.id)
    .in('status', ['pending', 'failed'])
    .gte('scheduled_for_utc', nowIso);

  if (!activity.is_active) {
    // Mark future uncompleted occurrences as paused (never mutate historical completed rows)
    await supabase
      .from('activity_occurrences')
      .update({ status: 'paused' })
      .eq('user_id', userId)
      .eq('activity_id', activity.id)
      .gte('local_date', today)
      .in('status', ['upcoming', 'due_soon']);
    return;
  }

  // Delete uncompleted future occurrences (upcoming/due_soon/paused) so schedule changes apply cleanly
  // without touching completed/skipped/historical records.
  const endDate = addDaysToLocalDate(today, 30);
  await supabase
    .from('activity_occurrences')
    .delete()
    .eq('user_id', userId)
    .eq('activity_id', activity.id)
    .gte('local_date', today)
    .in('status', ['upcoming', 'due_soon', 'paused']);

  await syncUserOccurrencesAndJobs({
    supabase,
    userId,
    timezone,
    startLocalDate: today,
    endLocalDate: endDate,
    activityId: activity.id,
  });
}

