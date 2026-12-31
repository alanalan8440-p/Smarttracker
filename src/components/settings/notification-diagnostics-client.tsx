'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Bell,
  BellOff,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Loader2,
  Send,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatInTimeZone } from 'date-fns-tz';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { NotificationDeliveryLog, NotificationJob, NotificationSubscription } from '@/types/database';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Browser Device';
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'Android Chrome / PWA';
  if (/Windows/i.test(ua)) return 'Windows Desktop Browser';
  if (/iPhone|iPad/i.test(ua)) return 'iOS Safari / PWA';
  if (/Macintosh/i.test(ua)) return 'macOS Browser';
  return 'Browser Device';
}

export function NotificationDiagnosticsClient({
  timezone,
  serverVapidConfigured,
  initialSubscriptions,
  initialLogs,
  initialUpcomingJobs,
  lastSuccessAt,
  lastFailureAt,
}: {
  timezone: string;
  serverVapidConfigured: boolean;
  initialSubscriptions: NotificationSubscription[];
  initialLogs: NotificationDeliveryLog[];
  initialUpcomingJobs: NotificationJob[];
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
}) {
  const router = useRouter();
  const [subscriptions, setSubscriptions] = React.useState(initialSubscriptions);
  React.useEffect(() => {
    setSubscriptions(initialSubscriptions);
  }, [initialSubscriptions]);
  const [permission, setPermission] = React.useState<string>('checking');
  const [swState, setSwState] = React.useState<string>('checking');
  const [hasBrowserSub, setHasBrowserSub] = React.useState<boolean | null>(null);
  const [compat, setCompat] = React.useState({
    notificationApi: false,
    serviceWorker: false,
    pushManager: false,
  });
  const [busy, setBusy] = React.useState(false);
  const [testing, setTesting] = React.useState(false);

  const inspectBrowser = React.useCallback(async () => {
    const notificationApi = typeof window !== 'undefined' && 'Notification' in window;
    const serviceWorker = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
    const pushManager = typeof window !== 'undefined' && 'PushManager' in window;
    setCompat({ notificationApi, serviceWorker, pushManager });

    setPermission(notificationApi ? Notification.permission : 'unsupported');

    if (!serviceWorker) {
      setSwState('unsupported');
      setHasBrowserSub(false);
      return;
    }

    try {
      const reg = await navigator.serviceWorker.getRegistration('/');
      if (!reg) {
        setSwState('not_registered');
        setHasBrowserSub(false);
        return;
      }
      if (reg.active) setSwState('active');
      else if (reg.installing) setSwState('installing');
      else if (reg.waiting) setSwState('waiting');
      else setSwState('registered');

      if (pushManager) {
        const sub = await reg.pushManager.getSubscription();
        setHasBrowserSub(Boolean(sub));
      } else {
        setHasBrowserSub(false);
      }
    } catch {
      setSwState('error');
      setHasBrowserSub(false);
    }
  }, []);

  React.useEffect(() => {
    void inspectBrowser();
  }, [inspectBrowser]);

  const enablePush = async () => {
    setBusy(true);
    try {
      if (!compat.notificationApi || !compat.serviceWorker || !compat.pushManager) {
        toast.error('This browser does not support Web Push notifications.');
        return;
      }

      const keyRes = await fetch('/api/notifications/public-key');
      const keyJson = (await keyRes.json()) as { configured: boolean; publicKey: string | null };
      if (!keyJson.configured || !keyJson.publicKey) {
        toast.error('Server VAPID keys are not configured yet. Check .env.local.');
        return;
      }

      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== 'granted') {
        toast.error('Notification permission denied. Enable it in browser site settings.');
        return;
      }

      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      await navigator.serviceWorker.ready;

      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(keyJson.publicKey),
        });
      }

      const saveRes = await fetch('/api/notifications/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subscription: sub.toJSON(),
          deviceLabel: getDeviceLabel(),
        }),
      });
      const saveJson = await saveRes.json();
      if (!saveRes.ok) {
        throw new Error(saveJson.error || 'Failed to persist push subscription');
      }

      setSubscriptions((prev) => {
        const filtered = prev.filter((s) => s.endpoint !== saveJson.subscription.endpoint);
        return [saveJson.subscription as NotificationSubscription, ...filtered];
      });
      setHasBrowserSub(true);
      await inspectBrowser();
      toast.success('Push subscription registered and saved to database');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not enable push notifications');
    } finally {
      setBusy(false);
    }
  };

  const removeSub = async (sub: NotificationSubscription) => {
    setBusy(true);
    try {
      const res = await fetch('/api/notifications/subscribe', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: sub.id }),
      });
      if (!res.ok) {
        const json = await res.json();
        toast.error(json.error || 'Failed to remove subscription');
        return;
      }

      // Also unsubscribe locally if this matches the active browser endpoint
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration('/');
        const current = await reg?.pushManager?.getSubscription();
        if (current?.endpoint === sub.endpoint) {
          await current.unsubscribe().catch(() => {});
          setHasBrowserSub(false);
        }
      }

      setSubscriptions((prev) => prev.filter((s) => s.id !== sub.id));
      toast.success('Push subscription removed');
    } catch {
      toast.error('Network error removing subscription');
    } finally {
      setBusy(false);
    }
  };

  const sendTestPush = async () => {
    setTesting(true);
    try {
      const res = await fetch('/api/notifications/test', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || 'Test push failed');
        return;
      }
      toast.success(`Test push sent to ${json.sent} device(s)`);
      router.refresh();
    } catch {
      toast.error('Network error sending test push');
    } finally {
      setTesting(false);
    }
  };

  const StatusIcon = ({ ok }: { ok: boolean }) =>
    ok ? (
      <CheckCircle2 className="h-4 w-4 text-[#39FF88]" />
    ) : (
      <XCircle className="h-4 w-4 text-[#FF5B65]" />
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button variant="ghost" size="sm" asChild className="mb-2 -ml-3">
            <Link href="/settings">
              <ArrowLeft className="h-4 w-4" /> Back to Settings
            </Link>
          </Button>
          <h1 className="text-2xl font-bold tracking-tight">Notification Diagnostics</h1>
          <p className="mt-1 text-sm text-[#929B94]">
            Verify Web Push permission, service worker state, active subscriptions, and real
            delivery logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void inspectBrowser()}>
            <RefreshCw className="h-3.5 w-3.5" /> Re-check
          </Button>
          <Button size="sm" disabled={busy} onClick={enablePush}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bell className="h-4 w-4" />}
            {hasBrowserSub ? 'Refresh Subscription' : 'Enable Push Alerts'}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={testing || subscriptions.filter((s) => s.is_active).length === 0}
            onClick={sendTestPush}
          >
            {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Send Real Test Push
          </Button>
        </div>
      </div>

      {/* Honest delivery caveat */}
      <Card className="border-[#F5B942]/30 bg-[#2F2510]/30 p-4">
        <div className="flex items-start gap-3 text-xs text-[#F5F7F5]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F5B942]" />
          <p className="leading-relaxed text-[#F5F7F5]/90">
            Browser push delivery depends on OS notification settings, battery optimization,
            service-worker support, and network connectivity. Delivery is best-effort rather than
            guaranteed. Always verify delivery with your browser closed after configuring{' '}
            <code className="rounded bg-[#111713] px-1 text-[#39FF88]">pg_cron</code> /{' '}
            <code className="rounded bg-[#111713] px-1 text-[#39FF88]">/api/notifications/dispatch</code>.
          </p>
        </div>
      </Card>

      {/* Live Health Matrix */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#929B94]">Browser Permission</span>
            <StatusIcon ok={permission === 'granted'} />
          </div>
          <p className="mt-2 text-lg font-semibold capitalize">{permission}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#929B94]">Service Worker</span>
            <StatusIcon ok={swState === 'active'} />
          </div>
          <p className="mt-2 text-lg font-semibold capitalize">{swState.replace('_', ' ')}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#929B94]">Browser Subscription</span>
            <StatusIcon ok={Boolean(hasBrowserSub)} />
          </div>
          <p className="mt-2 text-lg font-semibold">
            {hasBrowserSub ? 'Subscribed' : hasBrowserSub === false ? 'Not Subscribed' : 'Checking'}
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#929B94]">Server VAPID Keys</span>
            <StatusIcon ok={serverVapidConfigured} />
          </div>
          <p className="mt-2 text-lg font-semibold">
            {serverVapidConfigured ? 'Configured' : 'Missing'}
          </p>
        </Card>
      </div>

      {/* Dispatch summary + compatibility */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Dispatch Timestamps</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between rounded-xl bg-[#111713] px-4 py-3">
              <span className="text-[#929B94]">Last successful dispatch</span>
              <span className="tabular-nums text-[#39FF88]">
                {lastSuccessAt
                  ? formatInTimeZone(new Date(lastSuccessAt), timezone, 'd MMM, h:mm:ss a')
                  : 'Never'}
              </span>
            </div>
            <div className="flex justify-between rounded-xl bg-[#111713] px-4 py-3">
              <span className="text-[#929B94]">Last failed notification</span>
              <span className="tabular-nums text-[#FF5B65]">
                {lastFailureAt
                  ? formatInTimeZone(new Date(lastFailureAt), timezone, 'd MMM, h:mm:ss a')
                  : 'None'}
              </span>
            </div>
            <div className="flex justify-between rounded-xl bg-[#111713] px-4 py-3">
              <span className="text-[#929B94]">Pending queued jobs</span>
              <span className="tabular-nums text-[#F5F7F5]">{initialUpcomingJobs.length}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Device & Browser Compatibility</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            {[
              { label: 'Notification API', ok: compat.notificationApi },
              { label: 'Service Worker API', ok: compat.serviceWorker },
              { label: 'PushManager API (Web Push)', ok: compat.pushManager },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between rounded-xl bg-[#111713] px-4 py-2.5"
              >
                <span className="text-[#F5F7F5]">{row.label}</span>
                <Badge variant={row.ok ? 'default' : 'error'}>
                  {row.ok ? 'Supported' : 'Unavailable'}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Registered Subscriptions */}
      <Card>
        <CardHeader>
          <CardTitle>Registered Devices ({subscriptions.length})</CardTitle>
          <CardDescription>Persisted in Supabase `notification_subscriptions`</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {subscriptions.length === 0 ? (
            <div className="flex items-center gap-2 rounded-xl bg-[#111713] p-4 text-sm text-[#929B94]">
              <BellOff className="h-4 w-4" />
              No devices registered yet. Click &ldquo;Enable Push Alerts&rdquo; above.
            </div>
          ) : (
            subscriptions.map((sub) => (
              <div
                key={sub.id}
                className="flex flex-col gap-2 rounded-xl border border-[#232F27] bg-[#111713] p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold">{sub.device_label}</span>
                    <Badge variant={sub.is_active ? 'default' : 'error'}>
                      {sub.is_active ? 'Active' : 'Expired/Inactive'}
                    </Badge>
                  </div>
                  <p className="truncate text-[11px] text-[#929B94]">{sub.endpoint}</p>
                  {sub.last_error && (
                    <p className="mt-1 text-[11px] text-[#FF5B65]">{sub.last_error}</p>
                  )}
                </div>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={busy}
                  onClick={() => removeSub(sub)}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Delivery Logs */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Delivery Logs ({initialLogs.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {initialLogs.length === 0 ? (
            <p className="text-sm text-[#929B94]">No delivery attempts logged yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#232F27] text-[#929B94]">
                  <th className="py-2 pr-4 font-medium">Time</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 pr-4 font-medium">HTTP</th>
                  <th className="py-2 pr-4 font-medium">Attempt</th>
                  <th className="py-2 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232F27]">
                {initialLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 pr-4 tabular-nums text-[#F5F7F5]">
                      {formatInTimeZone(new Date(log.delivered_at), timezone, 'd MMM, h:mm a')}
                    </td>
                    <td className="py-2.5 pr-4">
                      <Badge
                        variant={
                          log.status === 'sent'
                            ? 'default'
                            : log.status === 'skipped'
                              ? 'warning'
                              : 'error'
                        }
                      >
                        {log.status}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums text-[#929B94]">
                      {log.http_status ?? '—'}
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums text-[#929B94]">
                      #{log.attempt_number}
                    </td>
                    <td className="py-2.5 text-[#929B94]">{log.error_message || 'Delivered'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

