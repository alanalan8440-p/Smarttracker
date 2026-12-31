'use client';

import * as React from 'react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { Loader2, Flame, Trophy, Code2, BookOpen, Dumbbell, Languages } from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, ProgressBar, Textarea } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/primitives';
import type { WeeklyReview } from '@/types/database';

interface DailyTrendPoint {
  date: string;
  label: string;
  completed: number;
  missed: number;
  pct: number;
}

interface CategoryPoint {
  category: string;
  completed: number;
  total: number;
  pct: number;
}

interface AnalyticsProps {
  todayLocalDate: string;
  weekStartDate: string;
  trend30: DailyTrendPoint[];
  categoryBreakdown: CategoryPoint[];
  summary: {
    dailyPct: number;
    dailyCompleted: number;
    dailyMissed: number;
    weeklyConsistency: number;
    monthlyConsistency: number;
    currentStreak: number;
    longestStreak: number;
    exerciseSessionsWeek: number;
    exerciseMinutesWeek: number;
    codingTotalWeek: number;
    codingTotalMonth: number;
    pagesReadWeek: number;
    germanMinutesWeek: number;
    learningCompleted: number;
    learningTotal: number;
    certAvgProgress: number;
    certPassed: number;
    certTotal: number;
  };
  initialReview: WeeklyReview | null;
}

export function AnalyticsClient({
  weekStartDate,
  trend30,
  categoryBreakdown,
  summary,
  initialReview,
}: AnalyticsProps) {
  const supabase = React.useMemo(() => createClient(), []);
  const [range, setRange] = React.useState<'7d' | '30d'>('30d');
  const [savingReview, setSavingReview] = React.useState(false);
  const [reviewForm, setReviewForm] = React.useState({
    wins: initialReview?.wins ?? '',
    challenges: initialReview?.challenges ?? '',
    focus_next_week: initialReview?.focus_next_week ?? '',
    discipline_rating: initialReview?.discipline_rating ?? 8,
  });

  const chartData = range === '7d' ? trend30.slice(-7) : trend30;

  const saveWeeklyReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingReview(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error('Sign in required');

      const { error } = await supabase.from('weekly_reviews').upsert(
        {
          user_id: user.id,
          week_start_date: weekStartDate,
          wins: reviewForm.wins.trim(),
          challenges: reviewForm.challenges.trim(),
          focus_next_week: reviewForm.focus_next_week.trim(),
          consistency_score: summary.weeklyConsistency,
          discipline_rating: Number(reviewForm.discipline_rating) || null,
        },
        { onConflict: 'user_id,week_start_date' }
      );
      if (error) throw error;
      toast.success('Weekly review saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save review');
    } finally {
      setSavingReview(false);
    }
  };

  const learningPct =
    summary.learningTotal === 0
      ? 0
      : Math.round((summary.learningCompleted / summary.learningTotal) * 100);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Progress & Analytics</h1>
          <p className="mt-1 text-sm text-[#929B94]">
            Computed live from your activity occurrences, tracker logs, learning hub, and
            certifications.
          </p>
        </div>

        <Tabs value={range} onValueChange={(v) => setRange(v as '7d' | '30d')}>
          <TabsList>
            <TabsTrigger value="7d">7 Days</TabsTrigger>
            <TabsTrigger value="30d">30 Days</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Top KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs text-[#929B94]">Daily Completion</p>
          <p className="mt-1.5 text-3xl font-bold tabular-nums text-[#39FF88]">
            {summary.dailyPct}%
          </p>
          <p className="mt-1 text-xs text-[#929B94]">
            {summary.dailyCompleted} done · {summary.dailyMissed} missed
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#929B94]">Weekly / Monthly Consistency</p>
          <p className="mt-1.5 text-3xl font-bold tabular-nums">
            {summary.weeklyConsistency}%{' '}
            <span className="text-base font-medium text-[#929B94]">
              / {summary.monthlyConsistency}%
            </span>
          </p>
          <p className="mt-1 text-xs text-[#A3FFBF]">Excludes paused & rest periods</p>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between text-xs text-[#929B94]">
            <span>Current Streak</span>
            <Flame className="h-4 w-4 text-[#39FF88]" />
          </div>
          <p className="mt-1.5 text-3xl font-bold tabular-nums text-[#39FF88]">
            {summary.currentStreak}d
          </p>
          <p className="mt-1 flex items-center gap-1 text-xs text-[#929B94]">
            <Trophy className="h-3.5 w-3.5 text-[#A3FFBF]" /> Best: {summary.longestStreak} days
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-[#929B94]">Learning & Certifications</p>
          <p className="mt-1.5 text-3xl font-bold tabular-nums">{learningPct}%</p>
          <p className="mt-1 text-xs text-[#929B94]">
            {summary.certPassed}/{summary.certTotal} certs passed ({summary.certAvgProgress}% avg prep)
          </p>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Completion Trend ({range === '7d' ? 'Last 7 Days' : 'Last 30 Days'})</CardTitle>
            <CardDescription>Daily execution percentage across scheduled occurrences</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 8, left: -24, bottom: 0 }}>
                  <defs>
                    <linearGradient id="neonFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#39FF88" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#39FF88" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#232F27" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" stroke="#656E67" fontSize={11} tickLine={false} />
                  <YAxis
                    stroke="#656E67"
                    fontSize={11}
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111713',
                      border: '1px solid #2E3F34',
                      borderRadius: '10px',
                      color: '#F5F7F5',
                      fontSize: '12px',
                    }}
                    formatter={(v) => [`${v}%`, 'Completion']}
                  />
                  <Area
                    type="monotone"
                    dataKey="pct"
                    stroke="#39FF88"
                    strokeWidth={2}
                    fill="url(#neonFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Habit Consistency (30d)</CardTitle>
            <CardDescription>Completion rate by category</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryBreakdown}
                  layout="vertical"
                  margin={{ top: 0, right: 12, left: 10, bottom: 0 }}
                >
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    stroke="#656E67"
                    fontSize={10}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    stroke="#929B94"
                    fontSize={11}
                    width={92}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111713',
                      border: '1px solid #2E3F34',
                      borderRadius: '10px',
                      color: '#F5F7F5',
                      fontSize: '12px',
                    }}
                    formatter={(v, _n, p) => {
                      const row = p.payload as CategoryPoint;
                      return [`${v}% (${row.completed}/${row.total})`, 'Consistency'];
                    }}
                  />
                  <Bar dataKey="pct" fill="#39FF88" radius={[0, 6, 6, 0]} maxBarSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Specialized Tracker Totals */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center gap-2 text-xs text-[#929B94]">
            <Dumbbell className="h-4 w-4 text-[#39FF88]" /> Exercise (7d)
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums">
            {summary.exerciseSessionsWeek} sessions
          </p>
          <p className="mt-1 text-xs text-[#929B94]">{summary.exerciseMinutesWeek} min total</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2 text-xs text-[#929B94]">
            <Code2 className="h-4 w-4 text-[#39FF88]" /> Coding Problems
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums">{summary.codingTotalWeek} / wk</p>
          <p className="mt-1 text-xs text-[#929B94]">{summary.codingTotalMonth} solved in 30d</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2 text-xs text-[#929B94]">
            <BookOpen className="h-4 w-4 text-[#39FF88]" /> Reading (7d)
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums">{summary.pagesReadWeek} pages</p>
          <ProgressBar value={Math.min(100, (summary.pagesReadWeek / 140) * 100)} className="mt-2" />
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2 text-xs text-[#929B94]">
            <Languages className="h-4 w-4 text-[#39FF88]" /> German Practice (7d)
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums">{summary.germanMinutesWeek} min</p>
          <p className="mt-1 text-xs text-[#929B94]">Listening + speaking time</p>
        </Card>
      </div>

      {/* Weekly Review */}
      <Card>
        <CardHeader>
          <CardTitle>Weekly Discipline Review (Week of {weekStartDate})</CardTitle>
          <CardDescription>Reflect honestly on execution, friction points, and next week&apos;s focus.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveWeeklyReview} className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="wr-wins">Wins & Consistent Habits</Label>
              <Textarea
                id="wr-wins"
                value={reviewForm.wins}
                onChange={(e) => setReviewForm({ ...reviewForm, wins: e.target.value })}
                placeholder="What went right this week?"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wr-chal">Challenges & Missed Triggers</Label>
              <Textarea
                id="wr-chal"
                value={reviewForm.challenges}
                onChange={(e) => setReviewForm({ ...reviewForm, challenges: e.target.value })}
                placeholder="Where did discipline break down?"
              />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="wr-focus">Focus for Next Week</Label>
              <Textarea
                id="wr-focus"
                value={reviewForm.focus_next_week}
                onChange={(e) => setReviewForm({ ...reviewForm, focus_next_week: e.target.value })}
                placeholder="One concrete adjustment to raise consistency..."
              />
            </div>
            <div className="space-y-1.5 max-w-[200px]">
              <Label htmlFor="wr-rating">Self Discipline Rating (1–10)</Label>
              <Input
                id="wr-rating"
                type="number"
                min={1}
                max={10}
                value={reviewForm.discipline_rating}
                onChange={(e) =>
                  setReviewForm({ ...reviewForm, discipline_rating: Number(e.target.value) || 5 })
                }
              />
            </div>
            <div className="flex items-end justify-end">
              <Button type="submit" disabled={savingReview}>
                {savingReview && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Weekly Review
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

