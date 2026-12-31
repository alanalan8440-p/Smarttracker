'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, Download, Loader2, Save, Trash2, ArrowRight, Smartphone, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { usePwa } from '@/components/providers/app-providers';
import { settingsSchema } from '@/lib/validation/schemas';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, NativeSelect } from '@/components/ui/input';
import {
  Switch,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/primitives';
import { COMMON_TIMEZONES } from '@/lib/utils';
import type { Profile, UserSettings } from '@/types/database';

export function SettingsClient({
  profile,
  settings,
}: {
  profile: Profile;
  settings: UserSettings;
}) {
  const router = useRouter();
  const { canInstall, isInstalled, promptInstall } = usePwa();
  const supabase = React.useMemo(() => createClient(), []);
  const [saving, setSaving] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [form, setForm] = React.useState({
    full_name: profile.full_name,
    timezone: settings.timezone,
    default_reminder_offset_minutes: settings.default_reminder_offset_minutes,
    send_start_notification: settings.send_start_notification,
    notifications_enabled: settings.notifications_enabled,
    notification_sound: settings.notification_sound,
    in_app_reminders_enabled: settings.in_app_reminders_enabled,
    start_of_day_hour: settings.start_of_day_hour,
    snooze_duration_minutes: settings.snooze_duration_minutes,
    theme: settings.theme,
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = settingsSchema.safeParse(form);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || 'Invalid settings');
      return;
    }

    setSaving(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error('Sign in required');

      const [profRes, setRes] = await Promise.all([
        supabase
          .from('profiles')
          .update({ full_name: parsed.data.full_name, timezone: parsed.data.timezone })
          .eq('id', user.id),
        supabase
          .from('user_settings')
          .update({
            timezone: parsed.data.timezone,
            default_reminder_offset_minutes: parsed.data.default_reminder_offset_minutes,
            send_start_notification: parsed.data.send_start_notification,
            notifications_enabled: parsed.data.notifications_enabled,
            notification_sound: parsed.data.notification_sound,
            in_app_reminders_enabled: parsed.data.in_app_reminders_enabled,
            start_of_day_hour: parsed.data.start_of_day_hour,
            snooze_duration_minutes: parsed.data.snooze_duration_minutes,
            theme: parsed.data.theme,
          })
          .eq('user_id', user.id),
      ]);

      if (profRes.error) throw profRes.error;
      if (setRes.error) throw setRes.error;
      toast.success('Settings saved');
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      const res = await fetch('/api/account/delete', { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Failed to delete account');
        return;
      }
      toast.success('Your account data has been deleted');
      router.push('/');
      router.refresh();
    } catch {
      toast.error('Network error deleting account');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
          <p className="mt-1 text-sm text-[#929B94]">
            Manage profile, timezone, notification preferences, export, and account security.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/settings/notifications">
            <Bell className="h-4 w-4 text-[#39FF88]" />
            Notification Diagnostics
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Profile & Timezone</CardTitle>
            <CardDescription>
              All recurring activity schedules use your configured IANA timezone.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="st-name">Full Name</Label>
              <Input
                id="st-name"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="st-email">Email</Label>
              <Input id="st-email" value={profile.email} disabled />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="st-tz">Timezone (default: Asia/Kolkata)</Label>
              <NativeSelect
                id="st-tz"
                value={form.timezone}
                onChange={(e) => setForm({ ...form, timezone: e.target.value })}
              >
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="st-start">Start-of-Day Hour (0–12)</Label>
              <Input
                id="st-start"
                type="number"
                min={0}
                max={12}
                value={form.start_of_day_hour}
                onChange={(e) =>
                  setForm({ ...form, start_of_day_hour: Number(e.target.value) || 0 })
                }
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Notification Preferences</CardTitle>
            <CardDescription>
              Control reminder defaults and sound preference (where supported by your browser/OS).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="st-offset">Default Reminder Offset (min)</Label>
                <Input
                  id="st-offset"
                  type="number"
                  min={0}
                  max={180}
                  value={form.default_reminder_offset_minutes}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      default_reminder_offset_minutes: Number(e.target.value) || 0,
                    })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-snooze">Snooze Duration (min)</Label>
                <Input
                  id="st-snooze"
                  type="number"
                  min={5}
                  max={60}
                  value={form.snooze_duration_minutes}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      snooze_duration_minutes: Number(e.target.value) || 10,
                    })
                  }
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {[
                {
                  key: 'notifications_enabled' as const,
                  title: 'Push notifications enabled',
                  desc: 'Allow server-side scheduler to send alerts to your devices.',
                },
                {
                  key: 'send_start_notification' as const,
                  title: 'Start-time alert default',
                  desc: 'Send an additional alert right at scheduled start.',
                },
                {
                  key: 'notification_sound' as const,
                  title: 'Notification sound',
                  desc: 'Request audible notification where OS/browser supports it.',
                },
                {
                  key: 'in_app_reminders_enabled' as const,
                  title: 'In-app fallback reminders',
                  desc: 'Show visual banners inside the app if push is blocked.',
                },
              ].map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#232F27] bg-[#111713] px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-medium text-[#F5F7F5]">{item.title}</p>
                    <p className="text-xs text-[#929B94]">{item.desc}</p>
                  </div>
                  <Switch
                    checked={form[item.key]}
                    onCheckedChange={(v) => setForm({ ...form, [item.key]: v })}
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Settings
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>

      {/* Install on Mobile / Desktop (PWA) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-[#39FF88]" />
            Install BEAST MODE App
          </CardTitle>
          <CardDescription>
            Install as a standalone app on Android, iOS, or Windows for instant launch and push
            alerts.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {isInstalled ? (
            <div className="flex items-center gap-2 rounded-xl border border-[#39FF88]/30 bg-[#133622]/40 px-4 py-3 text-[#39FF88]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Running as an installed app on this device.</span>
            </div>
          ) : canInstall ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#232F27] bg-[#111713] px-4 py-3">
              <span className="text-[#F5F7F5]">Ready to install directly to your home screen.</span>
              <Button size="sm" onClick={() => void promptInstall()}>
                <Download className="h-4 w-4" />
                Install App
              </Button>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 text-xs text-[#929B94]">
              <div className="rounded-xl border border-[#232F27] bg-[#111713] p-3.5">
                <p className="font-semibold text-[#F5F7F5]">Android (Chrome / Edge)</p>
                <p className="mt-1">
                  Open this site over HTTPS, tap the browser menu (⋮), then choose{' '}
                  <strong className="text-[#A3FFBF]">Install app</strong> or{' '}
                  <strong className="text-[#A3FFBF]">Add to Home screen</strong>.
                </p>
              </div>
              <div className="rounded-xl border border-[#232F27] bg-[#111713] p-3.5">
                <p className="font-semibold text-[#F5F7F5]">iPhone / iPad (Safari)</p>
                <p className="mt-1">
                  Open this site in Safari, tap <strong className="text-[#A3FFBF]">Share</strong>,
                  then tap <strong className="text-[#A3FFBF]">Add to Home Screen</strong>.
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Data Export & Account Deletion */}
      <Card>
        <CardHeader>
          <CardTitle>Data & Account Management</CardTitle>
          <CardDescription>
            Export your complete history as JSON or permanently delete your account data.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" asChild>
            <a href="/api/account/export" download>
              <Download className="h-4 w-4" />
              Export My Data (JSON)
            </a>
          </Button>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" disabled={deleting}>
                <Trash2 className="h-4 w-4" />
                Delete Account Data
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogTitle>Delete all BEAST MODE data?</AlertDialogTitle>
              <AlertDialogDescription>
                This permanently deletes all your activities, streaks, tracker logs, learning
                progress, certifications, and push subscriptions. This cannot be undone.
              </AlertDialogDescription>
              <div className="mt-5 flex justify-end gap-2">
                <AlertDialogCancel asChild>
                  <Button variant="outline">Cancel</Button>
                </AlertDialogCancel>
                <AlertDialogAction asChild>
                  <Button variant="destructive" onClick={handleDeleteAccount}>
                    Yes, Delete Permanently
                  </Button>
                </AlertDialogAction>
              </div>
            </AlertDialogContent>
          </AlertDialog>
        </CardContent>
      </Card>
    </div>
  );
}

