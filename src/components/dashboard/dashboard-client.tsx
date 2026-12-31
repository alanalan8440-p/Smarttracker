'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  Flame,
  Bell,
  BellOff,
  AlarmClock,
  SkipForward,
  AlertCircle,
  Trophy,
  ArrowUpRight,
  RotateCcw,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  CATEGORY_LABELS,
  STATUS_META,
  formatRecurrenceLabel,
  getDailyMessage,
  cn,
} from '@/lib/utils';
import { formatInTimeZone } from 'date-fns-tz';
import type { Activity, ActivityOccurrence, NotificationJob } from '@/types/database';
import { computeEffectiveStatus } from '@/lib/domain/activity-status';

export interface DashboardOccurrenceItem extends ActivityOccurrence {
  activity: Activity;
  nextReminder?: Pick<NotificationJob, 'id' | 'job_type' | 'scheduled_for_utc' | 'status'> | null;
}

export interface WeeklyDayPoint {
  date: string;
  label: string;
  completed: number;
  total: number;
  pct: number;
}

interface DashboardClientProps {
  userName: string;
  timezone: string;
  todayLocalDate: string;
  initialOccurrences: DashboardOccurrenceItem[];
  weeklyData: WeeklyDayPoint[];
  currentStreak: number;
  longestStreak: number;
  hasActivePushSub: boolean;
  snoozeMinutes: number;
}

function CircularProgress({ percent }: { percent: number }) {
  const clamped = Math.min(100, Math.max(0, Math.round(percent)));
  const size = 152;
  const stroke = 12;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative flex h-[152px] w-[152px] items-center justify-center">
      <svg width={size} height={size} className="-rotate-90" aria-label={`Daily completion ${clamped}%`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#1C2620"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#39FF88"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-3xl font-bold tabular-nums text-[#F5F7F5]">{clamped}%</span>
        <span className="text-[11px] font-medium uppercase tracking-wider text-[#929B94]">
          Executed
        </span>
      </div>
    </div>
  );
}

export function DashboardClient({
  userName,
  timezone,
  todayLocalDate,
  initialOccurrences,
  weeklyData,
  currentStreak,
  longestStreak,
  hasActivePushSub,
  snoozeMinutes,
}: DashboardClientProps) {
  const [occurrences, setOccurrences] = React.useState(initialOccurrences);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [now, setNow] = React.useState(() => new Date());

  // Live display clock only (never used for notification scheduling!)
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const enriched = React.useMemo(() => {
    return occurrences.map((occ) => ({
      ...occ,
      effectiveStatus: computeEffectiveStatus({
        storedStatus: occ.status,
        scheduledStartUtc: occ.scheduled_start_utc,
        scheduledEndUtc: occ.scheduled_end_utc,
        completedQuantity: occ.completed_quantity,
        targetQuantity: occ.target_quantity,
        isActive: occ.activity.is_active,
        now,
      }),
    }));
  }, [occurrences, now]);

  const counts = React.useMemo(() => {
    const total = enriched.filter((o) => o.effectiveStatus !== 'paused' && o.effectiveStatus !== 'skipped').length;
    const completed = enriched.filter((o) => o.effectiveStatus === 'completed').length;
    const missed = enriched.filter((o) => o.effectiveStatus === 'missed').length;
    const pending = enriched.filter(
      (o) =>
        o.effectiveStatus === 'upcoming' ||
        o.effectiveStatus === 'due_soon' ||
        o.effectiveStatus === 'in_progress'
    ).length;
    const pct = total === 0 ? 0 : Math.round((completed / total) * 100);
    return { total, completed, missed, pending, pct };
  }, [enriched]);

  const displayDate = formatInTimeZone(now, timezone, 'EEEE, d MMMM yyyy');
  const displayTime = formatInTimeZone(now, timezone, 'hh:mm:ss a');
  const dailyMessage = getDailyMessage(todayLocalDate);

  const handleStatusChange = async (
    occ: DashboardOccurrenceItem,
    status: 'completed' | 'skipped' | 'upcoming'
  ) => {
    setBusyId(occ.id);
    try {
      const res = await fetch(`/api/occurrences/${occ.id}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          quantity: status === 'completed' ? occ.target_quantity : 0,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Could not update activity');
        return;
      }
      setOccurrences((prev) =>
        prev.map((item) =>
          item.id === occ.id
            ? {
                ...item,
                status,
                completed_quantity: status === 'completed' ? occ.target_quantity : 0,
                nextReminder: status === 'upcoming' ? item.nextReminder : null,
              }
            : item
        )
      );
      if (status === 'completed') toast.success(`${occ.activity.name} completed`);
      else if (status === 'skipped') toast.info(`${occ.activity.name} skipped for today`);
      else toast.info(`${occ.activity.name} reopened`);
    } catch {
      toast.error('Network error updating activity');
    } finally {
      setBusyId(null);
    }
  };

  const handleSnooze = async (occ: DashboardOccurrenceItem) => {
    setBusyId(occ.id);
    try {
      const res = await fetch('/api/notifications/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'snooze',
          occurrenceId: occ.id,
          activityId: occ.activity_id,
          minutes: snoozeMinutes,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Could not snooze reminder');
        return;
      }
      setOccurrences((prev) =>
        prev.map((item) =>
          item.id === occ.id
            ? {
                ...item,
                snoozed_until_utc: json.snoozedUntil,
                nextReminder: {
                  id: json.job.id,
                  job_type: 'snooze',
                  scheduled_for_utc: json.snoozedUntil,
                  status: 'pending',
                },
              }
            : item
        )
      );
      toast.success(`Snoozed ${occ.activity.name} for ${snoozeMinutes} min`);
    } catch {
      toast.error('Network error scheduling snooze');
    } finally {
      setBusyId(null);
    }
  };

  const weeklyAvg =
    weeklyData.length === 0
      ? 0
      : Math.round(weeklyData.reduce((acc, d) => acc + d.pct, 0) / weeklyData.length);

  return (
    <div className="space-y-6">
      {/* Welcome & Live Clock */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-[#39FF88]">
            {displayDate}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Welcome back{userName ? `, ${userName.split(' ')[0]}` : ''}
          </h1>
          <p className="mt-1 text-sm text-[#929B94]">{dailyMessage}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl border border-[#232F27] bg-[#161E19] px-4 py-2 text-right">
            <p className="text-lg font-bold tabular-nums text-[#F5F7F5]">{displayTime}</p>
            <p className="text-[11px] text-[#929B94]">{timezone}</p>
          </div>
          {!hasActivePushSub && (
            <Button variant="warning" size="sm" asChild>
              <Link href="/settings/notifications">
                <BellOff className="h-3.5 w-3.5" />
                Enable Push Alerts
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#929B94]">Completed Today</span>
            <CheckCircle2 className="h-4 w-4 text-[#39FF88]" />
          </div>
          <p className="mt-2 text-3xl font-bold tabular-nums text-[#F5F7F5]">
            {counts.completed}
            <span className="text-base font-medium text-[#929B94]"> / {counts.total}</span>
          </p>
          <p className="mt-1 text-xs text-[#A3FFBF]">{counts.pct}% daily completion</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#929B94]">Pending</span>
            <Clock className="h-4 w-4 text-[#F5B942]" />
          </div>
          <p className="mt-2 text-3xl font-bold tabular-nums text-[#F5F7F5]">{counts.pending}</p>
          <p className="mt-1 text-xs text-[#929B94]">
            {counts.missed > 0 ? `${counts.missed} missed today` : 'No missed tasks'}
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#929B94]">Current Streak</span>
            <Flame className="h-4 w-4 text-[#39FF88]" />
          </div>
          <p className="mt-2 text-3xl font-bold tabular-nums text-[#39FF88]">
            {currentStreak}
            <span className="ml-1 text-sm font-medium text-[#929B94]">days</span>
          </p>
          <p className="mt-1 text-xs text-[#929B94]">Protected against outages</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#929B94]">Longest Streak</span>
            <Trophy className="h-4 w-4 text-[#A3FFBF]" />
          </div>
          <p className="mt-2 text-3xl font-bold tabular-nums text-[#F5F7F5]">
            {longestStreak}
            <span className="ml-1 text-sm font-medium text-[#929B94]">days</span>
          </p>
          <p className="mt-1 text-xs text-[#929B94]">{weeklyAvg}% 7-day consistency</p>
        </Card>
      </div>

      {/* Visualizations Row */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="flex flex-col items-center justify-center p-6 bm-ring-focus">
          <CircularProgress percent={counts.pct} />
          <div className="mt-4 flex w-full justify-around border-t border-[#232F27] pt-4 text-center">
            <div>
              <p className="text-sm font-bold tabular-nums text-[#39FF88]">{counts.completed}</p>
              <p className="text-[11px] text-[#929B94]">Done</p>
            </div>
            <div>
              <p className="text-sm font-bold tabular-nums text-[#F5B942]">{counts.pending}</p>
              <p className="text-[11px] text-[#929B94]">Pending</p>
            </div>
            <div>
              <p className="text-sm font-bold tabular-nums text-[#FF5B65]">{counts.missed}</p>
              <p className="text-[11px] text-[#929B94]">Missed</p>
            </div>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle>Weekly Consistency</CardTitle>
              <CardDescription>Daily completion percentage over the last 7 days</CardDescription>
            </div>
            <Badge variant="default">{weeklyAvg}% avg</Badge>
          </CardHeader>
          <CardContent>
            <div className="h-[200px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <XAxis
                    dataKey="label"
                    stroke="#656E67"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="#656E67"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(57, 255, 136, 0.06)' }}
                    contentStyle={{
                      backgroundColor: '#111713',
                      border: '1px solid #2E3F34',
                      borderRadius: '10px',
                      color: '#F5F7F5',
                      fontSize: '12px',
                    }}
                    formatter={(val, _name, props) => {
                      const row = props.payload as WeeklyDayPoint;
                      return [`${val}% (${row.completed}/${row.total})`, 'Completion'];
                    }}
                  />
                  <Bar dataKey="pct" radius={[6, 6, 0, 0]} maxBarSize={42}>
                    {weeklyData.map((entry) => (
                      <Cell
                        key={entry.date}
                        fill={
                          entry.pct >= 80
                            ? '#39FF88'
                            : entry.pct >= 40
                              ? '#A3FFBF'
                              : entry.total === 0
                                ? '#232F27'
                                : '#F5B942'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Today's Activities */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[#F5F7F5]">Today&apos;s Execution Queue</h2>
            <p className="text-xs text-[#929B94]">
              Live records from PostgreSQL · reminders dispatched server-side
            </p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/activities">
              Manage Activities <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>

        {enriched.length === 0 ? (
          <Card className="flex flex-col items-center justify-center p-10 text-center">
            <AlertCircle className="mb-3 h-8 w-8 text-[#929B94]" />
            <p className="text-sm font-medium text-[#F5F7F5]">No activities scheduled today</p>
            <p className="mt-1 text-xs text-[#929B94]">
              Add a routine or resume a paused activity in My Activities.
            </p>
            <Button size="sm" className="mt-4" asChild>
              <Link href="/activities">Go to My Activities</Link>
            </Button>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {enriched.map((occ) => {
              const meta = STATUS_META[occ.effectiveStatus];
              const startTime = formatInTimeZone(
                new Date(occ.scheduled_start_utc),
                timezone,
                'h:mm a'
              );
              const reminderLabel = occ.nextReminder
                ? `${occ.nextReminder.job_type === 'snooze' ? 'Snoozed' : 'Alert'} at ${formatInTimeZone(
                    new Date(occ.nextReminder.scheduled_for_utc),
                    timezone,
                    'h:mm a'
                  )}`
                : occ.effectiveStatus === 'completed'
                  ? 'Alerts cleared'
                  : `-${occ.activity.reminder_offset_minutes}m offset`;

              const isBusy = busyId === occ.id;
              const isCompleted = occ.effectiveStatus === 'completed';

              return (
                <Card
                  key={occ.id}
                  className={cn(
                    'flex flex-col justify-between p-5 transition-colors hover:border-[#2E3F34]',
                    isCompleted && 'border-[#39FF88]/25 bg-[#121A15]'
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/activities/${occ.activity_id}`}
                          className="text-base font-semibold text-[#F5F7F5] hover:text-[#39FF88]"
                        >
                          {occ.activity.name}
                        </Link>
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium',
                            meta.colorClass,
                            meta.bgClass,
                            meta.borderClass
                          )}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#929B94]">
                        {CATEGORY_LABELS[occ.activity.category]} ·{' '}
                        {formatRecurrenceLabel(
                          occ.activity.recurrence_type,
                          occ.activity.recurrence_interval,
                          occ.activity.recurrence_weekdays
                        )}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold tabular-nums text-[#F5F7F5]">
                        {startTime}
                      </p>
                      <p className="text-[11px] text-[#929B94]">
                        {occ.completed_quantity}/{occ.target_quantity} {occ.activity.target_unit}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#232F27] pt-3">
                    <div className="flex items-center gap-1.5 text-xs text-[#929B94]">
                      <Bell className="h-3.5 w-3.5 text-[#39FF88]" />
                      <span>{reminderLabel}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      {!isCompleted && occ.effectiveStatus !== 'skipped' && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => handleSnooze(occ)}
                          >
                            <AlarmClock className="h-3.5 w-3.5" />
                            Snooze
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(occ, 'skipped')}
                            aria-label={`Skip ${occ.activity.name}`}
                          >
                            <SkipForward className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            disabled={isBusy}
                            onClick={() => handleStatusChange(occ, 'completed')}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Complete
                          </Button>
                        </>
                      )}
                      {(isCompleted || occ.effectiveStatus === 'skipped') && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => handleStatusChange(occ, 'upcoming')}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Undo
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

