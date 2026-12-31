'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Zap, Loader2, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { signupSchema } from '@/lib/validation/schemas';
import { createClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/env';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { SetupRequiredCard } from '@/components/layout/setup-required';
import type { z } from 'zod';

type SignupValues = z.infer<typeof signupSchema>;

export default function SignupPage() {
  const router = useRouter();
  const [submitting, setSubmitting] = React.useState(false);
  const [confirmationSent, setConfirmationSent] = React.useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
  });

  if (!isSupabaseConfigured()) {
    return <SetupRequiredCard />;
  }

  const onSubmit = async (values: SignupValues) => {
    setSubmitting(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signUp({
        email: values.email,
        password: values.password,
        options: {
          data: { full_name: values.fullName },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
        },
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      if (data.session) {
        toast.success('Account created. Default routines initialized.');
        router.push('/dashboard');
        router.refresh();
      } else {
        setConfirmationSent(true);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Signup failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmationSent) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#080B0A] p-4">
        <Card className="w-full max-w-md border-[#39FF88]/30 bg-[#161E19] p-7 text-center">
          <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-[#39FF88]" />
          <h1 className="text-lg font-bold">Verify Your Email</h1>
          <p className="mt-2 text-sm text-[#929B94]">
            We sent a confirmation link to your email address. Open it to activate your account and
            load your default BEAST MODE schedule.
          </p>
          <Button variant="outline" className="mt-5 w-full" asChild>
            <Link href="/login">Back to Sign In</Link>
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#080B0A] p-4">
      <Card className="w-full max-w-md border-[#232F27] bg-[#161E19] p-7">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#39FF88]/40 bg-[#133622] text-[#39FF88]">
            <Zap className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold tracking-wide text-[#F5F7F5]">Create Account</h1>
          <p className="mt-1 text-xs text-[#929B94]">
            Initializes your 8 core routines, learning hub & certification tracker
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="fullName">Full Name</Label>
            <Input id="fullName" placeholder="Your name" {...register('fullName')} />
            {errors.fullName && <p className="text-xs text-[#FF5B65]">{errors.fullName.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" {...register('email')} />
            {errors.email && <p className="text-xs text-[#FF5B65]">{errors.email.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" autoComplete="new-password" placeholder="Minimum 8 characters" {...register('password')} />
            {errors.password && <p className="text-xs text-[#FF5B65]">{errors.password.message}</p>}
          </div>

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Create Account
          </Button>
        </form>

        <p className="mt-5 text-center text-xs text-[#929B94]">
          Already registered?{' '}
          <Link href="/login" className="font-medium text-[#39FF88] hover:underline">
            Sign In
          </Link>
        </p>
      </Card>
    </div>
  );
}

