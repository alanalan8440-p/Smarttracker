'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Flame,
  Loader2,
  Plus,
  Trash2,
  Bell,
  Clock,
  BookOpen,
} from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input, Label, NativeSelect, Textarea } from '@/components/ui/input';
import { Switch } from '@/components/ui/primitives';
import { CATEGORY_LABELS, STATUS_META, formatRecurrenceLabel, formatTimeHHMM, cn } from '@/lib/utils';
import type {
  Activity,
  ActivityOccurrence,
  CEFRLevel,
  CodingLog,
  ExerciseLog,
  GermanLog,
  NotificationJob,
  ReadingLog,
  SocialLog,
} from '@/types/database';
import { formatInTimeZone } from 'date-fns-tz';

interface ActivityDetailProps {
  activity: Activity;
  todayLocalDate: string;
  timezone: string;
  occurrences: ActivityOccurrence[];
  upcomingJobs: NotificationJob[];
  currentStreak: number;
  longestStreak: number;
  consistencyPercent: number;
  initialExerciseLogs: ExerciseLog[];
  initialCodingLogs: CodingLog[];
  initialSocialLogs: SocialLog[];
  initialReadingLogs: ReadingLog[];
  initialGermanLogs: GermanLog[];
}

export function ActivityDetailClient({
  activity,
  todayLocalDate,
  timezone,
  occurrences,
  upcomingJobs,
  currentStreak,
  longestStreak,
  consistencyPercent,
  initialExerciseLogs,
  initialCodingLogs,
  initialSocialLogs,
  initialReadingLogs,
  initialGermanLogs,
}: ActivityDetailProps) {
  const [saving, setSaving] = React.useState(false);
  const [occList, setOccList] = React.useState(occurrences);
  const [exerciseLogs, setExerciseLogs] = React.useState(initialExerciseLogs);
  const [codingLogs, setCodingLogs] = React.useState(initialCodingLogs);
  const [socialLogs, setSocialLogs] = React.useState(initialSocialLogs);
  const [readingLogs, setReadingLogs] = React.useState(initialReadingLogs);
  const [germanLogs, setGermanLogs] = React.useState(initialGermanLogs);

  // Tracker form states
  const [exForm, setExForm] = React.useState({
    exercise_type: 'Strength Training',
    duration_minutes: 45,
    intensity: 'moderate' as 'light' | 'moderate' | 'intense',
    is_rest_recovery: false,
    workout_notes: '',
    recovery_notes: '',
    local_date: todayLocalDate,
  });

  const [codeForm, setCodeForm] = React.useState({
    title: '',
    topic: '',
    difficulty: 'medium' as 'easy' | 'medium' | 'hard',
    status: 'completed' as 'attempted' | 'completed' | 'review_needed',
    problem_url: '',
    notes: '',
    local_date: todayLocalDate,
  });

  const [socialForm, setSocialForm] = React.useState({
    title: '',
    topic: '',
    external_url: '',
    notes: '',
    local_date: todayLocalDate,
  });

  const [readForm, setReadForm] = React.useState({
    book_name: '',
    author: '',
    pages_read: 20,
    daily_target_pages: 20,
    duration_minutes: 30,
    notes: '',
    local_date: todayLocalDate,
  });

  const [germanForm, setGermanForm] = React.useState({
    cefr_level: 'A1' as CEFRLevel,
    vocabulary_learned: '',
    grammar_topics: '',
    listening_minutes: 15,
    speaking_minutes: 10,
    notes: '',
    local_date: todayLocalDate,
  });

  const supabase = React.useMemo(() => createClient(), []);
  const todayOcc = occList.find((o) => o.local_date === todayLocalDate) ?? null;

  const markTodayIncrement = async () => {
    if (!todayOcc) return;
    const nextQty = Math.min(todayOcc.target_quantity, todayOcc.completed_quantity + 1);
    const status = nextQty >= todayOcc.target_quantity ? 'completed' : 'in_progress';
    const res = await fetch(`/api/occurrences/${todayOcc.id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status,
        quantity: nextQty,
      }),
    }).catch(() => null);
    if (res?.ok) {
      setOccList((prev) =>
        prev.map((o) =>
          o.id === todayOcc.id ? { ...o, status, completed_quantity: nextQty } : o
        )
      );
    }
  };

  const addExerciseLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error('Sign in required');
      const { data, error } = await supabase
        .from('exercise_logs')
        .insert({
          user_id: user.id,
          occurrence_id: todayOcc?.id ?? null,
          ...exForm,
        })
        .select()
        .single();
      if (error) throw error;
      setExerciseLogs((prev) => [data as ExerciseLog, ...prev]);
      setExForm({ ...exForm, workout_notes: '', recovery_notes: '' });
      toast.success('Workout session logged');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to log workout');
    } finally {
      setSaving(false);
    }
  };

  const addCodingLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeForm.title.trim()) {
      toast.error('Problem title is required');
      return;
    }
    setSaving(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error('Sign in required');
      const platform = activity.category === 'hackerrank' ? 'hackerrank' : 'leetcode';
      const { data, error } = await supabase
        .from('coding_logs')
        .insert({
          user_id: user.id,
          occurrence_id: todayOcc?.id ?? null,
          platform,
          ...codeForm,
          problem_url: codeForm.problem_url.trim() || null,
        })
        .select()
        .single();
      if (error) throw error;
      setCodingLogs((prev) => [data as CodingLog, ...prev]);
      setCodeForm({ ...codeForm, title: '', topic: '', problem_url: '', notes: '' });
      if (codeForm.status === 'completed') {
        await markTodayIncrement();
      }
      toast.success(`${platform === 'leetcode' ? 'LeetCode' : 'HackerRank'} problem logged`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to log problem');
    } finally {
      setSaving(false);
    }
  };

  const addSocialLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!socialForm.title.trim()) {
      toast.error('Title or repository name is required');
      return;
    }
    setSaving(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error('Sign in required');
      const platform = activity.category === 'github' ? 'github' : 'linkedin';
      const { data, error } = await supabase
        .from('social_logs')
        .insert({
          user_id: user.id,
          occurrence_id: todayOcc?.id ?? null,
          platform,
          ...socialForm,
          external_url: socialForm.external_url.trim() || null,
        })
        .select()
        .single();
      if (error) throw error;
      setSocialLogs((prev) => [data as SocialLog, ...prev]);
      setSocialForm({ ...socialForm, title: '', topic: '', external_url: '', notes: '' });
      toast.success(`${platform === 'github' ? 'GitHub' : 'LinkedIn'} update logged`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save entry');
    } finally {
      setSaving(false);
    }
  };

  const addReadingLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!readForm.book_name.trim()) {
      toast.error('Book name is required');
      return;
    }
    setSaving(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error('Sign in required');
      const { data, error } = await supabase
        .from('reading_logs')
        .insert({
          user_id: user.id,
          occurrence_id: todayOcc?.id ?? null,
          ...readForm,
        })
        .select()
        .single();
      if (error) throw error;
      setReadingLogs((prev) => [data as ReadingLog, ...prev]);
      setReadForm({ ...readForm, notes: '' });
      toast.success('Reading session logged');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to log reading');
    } finally {
      setSaving(false);
    }
  };

  const addGermanLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error('Sign in required');
      const { data, error } = await supabase
        .from('german_logs')
        .insert({
          user_id: user.id,
          occurrence_id: todayOcc?.id ?? null,
          ...germanForm,
        })
        .select()
        .single();
      if (error) throw error;
      setGermanLogs((prev) => [data as GermanLog, ...prev]);
      setGermanForm({ ...germanForm, vocabulary_learned: '', grammar_topics: '', notes: '' });
      toast.success('German practice logged');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to log German practice');
    } finally {
      setSaving(false);
    }
  };

  const deleteRow = async (
    table: 'exercise_logs' | 'coding_logs' | 'social_logs' | 'reading_logs' | 'german_logs',
    id: string
  ) => {
    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) {
      toast.error(error.message);
      return;
    }
    if (table === 'exercise_logs') setExerciseLogs((p) => p.filter((x) => x.id !== id));
    if (table === 'coding_logs') setCodingLogs((p) => p.filter((x) => x.id !== id));
    if (table === 'social_logs') setSocialLogs((p) => p.filter((x) => x.id !== id));
    if (table === 'reading_logs') setReadingLogs((p) => p.filter((x) => x.id !== id));
    if (table === 'german_logs') setGermanLogs((p) => p.filter((x) => x.id !== id));
    toast.success('Entry deleted');
  };

  const codingTodayCount = codingLogs.filter(
    (c) => c.local_date === todayLocalDate && c.status === 'completed'
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/activities">
            <ArrowLeft className="h-4 w-4" />
            Back to Activities
          </Link>
        </Button>
      </div>

      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">{activity.name}</h1>
            <Badge variant={activity.is_active ? 'default' : 'warning'}>
              {activity.is_active ? 'Active' : 'Paused'}
            </Badge>
            <Badge variant="secondary">{CATEGORY_LABELS[activity.category]}</Badge>
          </div>
          <p className="mt-1 text-sm text-[#929B94]">
            {activity.description || 'Track sessions, logs, and occurrence history.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-[#929B94]">
          <span className="flex items-center gap-1 rounded-lg border border-[#232F27] bg-[#161E19] px-3 py-2">
            <Clock className="h-3.5 w-3.5 text-[#39FF88]" />
            {formatTimeHHMM(activity.scheduled_time)} ·{' '}
            {formatRecurrenceLabel(
              activity.recurrence_type,
              activity.recurrence_interval,
              activity.recurrence_weekdays
            )}
          </span>
          <span className="flex items-center gap-1 rounded-lg border border-[#232F27] bg-[#161E19] px-3 py-2">
            <Bell className="h-3.5 w-3.5 text-[#39FF88]" />-{activity.reminder_offset_minutes} min
          </span>
        </div>
      </div>

      {/* Streak Summary */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center gap-2 text-xs text-[#929B94]">
            <Flame className="h-4 w-4 text-[#39FF88]" /> Current Streak
          </div>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#39FF88]">
            {currentStreak} days
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2 text-xs text-[#929B94]">
            <CheckCircle2 className="h-4 w-4 text-[#A3FFBF]" /> Longest Streak
          </div>
          <p className="mt-1.5 text-2xl font-bold tabular-nums">{longestStreak} days</p>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-[#929B94]">Consistency (90 days)</div>
          <p className="mt-1.5 text-2xl font-bold tabular-nums">{consistencyPercent}%</p>
        </Card>
      </div>

      {/* Specialized Tracker Panel */}
      {activity.category === 'exercise' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Log Workout / Recovery Session</CardTitle>
              <CardDescription>Track exercise duration, type, intensity, and notes</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={addExerciseLog} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ex-type">Exercise Type</Label>
                    <Input
                      id="ex-type"
                      required
                      value={exForm.exercise_type}
                      onChange={(e) => setExForm({ ...exForm, exercise_type: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ex-dur">Duration (min)</Label>
                    <Input
                      id="ex-dur"
                      type="number"
                      min={1}
                      max={600}
                      value={exForm.duration_minutes}
                      onChange={(e) =>
                        setExForm({ ...exForm, duration_minutes: Number(e.target.value) || 30 })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ex-int">Intensity</Label>
                    <NativeSelect
                      id="ex-int"
                      value={exForm.intensity}
                      onChange={(e) =>
                        setExForm({
                          ...exForm,
                          intensity: e.target.value as 'light' | 'moderate' | 'intense',
                        })
                      }
                    >
                      <option value="light">Light</option>
                      <option value="moderate">Moderate</option>
                      <option value="intense">Intense</option>
                    </NativeSelect>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ex-date">Date</Label>
                    <Input
                      id="ex-date"
                      type="date"
                      value={exForm.local_date}
                      onChange={(e) => setExForm({ ...exForm, local_date: e.target.value })}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-[#232F27] bg-[#111713] px-3 py-2">
                  <span className="text-xs text-[#F5F7F5]">Rest & recovery session</span>
                  <Switch
                    checked={exForm.is_rest_recovery}
                    onCheckedChange={(v) => setExForm({ ...exForm, is_rest_recovery: v })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ex-notes">Workout Notes</Label>
                  <Textarea
                    id="ex-notes"
                    value={exForm.workout_notes}
                    onChange={(e) => setExForm({ ...exForm, workout_notes: e.target.value })}
                    placeholder="Sets, reps, pace, energy level..."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ex-rec">Recovery Notes</Label>
                  <Input
                    id="ex-rec"
                    value={exForm.recovery_notes}
                    onChange={(e) => setExForm({ ...exForm, recovery_notes: e.target.value })}
                    placeholder="Sleep, soreness, stretching..."
                  />
                </div>
                <Button type="submit" disabled={saving} className="w-full">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  Log Session
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Workout History ({exerciseLogs.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 max-h-[460px] overflow-y-auto">
              {exerciseLogs.length === 0 ? (
                <p className="text-sm text-[#929B94]">No exercise sessions logged yet.</p>
              ) : (
                exerciseLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-[#232F27] bg-[#111713] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#F5F7F5]">{log.exercise_type}</p>
                        <p className="text-xs text-[#929B94]">
                          {log.local_date} · {log.duration_minutes} min · {log.intensity}
                          {log.is_rest_recovery ? ' · Recovery' : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteRow('exercise_logs', log.id)}
                        className="text-[#929B94] hover:text-[#FF5B65]"
                        aria-label="Delete workout log"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {log.workout_notes && (
                      <p className="mt-2 text-xs text-[#F5F7F5]/85">{log.workout_notes}</p>
                    )}
                    {log.recovery_notes && (
                      <p className="mt-1 text-xs text-[#A3FFBF]">Recovery: {log.recovery_notes}</p>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {(activity.category === 'leetcode' || activity.category === 'hackerrank') && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>
                  Log {activity.category === 'leetcode' ? 'LeetCode Problem' : 'HackerRank Challenge'}
                </CardTitle>
                <Badge variant={codingTodayCount >= activity.target_quantity ? 'default' : 'warning'}>
                  Today: {codingTodayCount} / {activity.target_quantity}
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={addCodingLog} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="code-title">Problem / Challenge Title</Label>
                  <Input
                    id="code-title"
                    required
                    value={codeForm.title}
                    onChange={(e) => setCodeForm({ ...codeForm, title: e.target.value })}
                    placeholder={
                      activity.category === 'leetcode'
                        ? 'e.g., 146. LRU Cache'
                        : 'e.g., Balanced Brackets'
                    }
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="code-topic">Topic / Category</Label>
                    <Input
                      id="code-topic"
                      value={codeForm.topic}
                      onChange={(e) => setCodeForm({ ...codeForm, topic: e.target.value })}
                      placeholder="DP, Graphs, Arrays..."
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="code-diff">Difficulty</Label>
                    <NativeSelect
                      id="code-diff"
                      value={codeForm.difficulty}
                      onChange={(e) =>
                        setCodeForm({
                          ...codeForm,
                          difficulty: e.target.value as 'easy' | 'medium' | 'hard',
                        })
                      }
                    >
                      <option value="easy">Easy</option>
                      <option value="medium">Medium</option>
                      <option value="hard">Hard</option>
                    </NativeSelect>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="code-status">Status</Label>
                    <NativeSelect
                      id="code-status"
                      value={codeForm.status}
                      onChange={(e) =>
                        setCodeForm({
                          ...codeForm,
                          status: e.target.value as 'attempted' | 'completed' | 'review_needed',
                        })
                      }
                    >
                      <option value="completed">Completed</option>
                      <option value="attempted">Attempted</option>
                      <option value="review_needed">Review Needed</option>
                    </NativeSelect>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="code-date">Completion Date</Label>
                    <Input
                      id="code-date"
                      type="date"
                      value={codeForm.local_date}
                      onChange={(e) => setCodeForm({ ...codeForm, local_date: e.target.value })}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="code-url">Problem URL</Label>
                  <Input
                    id="code-url"
                    type="url"
                    value={codeForm.problem_url}
                    onChange={(e) => setCodeForm({ ...codeForm, problem_url: e.target.value })}
                    placeholder="https://..."
                  />
                </div>
                <Button type="submit" disabled={saving} className="w-full">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  Save Problem Log
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Solved Log ({codingLogs.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 max-h-[460px] overflow-y-auto">
              {codingLogs.length === 0 ? (
                <p className="text-sm text-[#929B94]">No problems logged yet.</p>
              ) : (
                codingLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-[#232F27] bg-[#111713] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold">{log.title}</span>
                          <Badge
                            variant={
                              log.difficulty === 'easy'
                                ? 'default'
                                : log.difficulty === 'medium'
                                  ? 'warning'
                                  : 'error'
                            }
                          >
                            {log.difficulty}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-[#929B94]">
                          {log.local_date} · {log.topic || 'General'} · {log.status}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {log.problem_url && (
                          <a
                            href={log.problem_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[#39FF88] hover:underline"
                            aria-label="Open problem URL"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteRow('coding_logs', log.id)}
                          className="text-[#929B94] hover:text-[#FF5B65]"
                          aria-label="Delete coding log"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {(activity.category === 'linkedin' || activity.category === 'github') && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>
                Log {activity.category === 'github' ? 'GitHub Update' : 'LinkedIn Post'}
              </CardTitle>
              <CardDescription>
                {activity.category === 'github'
                  ? 'Manual contribution log (no automatic GitHub API sync is claimed).'
                  : 'Record published updates, topics, and URLs every 3 days.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={addSocialLog} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="soc-title">
                    {activity.category === 'github' ? 'Repository Name' : 'Post Title'}
                  </Label>
                  <Input
                    id="soc-title"
                    required
                    value={socialForm.title}
                    onChange={(e) => setSocialForm({ ...socialForm, title: e.target.value })}
                    placeholder={
                      activity.category === 'github' ? 'owner/beast-mode' : 'What I learned today...'
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="soc-topic">
                    {activity.category === 'github' ? 'Commit / Update Summary' : 'Post Topic'}
                  </Label>
                  <Input
                    id="soc-topic"
                    value={socialForm.topic}
                    onChange={(e) => setSocialForm({ ...socialForm, topic: e.target.value })}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="soc-url">
                      {activity.category === 'github' ? 'Repository / Commit URL' : 'Post URL'}
                    </Label>
                    <Input
                      id="soc-url"
                      type="url"
                      value={socialForm.external_url}
                      onChange={(e) =>
                        setSocialForm({ ...socialForm, external_url: e.target.value })
                      }
                      placeholder="https://..."
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="soc-date">Date</Label>
                    <Input
                      id="soc-date"
                      type="date"
                      value={socialForm.local_date}
                      onChange={(e) => setSocialForm({ ...socialForm, local_date: e.target.value })}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="soc-notes">Notes</Label>
                  <Textarea
                    id="soc-notes"
                    value={socialForm.notes}
                    onChange={(e) => setSocialForm({ ...socialForm, notes: e.target.value })}
                  />
                </div>
                <Button type="submit" disabled={saving} className="w-full">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  Save Update Log
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Update History ({socialLogs.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 max-h-[460px] overflow-y-auto">
              {socialLogs.length === 0 ? (
                <p className="text-sm text-[#929B94]">No updates recorded yet.</p>
              ) : (
                socialLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-[#232F27] bg-[#111713] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">{log.title}</p>
                        <p className="text-xs text-[#929B94]">
                          {log.local_date} · {log.topic || 'Update'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {log.external_url && (
                          <a
                            href={log.external_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[#39FF88]"
                            aria-label="Open external link"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteRow('social_logs', log.id)}
                          className="text-[#929B94] hover:text-[#FF5B65]"
                          aria-label="Delete log"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {log.notes && <p className="mt-2 text-xs text-[#F5F7F5]/85">{log.notes}</p>}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {activity.category === 'reading' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Log Reading Session</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={addReadingLog} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="rd-book">Book Name</Label>
                    <Input
                      id="rd-book"
                      required
                      value={readForm.book_name}
                      onChange={(e) => setReadForm({ ...readForm, book_name: e.target.value })}
                      placeholder="e.g., Designing Data-Intensive Applications"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="rd-author">Author</Label>
                    <Input
                      id="rd-author"
                      value={readForm.author}
                      onChange={(e) => setReadForm({ ...readForm, author: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="rd-date">Date</Label>
                    <Input
                      id="rd-date"
                      type="date"
                      value={readForm.local_date}
                      onChange={(e) => setReadForm({ ...readForm, local_date: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="rd-pages">Pages Read</Label>
                    <Input
                      id="rd-pages"
                      type="number"
                      min={0}
                      value={readForm.pages_read}
                      onChange={(e) =>
                        setReadForm({ ...readForm, pages_read: Number(e.target.value) || 0 })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="rd-target">Daily Target Pages</Label>
                    <Input
                      id="rd-target"
                      type="number"
                      min={1}
                      value={readForm.daily_target_pages}
                      onChange={(e) =>
                        setReadForm({
                          ...readForm,
                          daily_target_pages: Number(e.target.value) || 20,
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="rd-notes">Key Takeaways / Notes</Label>
                    <Textarea
                      id="rd-notes"
                      value={readForm.notes}
                      onChange={(e) => setReadForm({ ...readForm, notes: e.target.value })}
                    />
                  </div>
                </div>
                <Button type="submit" disabled={saving} className="w-full">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  Log Reading
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Reading History ({readingLogs.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 max-h-[460px] overflow-y-auto">
              {readingLogs.length === 0 ? (
                <p className="text-sm text-[#929B94]">No reading sessions logged yet.</p>
              ) : (
                readingLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-[#232F27] bg-[#111713] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">{log.book_name}</p>
                        <p className="text-xs text-[#929B94]">
                          {log.author || 'Unknown author'} · {log.local_date} · {log.pages_read}/
                          {log.daily_target_pages} pages
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteRow('reading_logs', log.id)}
                        className="text-[#929B94] hover:text-[#FF5B65]"
                        aria-label="Delete reading log"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {log.notes && <p className="mt-2 text-xs text-[#F5F7F5]/85">{log.notes}</p>}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {activity.category === 'german' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Log German Practice</CardTitle>
              <CardDescription>Track vocabulary, grammar, listening, speaking & CEFR level</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={addGermanLog} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="de-level">CEFR Level</Label>
                    <NativeSelect
                      id="de-level"
                      value={germanForm.cefr_level}
                      onChange={(e) =>
                        setGermanForm({ ...germanForm, cefr_level: e.target.value as CEFRLevel })
                      }
                    >
                      {(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as CEFRLevel[]).map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="de-date">Date</Label>
                    <Input
                      id="de-date"
                      type="date"
                      value={germanForm.local_date}
                      onChange={(e) => setGermanForm({ ...germanForm, local_date: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="de-listen">Listening (min)</Label>
                    <Input
                      id="de-listen"
                      type="number"
                      min={0}
                      value={germanForm.listening_minutes}
                      onChange={(e) =>
                        setGermanForm({
                          ...germanForm,
                          listening_minutes: Number(e.target.value) || 0,
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="de-speak">Speaking (min)</Label>
                    <Input
                      id="de-speak"
                      type="number"
                      min={0}
                      value={germanForm.speaking_minutes}
                      onChange={(e) =>
                        setGermanForm({
                          ...germanForm,
                          speaking_minutes: Number(e.target.value) || 0,
                        })
                      }
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="de-vocab">Vocabulary Learned</Label>
                  <Textarea
                    id="de-vocab"
                    value={germanForm.vocabulary_learned}
                    onChange={(e) =>
                      setGermanForm({ ...germanForm, vocabulary_learned: e.target.value })
                    }
                    placeholder="der Erfolg, die Disziplin, üben..."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="de-grammar">Grammar Topics</Label>
                  <Input
                    id="de-grammar"
                    value={germanForm.grammar_topics}
                    onChange={(e) =>
                      setGermanForm({ ...germanForm, grammar_topics: e.target.value })
                    }
                    placeholder="Akkusativ, Trennbare Verben..."
                  />
                </div>
                <Button type="submit" disabled={saving} className="w-full">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  Log Practice
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Practice History ({germanLogs.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 max-h-[460px] overflow-y-auto">
              {germanLogs.length === 0 ? (
                <p className="text-sm text-[#929B94]">No German sessions logged yet.</p>
              ) : (
                germanLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-[#232F27] bg-[#111713] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge variant="default">{log.cefr_level}</Badge>
                          <span className="text-xs text-[#929B94]">
                            {log.local_date} · Listen {log.listening_minutes}m · Speak{' '}
                            {log.speaking_minutes}m
                          </span>
                        </div>
                        {log.grammar_topics && (
                          <p className="mt-1.5 text-xs text-[#A3FFBF]">
                            Grammar: {log.grammar_topics}
                          </p>
                        )}
                        {log.vocabulary_learned && (
                          <p className="mt-1 text-xs text-[#F5F7F5]/85">
                            Vocab: {log.vocabulary_learned}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteRow('german_logs', log.id)}
                        className="text-[#929B94] hover:text-[#FF5B65]"
                        aria-label="Delete German log"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {activity.category === 'technical_learning' && (
        <Card className="p-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#39FF88]" /> Technical Learning Hub
            </h2>
            <p className="mt-1 text-sm text-[#929B94]">
              Track Networking, Cybersecurity, Cloud, ML, and AI topics with labs and notes.
            </p>
          </div>
          <Button asChild>
            <Link href="/learning">Open Learning Hub</Link>
          </Button>
        </Card>
      )}

      {/* Upcoming Notifications & Occurrence History */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Scheduled Reminders</CardTitle>
            <CardDescription>Queued database jobs ready for server-side push dispatch</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {upcomingJobs.length === 0 ? (
              <p className="text-sm text-[#929B94]">No pending reminders queued.</p>
            ) : (
              upcomingJobs.slice(0, 8).map((job) => (
                <div
                  key={job.id}
                  className="flex items-center justify-between rounded-xl border border-[#232F27] bg-[#111713] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-medium text-[#F5F7F5]">{job.job_type.replace('_', ' ')}</p>
                    <p className="text-[#929B94]">
                      {formatInTimeZone(new Date(job.scheduled_for_utc), timezone, 'd MMM, h:mm a')}
                    </p>
                  </div>
                  <Badge variant="default">{job.status}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Occurrence History</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-[320px] overflow-y-auto">
            {occList.length === 0 ? (
              <p className="text-sm text-[#929B94]">No occurrences recorded yet.</p>
            ) : (
              occList.slice(0, 14).map((occ) => {
                const meta = STATUS_META[occ.status];
                return (
                  <div
                    key={occ.id}
                    className="flex items-center justify-between rounded-xl border border-[#232F27] bg-[#111713] px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-medium tabular-nums text-[#F5F7F5]">
                      {occ.local_date}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[#929B94]">
                        {occ.completed_quantity}/{occ.target_quantity}
                      </span>
                      <span
                        className={cn(
                          'rounded-full border px-2 py-0.5 text-[11px] font-medium',
                          meta.colorClass,
                          meta.bgClass,
                          meta.borderClass
                        )}
                      >
                        {meta.label}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

