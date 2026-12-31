import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
  {
    variants: {
      variant: {
        default: 'border-[#39FF88]/40 bg-[#133622] text-[#39FF88]',
        secondary: 'border-[#2E3F34] bg-[#1C2620] text-[#929B94]',
        soft: 'border-[#265D3B] bg-[#133622] text-[#A3FFBF]',
        warning: 'border-[#59441A] bg-[#2F2510] text-[#F5B942]',
        error: 'border-[#FF5B65]/40 bg-[#341618] text-[#FF5B65]',
      },
    },
    defaultVariants: {
      variant: 'secondary',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

