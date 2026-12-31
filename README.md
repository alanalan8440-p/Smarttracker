# BEAST MODE — Personal Discipline & Development OS

**Discipline. Consistency. Execution.**

A production-ready Progressive Web Application (PWA) built with Next.js (App Router), TypeScript (strict), Tailwind CSS v4, Supabase (PostgreSQL + Auth + RLS), Recharts, and the Web Push API.

---

## Core Architecture

- **Frontend:** Next.js 15 App Router, React 19, TypeScript strict mode, Tailwind CSS v4, Radix UI primitives, Lucide icons, Recharts, React Hook Form + Zod, Sonner toasts.
- **Backend & DB:** Supabase PostgreSQL with Row Level Security (RLS) on every user-owned table, normalized migrations (`supabase/migrations/`), and concurrency-safe job claiming (`FOR UPDATE SKIP LOCKED`).
- **Notifications:** VAPID Web Push API, service worker (`public/sw.js`), server-side `web-push` dispatcher (`/api/notifications/dispatch`), optional Supabase Edge Function (`supabase/functions/dispatch-notifications`), `pg_cron` + `pg_net` template, deterministic idempotency keys, exponential backoff retries, expired subscription cleanup, and HMAC-signed action tokens for closed-browser Snooze/Complete actions.
- **No Fake Data:** Zero mock dashboards, zero `localStorage` databases, zero frontend notification timers (`setTimeout`/`setInterval`), and no fake GitHub sync claims.

---

## Prerequisites

- Node.js 20+ and npm 10+
- A Supabase project (cloud or local via Supabase CLI)
- Optional: Vercel account for hosting and scheduled dispatch

---

## 1. Installation

```bash
npm install
cp .env.example .env.local
```

Generate VAPID keys for Web Push:

```bash
npm run vapid
```

Generate two random secrets for cron dispatch and push action signatures:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Fill in all values in `.env.local`:

| Variable | Exposure | Purpose |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | Public | App base URL (e.g. `https://beastmode.vercel.app`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Supabase anon/publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server only** | Used strictly for push job dispatch, signed actions, and account deletion |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Public | Web Push VAPID public key |
| `VAPID_PRIVATE_KEY` | **Server only** | Web Push VAPID private key (never expose to browser) |
| `VAPID_SUBJECT` | Server only | Contact URI (`mailto:you@example.com`) |
| `CRON_SECRET` | **Server only** | Bearer token authenticating `/api/notifications/dispatch` |
| `NOTIFICATION_ACTION_SECRET` | **Server only** | HMAC secret signing closed-browser Snooze/Complete actions |

---

## 2. Database Migrations

Apply the SQL files in order via **Supabase Dashboard → SQL Editor** or Supabase CLI (`supabase db push`):

1. `supabase/migrations/20261230000001_initial_schema.sql` — 18 normalized tables, indexes, unique constraints, triggers, and strict RLS policies.
2. `supabase/migrations/20261230000002_rpc_and_scheduler.sql` — Idempotent user default seeding trigger (`on_auth_user_created`), `claim_due_notification_jobs` with `FOR UPDATE SKIP LOCKED`, `ensure_my_defaults`, and `delete_my_data`.
3. `supabase/migrations/20261230000003_pg_cron_setup.sql` — Template instructions for enabling 1-minute `pg_cron` + `pg_net` dispatch after deploying your app URL and Vault secrets.

On signup, every user automatically receives:
- 8 default activities: Exercise (daily), LinkedIn (every 3 days), LeetCode (daily, 3 problems), HackerRank (daily, 2 problems), GitHub (every 3 days), Technical Learning (daily), Reading (daily), German Learning (daily).
- 5 Technical Learning categories with all topics (Networking, Cybersecurity, Cloud Computing, Machine Learning, Artificial Intelligence).
- 3 Certification goals: Cisco CCNA, Microsoft AZ-104, Microsoft SC-200.

---

## 3. Push Notification Setup & Scheduler

Browser push notifications rely on HTTPS (or `localhost`), browser permission, service worker registration, OS notification settings, and network availability. Delivery is best-effort and cannot be guaranteed on restricted devices.

### Option A: Supabase `pg_cron` + `pg_net` (Recommended for 1-minute precision)
1. Enable `pg_cron` and `pg_net` in **Supabase Dashboard → Database → Extensions**.
2. Store `beastmode_app_url` and `beastmode_cron_secret` in **Supabase Vault**.
3. Run the commented `cron.schedule(...)` query in `supabase/migrations/20261230000003_pg_cron_setup.sql`.

### Option B: Vercel Cron
`vercel.json` is pre-configured to invoke `GET /api/notifications/dispatch` with `Authorization: Bearer <CRON_SECRET>`. Note that Vercel Hobby limits cron frequency; Pro or Supabase `pg_cron` / Upstash QStash is recommended for 1-minute reminder precision.

### Option C: Supabase Edge Function
Deploy `supabase/functions/dispatch-notifications/index.ts`:
```bash
supabase functions deploy dispatch-notifications
supabase secrets set NEXT_PUBLIC_VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:... CRON_SECRET=...
```

### Verification Checklist
1. Visit **Settings → Notification Diagnostics** (`/settings/notifications`).
2. Confirm Permission = `granted`, Service Worker = `active`, Server VAPID = `Configured`.
3. Click **Enable Push Alerts** to register this device in `notification_subscriptions`.
4. Click **Send Real Test Push** to send a live `web-push` payload and verify the delivery log entry.
5. Close the browser completely and trigger:
   ```bash
   curl -X POST https://YOUR-DOMAIN/api/notifications/dispatch \
     -H "Authorization: Bearer $CRON_SECRET"
   ```

---

## 4. Development & Testing

```bash
# Start dev server
npm run dev

# Type-check & lint
npm run typecheck
npm run lint

# Unit tests (recurrence, timezones/DST, streaks, notification deduplication & status)
npm test

# Production build
npm run build

# End-to-end smoke & PWA tests (requires build + running server or Playwright webServer)
npm run test:e2e

# Regenerate PWA icons
npm run icons
```

---

## 5. Deployment (Vercel + Supabase)

1. Push the repository to GitHub.
2. Import the project into Vercel and add all environment variables from `.env.example`.
3. Set `NEXT_PUBLIC_APP_URL` to your production HTTPS domain and add it to **Supabase Auth → URL Configuration → Redirect URLs** (`https://YOUR-DOMAIN/auth/callback`).
4. Enable `pg_cron` + `pg_net` in Supabase pointing at `https://YOUR-DOMAIN/api/notifications/dispatch`.
5. Test installation on Android Chrome (Add to Home Screen) and Windows Edge/Chrome (Install App).

---

## License

Private / Personal Development Operating System.

