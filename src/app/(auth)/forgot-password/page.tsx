'use client';

import * as React from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, MailCheck, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { forgotPasswordSchema } from '@/lib/validation/schemas';
import { createClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/env';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { SetupRequiredCard } from '@/components/layout/setup-required';
import type { z } from 'zod';

type ForgotValues = z.infer<typeof forgotPasswordSchema>;

export default function ForgotPasswordPage() {
  const [submitting, setSubmitting] = React.useState(false);
  const [sent, setSent] = React.useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotValues>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  if (!isSupabaseConfigured()) return <SetupRequiredCard />;

  const onSubmit = async (values: ForgotValues) => {
    setSubmitting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(values.email, {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      setSent(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#080B0A] p-4">
      <Card className="w-full max-w-md border-[#232F27] bg-[#161E19] p-7">
        {sent ? (
          <div className="text-center">
            <MailCheck className="mx-auto mb-3 h-10 w-10 text-[#39FF88]" />
            <h1 className="text-lg font-bold">Reset Link Sent</h1>
            <p className="mt-2 text-sm text-[#929B94]">
              Check your inbox for a password reset link.
            </p>
            <Button variant="outline" className="mt-5 w-full" asChild>
              <Link href="/login">Back to Sign In</Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="mb-6 flex flex-col items-center text-center">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-[#39FF88]/40 bg-[#133622] text-[#39FF88]">
                <Zap className="h-5 w-5" />
              </div>
              <h1 className="text-xl font-bold">Reset Password</h1>
              <p className="mt-1 text-xs text-[#929B94]">
                Enter your email to receive a password recovery link
              </p>
            </div>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" {...register('email')} />
                {errors.email && <p className="text-xs text-[#FF5B65]">{errors.email.message}</p>}
              </div>
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Send Reset Link
              </Button>
            </form>
            <p className="mt-5 text-center text-xs text-[#929B94]">
              <Link href="/login" className="text-[#39FF88] hover:underline">
                Back to Sign In
              </Link>
            </p>
          </>
        )}
      </Card>
    </div>
  );
}

