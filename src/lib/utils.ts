import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { ActivityCategory, OccurrenceStatus } from '@/types/database';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const CATEGORY_LABELS: Record<ActivityCategory, string> = {
  exercise: 'Exercise',
  linkedin: 'LinkedIn',
  leetcode: 'LeetCode',
  hackerrank: 'HackerRank',
  github: 'GitHub',
  technical_learning: 'Technical Learning',
  reading: 'Reading',
  german: 'German Learning',
  general: 'General',
};

export const STATUS_META: Record<
  OccurrenceStatus,
  { label: string; colorClass: string; bgClass: string; borderClass: string }
> = {
  upcoming: {
    label: 'Upcoming',
    colorClass: 'text-[#929B94]',
    bgClass: 'bg-[#1C2620]',
    borderClass: 'border-[#2E3F34]',
  },
  due_soon: {
    label: 'Due soon',
    colorClass: 'text-[#F5B942]',
    bgClass: 'bg-[#2F2510]',
    borderClass: 'border-[#59441A]',
  },
  in_progress: {
    label: 'In progress',
    colorClass: 'text-[#A3FFBF]',
    bgClass: 'bg-[#133622]',
    borderClass: 'border-[#265D3B]',
  },
  completed: {
    label: 'Completed',
    colorClass: 'text-[#39FF88]',
    bgClass: 'bg-[#133622]',
    borderClass: 'border-[#39FF88]/40',
  },
  missed: {
    label: 'Missed',
    colorClass: 'text-[#FF5B65]',
    bgClass: 'bg-[#341618]',
    borderClass: 'border-[#FF5B65]/40',
  },
  skipped: {
    label: 'Skipped',
    colorClass: 'text-[#929B94]',
    bgClass: 'bg-[#191D1A]',
    borderClass: 'border-[#2C332E]',
  },
  paused: {
    label: 'Paused',
    colorClass: 'text-[#929B94]',
    bgClass: 'bg-[#191D1A]',
    borderClass: 'border-[#2C332E]',
  },
};

export const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'Europe/Berlin',
  'Europe/London',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
] as const;

export const DAILY_MESSAGES = [
  'Small daily reps build unshakeable discipline.',
  'Execute the plan. Let consistency compound.',
  'No negotiation with the schedule.',
  'Show up today — especially when motivation is absent.',
  'Focus on the next rep, the next problem, the next hour.',
  'Discipline is built in quiet, repeatable sessions.',
  'Protect your streak through deliberate execution.',
] as const;

export function getDailyMessage(localDate: string): string {
  let hash = 0;
  for (let i = 0; i < localDate.length; i++) {
    hash = (hash * 31 + localDate.charCodeAt(i)) >>> 0;
  }
  return DAILY_MESSAGES[hash % DAILY_MESSAGES.length] ?? DAILY_MESSAGES[0];
}

export function formatTimeHHMM(timeStr: string): string {
  const parts = timeStr.split(':');
  const h = Number(parts[0] ?? 0);
  const m = Number(parts[1] ?? 0);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function isValidHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatRecurrenceLabel(type: string, interval: number, weekdays?: number[] | null): string {
  if (type === 'daily') return 'Daily';
  if (type === 'once') return 'One-time';
  if (type === 'every_n_days') return interval === 1 ? 'Daily' : `Every ${interval} days`;
  if (type === 'weekly') {
    const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    if (!weekdays || weekdays.length === 0) return 'Weekly';
    return weekdays.map((d) => names[d] ?? '').filter(Boolean).join(', ');
  }
  return 'Custom';
}

