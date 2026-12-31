/* eslint-disable no-restricted-globals */
// BEAST MODE — Production Service Worker
// Handles Web Push events, notification clicks (Start / Snooze / Complete),
// offline app shell caching, and subscription renewal.
// NOTE: Offline completion data is NOT claimed to auto-sync.

const CACHE_VERSION = 'beastmode-shell-v1';
const STATIC_ASSETS = [
  '/',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/badge-72.png',
  '/offline.html',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch(() => {
        // Ignore individual asset cache failures during install
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Network-first for navigation & API; cache-first for static icons/assets
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const offline = await caches.match('/offline.html');
        return offline || new Response('Offline', { status: 503 });
      })
    );
    return;
  }

  if (
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/_next/static/')
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, clone));
          }
          return response;
        });
      })
    );
  }
});

// Web Push Event
self.addEventListener('push', (event) => {
  let payload = {
    title: 'BEAST MODE',
    body: 'Time to execute. No excuses.',
    url: '/dashboard',
    tag: 'beastmode-reminder',
    requireInteraction: true,
    silent: false,
    actions: [
      { action: 'start', title: 'Start Activity' },
      { action: 'snooze', title: 'Snooze 10 min' },
    ],
    data: {},
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  const options = {
    body: payload.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-72.png',
    tag: payload.tag || 'beastmode-reminder',
    renotify: true,
    requireInteraction: payload.requireInteraction !== false,
    silent: Boolean(payload.silent),
    actions: Array.isArray(payload.actions) ? payload.actions : [],
    data: {
      url: payload.url || '/dashboard',
      occurrenceId: payload.occurrenceId || null,
      activityId: payload.activityId || null,
      jobId: payload.jobId || null,
      actionToken: payload.actionToken || null,
      snoozeMinutes: payload.snoozeMinutes || 10,
      ...(payload.data || {}),
    },
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

// Notification Click Handler
self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  const action = event.action;
  const data = notification.data || {};
  notification.close();

  const handleAction = async () => {
    if (action === 'snooze' || action === 'complete') {
      if (data.actionToken && data.occurrenceId) {
        try {
          const res = await fetch('/api/notifications/action', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action,
              occurrenceId: data.occurrenceId,
              activityId: data.activityId,
              jobId: data.jobId,
              minutes: data.snoozeMinutes || 10,
              token: data.actionToken,
            }),
          });
          if (res.ok) {
            // Confirm briefly to the user when snoozed/completed from closed browser
            await self.registration.showNotification(
              action === 'snooze' ? 'BEAST MODE — Snoozed' : 'BEAST MODE — Completed',
              {
                body:
                  action === 'snooze'
                    ? `Reminder rescheduled in ${data.snoozeMinutes || 10} minutes.`
                    : 'Activity marked completed. Keep the streak alive.',
                icon: '/icons/icon-192.png',
                badge: '/icons/badge-72.png',
                tag: `beastmode-ack-${data.occurrenceId}`,
                silent: true,
              }
            );
            return;
          }
        } catch {
          // Fall through to open app if network call failed
        }
      }
    }

    const targetUrl = data.url || '/dashboard';
    const allClients = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    });

    for (const client of allClients) {
      if (client.url.startsWith(self.location.origin) && 'focus' in client) {
        await client.navigate(targetUrl).catch(() => {});
        return client.focus();
      }
    }

    if (self.clients.openWindow) {
      return self.clients.openWindow(targetUrl);
    }
  };

  event.waitUntil(handleAction());
});

// Renew subscription if browser rotates push keys
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const res = await fetch('/api/notifications/public-key');
        if (!res.ok) return;
        const { publicKey } = await res.json();
        if (!publicKey) return;

        const padding = '='.repeat((4 - (publicKey.length % 4)) % 4);
        const base64 = (publicKey + padding).replace(/-/g, '+').replace(/_/g, '/');
        const rawData = atob(base64);
        const applicationServerKey = new Uint8Array(rawData.length);
        for (let i = 0; i < rawData.length; i++) {
          applicationServerKey[i] = rawData.charCodeAt(i);
        }

        const newSub = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey,
        });

        await fetch('/api/notifications/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subscription: newSub.toJSON(),
            deviceLabel: 'Renewed Browser Subscription',
            oldEndpoint: event.oldSubscription ? event.oldSubscription.endpoint : null,
          }),
        });
      } catch {
        // Subscription renewal requires active session; handled on next app open
      }
    })()
  );
});

