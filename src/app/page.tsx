import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, Bell, CalendarDays, CheckCircle2, Flame, ShieldCheck, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { isSupabaseConfigured } from '@/lib/env';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export default async function HomePage() {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createServerSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        redirect('/dashboard');
      }
    } catch {
      // Render entry page if session check fails
    }
  }

  return (
    <div className="min-h-screen bg-[#080B0A] text-[#F5F7F5]">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#39FF88]/40 bg-[#133622] text-[#39FF88]">
            <Zap className="h-5 w-5" />
          </div>
          <span className="text-sm font-bold tracking-widest">BEAST MODE</span>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="ghost" asChild>
            <Link href="/login">Sign In</Link>
          </Button>
          <Button asChild>
            <Link href="/signup">Get Started</Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-16 md:py-24">
        <div className="max-w-3xl space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#39FF88]/30 bg-[#133622] px-3 py-1 text-xs font-medium text-[#39FF88]">
            <span>Personal Discipline & Development OS</span>
          </div>
          <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
            Discipline. Consistency. <span className="text-[#39FF88]">Execution.</span>
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-[#929B94] sm:text-lg">
            A production-ready PWA backed by PostgreSQL, Supabase RLS, recurring interval
            scheduling, server-side Web Push reminders, specialized trackers, technical learning
            roadmaps, and certification management.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button size="lg" asChild>
              <Link href="/signup">
                Start Operating <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/login">Sign in to Workspace</Link>
            </Button>
          </div>
        </div>

        <div className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Bell,
              title: 'Smart Push Reminders',
              desc: 'Database-backed scheduler with VAPID Web Push, snooze, idempotency keys, and retry logs.',
            },
            {
              icon: Flame,
              title: 'Protected Streaks',
              desc: 'Local-date streaks that respect rest days and never break on notification outages.',
            },
            {
              icon: CalendarDays,
              title: 'Interval Recurrence',
              desc: 'True every-N-days scheduling anchored to previous occurrences with DST-safe timezones.',
            },
            {
              icon: ShieldCheck,
              title: 'Secure by Design',
              desc: 'Row Level Security on every user table, server-only secrets, and strict Zod validation.',
            },
          ].map((feature) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.title}
                className="rounded-2xl border border-[#232F27] bg-[#161E19] p-5"
              >
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#133622] text-[#39FF88]">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="text-sm font-semibold text-[#F5F7F5]">{feature.title}</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#929B94]">{feature.desc}</p>
              </div>
            );
          })}
        </div>

        <div className="mt-14 flex flex-wrap items-center gap-6 border-t border-[#232F27] pt-8 text-xs text-[#929B94]">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#39FF88]" /> Installable PWA (Android & Windows)
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#39FF88]" /> LeetCode, HackerRank, Exercise, Reading & German trackers
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#39FF88]" /> CCNA, AZ-104 & SC-200 certification tracking
          </span>
        </div>
      </main>
    </div>
  );
}

