'use client';

import * as React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Bell,
  Clock,
  CheckCircle2,
  GripVertical,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatInTimeZone } from 'date-fns-tz';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input, Label } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/primitives';
import {
  addDaysToLocalDate,
  getWeekStartMonday,
  getWeekdayOfLocalDate,
  parseLocalDate,
} from '@/lib/domain/recurrence';
import { STATUS_META, cn } from '@/lib/utils';
import type { Activity, ActivityOccurrence, NotificationJob } from '@/types/database';

export interface CalendarOccurrence extends Omit<ActivityOccurrence, 'activity'> {
  activity: Pick<Activity, 'id' | 'name' | 'category' | 'scheduled_time' | 'target_unit'>;
}

export function CalendarClient({
  timezone,
  todayLocalDate,
  initialOccurrences,
  upcomingJobs,
}: {
  timezone: string;
  todayLocalDate: string;
  initialOccurrences: CalendarOccurrence[];
  upcomingJobs: Pick<NotificationJob, 'id' | 'occurrence_id' | 'scheduled_for_utc' | 'job_type'>[];
}) {
  const [view, setView] = React.useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [focusDate, setFocusDate] = React.useState(todayLocalDate);
  const [occurrences, setOccurrences] = React.useState(initialOccurrences);
  const [draggedId, setDraggedId] = React.useState<string | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = React.useState<CalendarOccurrence | null>(null);
  const [newDate, setNewDate] = React.useState(todayLocalDate);
  const [newTime, setNewTime] = React.useState('09:00');
  const [busy, setBusy] = React.useState(false);

  const byDate = React.useMemo(() => {
    const map = new Map<string, CalendarOccurrence[]>();
    for (const occ of occurrences) {
      const list = map.get(occ.local_date) ?? [];
      list.push(occ);
      map.set(occ.local_date, list);
    }
    for (const [, list] of map) {
      list.sort(
        (a, b) =>
          new Date(a.scheduled_start_utc).getTime() - new Date(b.scheduled_start_utc).getTime()
      );
    }
    return map;
  }, [occurrences]);

  const reminderByOcc = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const j of upcomingJobs) {
      if (j.occurrence_id && !map.has(j.occurrence_id)) {
        map.set(
          j.occurrence_id,
          formatInTimeZone(new Date(j.scheduled_for_utc), timezone, 'h:mm a')
        );
      }
    }
    return map;
  }, [upcomingJobs, timezone]);

  const moveOccurrence = async (occId: string, targetDate: string, scheduledTime?: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/occurrences/${occId}/reschedule`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          local_date: targetDate,
          ...(scheduledTime ? { scheduled_time: scheduledTime } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to reschedule');
        return;
      }
      setOccurrences((prev) =>
        prev.map((o) =>
          o.id === occId
            ? {
                ...o,
                local_date: json.occurrence.local_date,
                scheduled_start_utc: json.occurrence.scheduled_start_utc,
                scheduled_end_utc: json.occurrence.scheduled_end_utc,
                status: json.occurrence.status,
              }
            : o
        )
      );
      toast.success(`Rescheduled to ${targetDate} — push alerts updated`);
    } catch {
      toast.error('Network error rescheduling occurrence');
    } finally {
      setBusy(false);
      setDraggedId(null);
    }
  };

  const handleDropOnDate = (date: string) => {
    if (!draggedId) return;
    const occ = occurrences.find((o) => o.id === draggedId);
    if (!occ || occ.local_date === date || occ.status === 'completed') {
      setDraggedId(null);
      return;
    }
    void moveOccurrence(draggedId, date);
  };

  const shiftFocus = (dir: -1 | 1) => {
    if (view === 'daily') setFocusDate((d) => addDaysToLocalDate(d, dir));
    else if (view === 'weekly') setFocusDate((d) => addDaysToLocalDate(d, dir * 7));
    else {
      const { year, month } = parseLocalDate(focusDate);
      const nextDate = new Date(Date.UTC(year, month - 1 + dir, 1));
      const y = nextDate.getUTCFullYear();
      const m = String(nextDate.getUTCMonth() + 1).padStart(2, '0');
      setFocusDate(`${y}-${m}-01`);
    }
  };

  const weekStart = getWeekStartMonday(focusDate);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDaysToLocalDate(weekStart, i));

  // Build monthly grid starting on Monday
  const monthDays = React.useMemo(() => {
    const { year, month } = parseLocalDate(focusDate);
    const firstOfMonth = `${year}-${String(month).padStart(2, '0')}-01`;
    const gridStart = getWeekStartMonday(firstOfMonth);
    return Array.from({ length: 35 }, (_, i) => {
      const d = addDaysToLocalDate(gridStart, i);
      const { month: m } = parseLocalDate(d);
      return { date: d, inMonth: m === month };
    });
  }, [focusDate]);

  const monthTitle = formatInTimeZone(new Date(`${focusDate}T12:00:00Z`), 'UTC', 'MMMM yyyy');
  const dayTitle = formatInTimeZone(new Date(`${focusDate}T12:00:00Z`), 'UTC', 'EEEE, d MMMM yyyy');

  const openRescheduleDialog = (occ: CalendarOccurrence) => {
    setRescheduleTarget(occ);
    setNewDate(occ.local_date);
    setNewTime(formatInTimeZone(new Date(occ.scheduled_start_utc), timezone, 'HH:mm'));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Calendar & Scheduling</h1>
          <p className="mt-1 text-sm text-[#929B94]">
            Drag occurrences between days to reschedule or click any item to change date & time (
            {timezone}).
          </p>
        </div>

        <Tabs value={view} onValueChange={(v) => setView(v as 'daily' | 'weekly' | 'monthly')}>
          <TabsList>
            <TabsTrigger value="daily">Daily</TabsTrigger>
            <TabsTrigger value="weekly">Weekly</TabsTrigger>
            <TabsTrigger value="monthly">Monthly</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Navigation bar */}
      <div className="flex items-center justify-between rounded-xl border border-[#232F27] bg-[#161E19] px-4 py-3">
        <Button size="icon" variant="ghost" onClick={() => shiftFocus(-1)} aria-label="Previous">
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold text-[#F5F7F5]">
            {view === 'daily'
              ? dayTitle
              : view === 'weekly'
                ? `${weekDays[0]} — ${weekDays[6]}`
                : monthTitle}
          </span>
          <Button size="sm" variant="outline" onClick={() => setFocusDate(todayLocalDate)}>
            Today
          </Button>
        </div>
        <Button size="icon" variant="ghost" onClick={() => shiftFocus(1)} aria-label="Next">
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      {/* DAILY VIEW */}
      {view === 'daily' && (
        <div className="space-y-3">
          {(byDate.get(focusDate) ?? []).length === 0 ? (
            <Card className="p-10 text-center text-sm text-[#929B94]">
              No activities scheduled on {focusDate}.
            </Card>
          ) : (
            (byDate.get(focusDate) ?? []).map((occ) => {
              const meta = STATUS_META[occ.status];
              const remTime = reminderByOcc.get(occ.id);
              return (
                <Card
                  key={occ.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-semibold">{occ.activity.name}</span>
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
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#929B94]">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-[#39FF88]" />
                        {formatInTimeZone(new Date(occ.scheduled_start_utc), timezone, 'h:mm a')}
                      </span>
                      {remTime && (
                        <span className="flex items-center gap-1">
                          <Bell className="h-3.5 w-3.5 text-[#A3FFBF]" />
                          Alert at {remTime}
                        </span>
                      )}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={occ.status === 'completed'}
                    onClick={() => openRescheduleDialog(occ)}
                  >
                    Reschedule
                  </Button>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* WEEKLY VIEW (Drag and Drop) */}
      {view === 'weekly' && (
        <div className="grid gap-3 md:grid-cols-7">
          {weekDays.map((date) => {
            const isToday = date === todayLocalDate;
            const dayItems = byDate.get(date) ?? [];
            const dayLabel = formatInTimeZone(new Date(`${date}T12:00:00Z`), 'UTC', 'EEE d');
            return (
              <div
                key={date}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropOnDate(date)}
                className={cn(
                  'min-h-[240px] rounded-2xl border p-3 transition-colors',
                  isToday
                    ? 'border-[#39FF88]/50 bg-[#133622]/25'
                    : 'border-[#232F27] bg-[#161E19]',
                  draggedId && 'hover:border-[#39FF88]'
                )}
              >
                <div className="mb-3 flex items-center justify-between">
                  <span
                    className={cn(
                      'text-xs font-semibold',
                      isToday ? 'text-[#39FF88]' : 'text-[#F5F7F5]'
                    )}
                  >
                    {dayLabel}
                  </span>
                  <span className="text-[10px] text-[#929B94]">{dayItems.length}</span>
                </div>
                <div className="space-y-2">
                  {dayItems.map((occ) => (
                    <div
                      key={occ.id}
                      draggable={occ.status !== 'completed'}
                      onDragStart={() => setDraggedId(occ.id)}
                      onDragEnd={() => setDraggedId(null)}
                      onClick={() => openRescheduleDialog(occ)}
                      className={cn(
                        'rounded-xl border p-2.5 text-xs cursor-pointer transition-colors',
                        occ.status === 'completed'
                          ? 'border-[#39FF88]/30 bg-[#133622]/50 text-[#A3FFBF]'
                          : occ.status === 'missed'
                            ? 'border-[#FF5B65]/40 bg-[#341618] text-[#FF5B65]'
                            : 'border-[#2E3F34] bg-[#111713] text-[#F5F7F5] hover:border-[#39FF88]/50'
                      )}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <span className="font-medium leading-tight">{occ.activity.name}</span>
                        {occ.status === 'completed' ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#39FF88]" />
                        ) : (
                          <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#656E67]" />
                        )}
                      </div>
                      <p className="mt-1 text-[10px] text-[#929B94]">
                        {formatInTimeZone(new Date(occ.scheduled_start_utc), timezone, 'h:mm a')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MONTHLY VIEW */}
      {view === 'monthly' && (
        <div className="space-y-2">
          <div className="hidden grid-cols-7 gap-2 px-1 text-center text-[11px] font-medium text-[#929B94] sm:grid">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-7">
            {monthDays.map(({ date, inMonth }) => {
              const items = byDate.get(date) ?? [];
              const completed = items.filter((i) => i.status === 'completed').length;
              const isToday = date === todayLocalDate;
              const dayNum = Number(date.slice(8, 10));
              const wd = getWeekdayOfLocalDate(date);
              return (
                <div
                  key={date}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropOnDate(date)}
                  onClick={() => {
                    setFocusDate(date);
                    setView('daily');
                  }}
                  className={cn(
                    'min-h-[92px] rounded-xl border p-2 text-left transition-colors cursor-pointer',
                    isToday
                      ? 'border-[#39FF88] bg-[#133622]/30'
                      : inMonth
                        ? 'border-[#232F27] bg-[#161E19] hover:border-[#2E3F34]'
                        : 'border-[#1A221D] bg-[#0F1411] opacity-55',
                    wd === 0 || wd === 6 ? 'ring-0' : ''
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={cn(
                        'text-xs font-semibold tabular-nums',
                        isToday ? 'text-[#39FF88]' : 'text-[#F5F7F5]'
                      )}
                    >
                      {dayNum}
                    </span>
                    {items.length > 0 && (
                      <Badge variant={completed === items.length ? 'default' : 'secondary'}>
                        {completed}/{items.length}
                      </Badge>
                    )}
                  </div>
                  <div className="mt-1.5 space-y-1">
                    {items.slice(0, 2).map((occ) => (
                      <div
                        key={occ.id}
                        className={cn(
                          'truncate rounded px-1.5 py-0.5 text-[10px]',
                          occ.status === 'completed'
                            ? 'bg-[#133622] text-[#39FF88]'
                            : occ.status === 'missed'
                              ? 'bg-[#341618] text-[#FF5B65]'
                              : 'bg-[#1C2620] text-[#929B94]'
                        )}
                      >
                        {occ.activity.name}
                      </div>
                    ))}
                    {items.length > 2 && (
                      <p className="text-[10px] text-[#929B94]">+{items.length - 2} more</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Reschedule Dialog */}
      <Dialog
        open={Boolean(rescheduleTarget)}
        onOpenChange={(o) => !o && setRescheduleTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reschedule {rescheduleTarget?.activity.name}</DialogTitle>
            <DialogDescription>
              Updates this occurrence only and replaces its pending push reminders.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!rescheduleTarget) return;
              await moveOccurrence(rescheduleTarget.id, newDate, newTime);
              setRescheduleTarget(null);
            }}
            className="space-y-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="rs-date">Date</Label>
                <Input
                  id="rs-date"
                  type="date"
                  required
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rs-time">Time ({timezone})</Label>
                <Input
                  id="rs-time"
                  type="time"
                  required
                  value={newTime}
                  onChange={(e) => setNewTime(e.target.value)}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRescheduleTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                Save New Time
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

