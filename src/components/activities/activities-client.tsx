'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Plus,
  Pencil,
  Trash2,
  Pause,
  Play,
  Bell,
  Clock,
  Target,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input, Label, NativeSelect, Textarea } from '@/components/ui/input';
import { Switch } from '@/components/ui/primitives';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@/components/ui/primitives';
import { CATEGORY_LABELS, formatRecurrenceLabel, formatTimeHHMM } from '@/lib/utils';
import type { Activity, ActivityCategory, RecurrenceType } from '@/types/database';

const WEEKDAY_OPTIONS = [
  { val: 1, label: 'Mon' },
  { val: 2, label: 'Tue' },
  { val: 3, label: 'Wed' },
  { val: 4, label: 'Thu' },
  { val: 5, label: 'Fri' },
  { val: 6, label: 'Sat' },
  { val: 0, label: 'Sun' },
];

interface ActivityFormState {
  name: string;
  description: string;
  category: ActivityCategory;
  recurrence_type: RecurrenceType;
  recurrence_interval: number;
  recurrence_weekdays: number[];
  anchor_date: string;
  scheduled_time: string;
  duration_minutes: number;
  target_quantity: number;
  target_unit: string;
  reminder_offset_minutes: number;
  send_start_notification: boolean;
  is_active: boolean;
}

function defaultForm(today: string): ActivityFormState {
  return {
    name: '',
    description: '',
    category: 'general',
    recurrence_type: 'daily',
    recurrence_interval: 1,
    recurrence_weekdays: [1, 3, 5],
    anchor_date: today,
    scheduled_time: '09:00',
    duration_minutes: 45,
    target_quantity: 1,
    target_unit: 'session',
    reminder_offset_minutes: 10,
    send_start_notification: true,
    is_active: true,
  };
}

export function ActivitiesClient({
  initialActivities,
  todayLocalDate,
  timezone,
}: {
  initialActivities: Activity[];
  todayLocalDate: string;
  timezone: string;
}) {
  const [activities, setActivities] = React.useState(initialActivities);
  const [filter, setFilter] = React.useState<'all' | 'active' | 'paused'>('all');
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Activity | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Activity | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [form, setForm] = React.useState<ActivityFormState>(() => defaultForm(todayLocalDate));

  const openCreate = () => {
    setEditing(null);
    setForm(defaultForm(todayLocalDate));
    setDialogOpen(true);
  };

  const openEdit = (act: Activity) => {
    setEditing(act);
    setForm({
      name: act.name,
      description: act.description,
      category: act.category,
      recurrence_type: act.recurrence_type,
      recurrence_interval: act.recurrence_interval,
      recurrence_weekdays: act.recurrence_weekdays ?? [1, 3, 5],
      anchor_date: act.anchor_date,
      scheduled_time: act.scheduled_time.slice(0, 5),
      duration_minutes: act.duration_minutes,
      target_quantity: act.target_quantity,
      target_unit: act.target_unit,
      reminder_offset_minutes: act.reminder_offset_minutes,
      send_start_notification: act.send_start_notification,
      is_active: act.is_active,
    });
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('Activity name is required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        recurrence_interval:
          form.recurrence_type === 'every_n_days' ? Number(form.recurrence_interval) : 1,
        recurrence_weekdays: form.recurrence_type === 'weekly' ? form.recurrence_weekdays : null,
      };
      const url = editing ? `/api/activities/${editing.id}` : '/api/activities';
      const method = editing ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to save activity');
        return;
      }
      if (editing) {
        setActivities((prev) =>
          prev.map((a) => (a.id === editing.id ? (json.activity as Activity) : a))
        );
        toast.success('Activity updated & future reminders rescheduled');
      } else {
        setActivities((prev) => [...prev, json.activity as Activity]);
        toast.success('Activity created & reminders queued');
      }
      setDialogOpen(false);
    } catch {
      toast.error('Network error saving activity');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (act: Activity) => {
    setBusyId(act.id);
    try {
      const res = await fetch(`/api/activities/${act.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !act.is_active }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Could not update status');
        return;
      }
      setActivities((prev) =>
        prev.map((a) => (a.id === act.id ? (json.activity as Activity) : a))
      );
      toast.success(
        act.is_active
          ? `${act.name} paused — future reminders cancelled`
          : `${act.name} resumed — reminders scheduled`
      );
    } catch {
      toast.error('Network error');
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      const res = await fetch(`/api/activities/${deleteTarget.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const json = await res.json();
        toast.error(json.error || 'Delete failed');
        return;
      }
      setActivities((prev) => prev.filter((a) => a.id !== deleteTarget.id));
      toast.success(`${deleteTarget.name} deleted`);
    } catch {
      toast.error('Network error deleting activity');
    } finally {
      setBusyId(null);
      setDeleteTarget(null);
    }
  };

  const filtered = activities.filter((a) => {
    if (filter === 'active') return a.is_active;
    if (filter === 'paused') return !a.is_active;
    return true;
  });

  const toggleWeekday = (wd: number) => {
    setForm((prev) => {
      const exists = prev.recurrence_weekdays.includes(wd);
      const next = exists
        ? prev.recurrence_weekdays.filter((d) => d !== wd)
        : [...prev.recurrence_weekdays, wd];
      return { ...prev, recurrence_weekdays: next.length > 0 ? next : [wd] };
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My Activities</h1>
          <p className="mt-1 text-sm text-[#929B94]">
            Manage recurring schedules, targets, reminder offsets, and open dedicated trackers ({timezone}).
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          New Activity
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {(['all', 'active', 'paused'] as const).map((key) => (
          <Button
            key={key}
            size="sm"
            variant={filter === key ? 'default' : 'outline'}
            onClick={() => setFilter(key)}
          >
            {key === 'all'
              ? `All (${activities.length})`
              : key === 'active'
                ? `Active (${activities.filter((a) => a.is_active).length})`
                : `Paused (${activities.filter((a) => !a.is_active).length})`}
          </Button>
        ))}
      </div>

      {/* Activity Grid */}
      {filtered.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-sm text-[#929B94]">No activities match this filter.</p>
          <Button size="sm" className="mt-4" onClick={openCreate}>
            Create Activity
          </Button>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((act) => (
            <Card key={act.id} className="flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-[#F5F7F5]">{act.name}</h2>
                    <p className="text-xs text-[#929B94]">{CATEGORY_LABELS[act.category]}</p>
                  </div>
                  <Badge variant={act.is_active ? 'default' : 'warning'}>
                    {act.is_active ? 'Active' : 'Paused'}
                  </Badge>
                </div>

                {act.description && (
                  <p className="mt-2 line-clamp-2 text-xs text-[#929B94]">{act.description}</p>
                )}

                <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                  <div className="flex items-center gap-1.5 rounded-lg bg-[#111713] px-2.5 py-2 text-[#F5F7F5]">
                    <Clock className="h-3.5 w-3.5 text-[#39FF88]" />
                    <span className="tabular-nums">{formatTimeHHMM(act.scheduled_time)}</span>
                  </div>
                  <div className="flex items-center gap-1.5 rounded-lg bg-[#111713] px-2.5 py-2 text-[#F5F7F5]">
                    <Target className="h-3.5 w-3.5 text-[#A3FFBF]" />
                    <span>
                      {act.target_quantity} {act.target_unit}
                    </span>
                  </div>
                  <div className="col-span-2 flex items-center justify-between rounded-lg bg-[#111713] px-2.5 py-2 text-[#929B94]">
                    <span>
                      {formatRecurrenceLabel(
                        act.recurrence_type,
                        act.recurrence_interval,
                        act.recurrence_weekdays
                      )}
                      {act.recurrence_type === 'every_n_days' ? ` (anchor ${act.anchor_date})` : ''}
                    </span>
                    <span className="flex items-center gap-1 text-[#39FF88]">
                      <Bell className="h-3 w-3" />-{act.reminder_offset_minutes}m
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#232F27] pt-3">
                <div className="flex items-center gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Edit ${act.name}`}
                    onClick={() => openEdit(act)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    disabled={busyId === act.id}
                    aria-label={act.is_active ? `Pause ${act.name}` : `Resume ${act.name}`}
                    onClick={() => toggleActive(act)}
                  >
                    {act.is_active ? (
                      <Pause className="h-4 w-4 text-[#F5B942]" />
                    ) : (
                      <Play className="h-4 w-4 text-[#39FF88]" />
                    )}
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    disabled={busyId === act.id}
                    aria-label={`Delete ${act.name}`}
                    onClick={() => setDeleteTarget(act)}
                  >
                    <Trash2 className="h-4 w-4 text-[#FF5B65]" />
                  </Button>
                </div>

                <Button size="sm" variant="outline" asChild>
                  <Link href={`/activities/${act.id}`}>
                    Tracker & History <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.name}` : 'Create New Activity'}</DialogTitle>
            <DialogDescription>
              Schedule updates immediately rebuild upcoming occurrences and push reminder jobs.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="act-name">Activity Name</Label>
                <Input
                  id="act-name"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g., System Design Study"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="act-category">Category / Tracker</Label>
                <NativeSelect
                  id="act-category"
                  value={form.category}
                  onChange={(e) =>
                    setForm({ ...form, category: e.target.value as ActivityCategory })
                  }
                >
                  {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </NativeSelect>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="act-time">Scheduled Time ({timezone})</Label>
                <Input
                  id="act-time"
                  type="time"
                  required
                  value={form.scheduled_time}
                  onChange={(e) => setForm({ ...form, scheduled_time: e.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="act-rec">Recurrence</Label>
                <NativeSelect
                  id="act-rec"
                  value={form.recurrence_type}
                  onChange={(e) =>
                    setForm({ ...form, recurrence_type: e.target.value as RecurrenceType })
                  }
                >
                  <option value="daily">Daily</option>
                  <option value="every_n_days">Every N days (anchored)</option>
                  <option value="weekly">Specific weekdays</option>
                  <option value="once">One-time</option>
                </NativeSelect>
              </div>

              {form.recurrence_type === 'every_n_days' ? (
                <div className="space-y-1.5">
                  <Label htmlFor="act-interval">Every N Days</Label>
                  <Input
                    id="act-interval"
                    type="number"
                    min={1}
                    max={365}
                    value={form.recurrence_interval}
                    onChange={(e) =>
                      setForm({ ...form, recurrence_interval: Number(e.target.value) || 1 })
                    }
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="act-anchor">Start / Anchor Date</Label>
                  <Input
                    id="act-anchor"
                    type="date"
                    required
                    value={form.anchor_date}
                    onChange={(e) => setForm({ ...form, anchor_date: e.target.value })}
                  />
                </div>
              )}

              {form.recurrence_type === 'every_n_days' && (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="act-anchor-n">Anchor Occurrence Date (previous/first date)</Label>
                  <Input
                    id="act-anchor-n"
                    type="date"
                    required
                    value={form.anchor_date}
                    onChange={(e) => setForm({ ...form, anchor_date: e.target.value })}
                  />
                </div>
              )}

              {form.recurrence_type === 'weekly' && (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Weekdays</Label>
                  <div className="flex flex-wrap gap-2">
                    {WEEKDAY_OPTIONS.map((opt) => {
                      const active = form.recurrence_weekdays.includes(opt.val);
                      return (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => toggleWeekday(opt.val)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                            active
                              ? 'border-[#39FF88] bg-[#133622] text-[#39FF88]'
                              : 'border-[#232F27] bg-[#111713] text-[#929B94]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="act-target">Target Quantity</Label>
                <Input
                  id="act-target"
                  type="number"
                  min={1}
                  max={1000}
                  value={form.target_quantity}
                  onChange={(e) =>
                    setForm({ ...form, target_quantity: Number(e.target.value) || 1 })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="act-unit">Target Unit</Label>
                <Input
                  id="act-unit"
                  value={form.target_unit}
                  onChange={(e) => setForm({ ...form, target_unit: e.target.value })}
                  placeholder="session / problems / update"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="act-duration">Duration (min)</Label>
                <Input
                  id="act-duration"
                  type="number"
                  min={5}
                  max={480}
                  value={form.duration_minutes}
                  onChange={(e) =>
                    setForm({ ...form, duration_minutes: Number(e.target.value) || 45 })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="act-offset">Reminder Offset (min before)</Label>
                <Input
                  id="act-offset"
                  type="number"
                  min={0}
                  max={180}
                  value={form.reminder_offset_minutes}
                  onChange={(e) =>
                    setForm({ ...form, reminder_offset_minutes: Number(e.target.value) })
                  }
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="act-desc">Description</Label>
                <Textarea
                  id="act-desc"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Optional intent, checklist, or rules"
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#232F27] bg-[#111713] px-3 py-2.5 sm:col-span-2">
                <div>
                  <p className="text-sm font-medium text-[#F5F7F5]">Start-time notification</p>
                  <p className="text-xs text-[#929B94]">
                    Send an alert at the exact scheduled start in addition to the pre-reminder.
                  </p>
                </div>
                <Switch
                  checked={form.send_start_notification}
                  onCheckedChange={(v) => setForm({ ...form, send_start_notification: v })}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {editing ? 'Save Changes' : 'Create Activity'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogTitle>Delete {deleteTarget?.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            This permanently deletes this activity, its scheduled occurrences, and pending
            reminders. Consider pausing it instead if you want to preserve streak history.
          </AlertDialogDescription>
          <div className="mt-5 flex justify-end gap-2">
            <AlertDialogCancel asChild>
              <Button variant="outline">Cancel</Button>
            </AlertDialogCancel>
            <AlertDialogAction asChild>
              <Button variant="destructive" onClick={confirmDelete}>
                Delete Activity
              </Button>
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

