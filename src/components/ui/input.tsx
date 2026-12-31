import * as React from 'react';
import { cn } from '@/lib/utils';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      className={cn(
        'flex h-10 w-full rounded-lg border border-[#232F27] bg-[#111713] px-3 py-2 text-sm text-[#F5F7F5] placeholder:text-[#656E67] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF88]/60 focus-visible:border-[#39FF88] disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      ref={ref}
      {...props}
    />
  )
);
Input.displayName = 'Input';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    className={cn(
      'flex min-h-[84px] w-full rounded-lg border border-[#232F27] bg-[#111713] px-3 py-2 text-sm text-[#F5F7F5] placeholder:text-[#656E67] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF88]/60 focus-visible:border-[#39FF88] disabled:cursor-not-allowed disabled:opacity-50',
      className
    )}
    ref={ref}
    {...props}
  />
));
Textarea.displayName = 'Textarea';

export const NativeSelect = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, ...props }, ref) => (
  <select
    className={cn(
      'flex h-10 w-full rounded-lg border border-[#232F27] bg-[#111713] px-3 py-2 text-sm text-[#F5F7F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF88]/60 focus-visible:border-[#39FF88] disabled:cursor-not-allowed disabled:opacity-50',
      className
    )}
    ref={ref}
    {...props}
  />
));
NativeSelect.displayName = 'NativeSelect';

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn('text-xs font-medium text-[#929B94] leading-none', className)}
      {...props}
    />
  );
}

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('animate-pulse rounded-xl bg-[#1C2620]', className)}
      {...props}
    />
  );
}

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  const clamped = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
  return (
    <div
      className={cn('h-2 w-full overflow-hidden rounded-full bg-[#1C2620]', className)}
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full rounded-full bg-[#39FF88] transition-all duration-300"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

