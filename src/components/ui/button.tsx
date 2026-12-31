import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF88] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080B0A] cursor-pointer',
  {
    variants: {
      variant: {
        default: 'bg-[#39FF88] text-[#080B0A] font-semibold hover:bg-[#5BFF9D]',
        secondary: 'bg-[#1C2620] text-[#F5F7F5] border border-[#2E3F34] hover:bg-[#243229]',
        outline:
          'border border-[#2E3F34] bg-transparent text-[#F5F7F5] hover:bg-[#161E19] hover:border-[#39FF88]/50',
        ghost: 'text-[#929B94] hover:bg-[#161E19] hover:text-[#F5F7F5]',
        destructive:
          'bg-[#FF5B65]/15 text-[#FF5B65] border border-[#FF5B65]/40 hover:bg-[#FF5B65]/25',
        warning:
          'bg-[#F5B942]/15 text-[#F5B942] border border-[#F5B942]/40 hover:bg-[#F5B942]/25',
      },
      size: {
        default: 'h-9 px-4 py-2',
        sm: 'h-8 rounded-md px-3 text-xs',
        lg: 'h-11 rounded-xl px-6 text-base',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

