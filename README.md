# DRAIIVE.ID — Motorcycle Rental & Fleet Management Platform

A production-ready, mobile-first Next.js + Supabase platform for **DRAIIVE.ID** in Bali, Indonesia. Connects customers, external motorcycle owners, operational staff, and administrators under a **hybrid fleet model** (company-owned + externally owned motorcycles).

---

## Key Features

- **Hybrid Fleet Management**: Admin-controlled registration of company-owned and externally owned motorcycles, multi-photo uploads, private document vault (STNK, tax, insurance), and centralized trigger-derived motorcycle status (`AVAILABLE`, `RESERVED`, `RENTED`, `MAINTENANCE`, `INACTIVE`).
- **Database-Enforced Availability & Conflict Prevention**: PostgreSQL GiST exclusion constraint (`bookings_no_overlap`) + advisory transaction locks guarantee two overlapping `APPROVED`, `CONFIRMED`, or `ACTIVE` bookings can never exist for the same motorcycle. Unreviewed/unpaid reservations expire automatically via scheduled jobs.
- **Role-Based Access Control + Row Level Security**: Strict server-side authorization (`requireRole`, `assertRole`) paired with PostgreSQL RLS across all 19 tables and 6 storage buckets (`CUSTOMER`, `OWNER`, `STAFF` with granular operational permissions, `ADMIN`).
- **Owner Portal**: Full transparency into owned bikes, rental history (without leaking customer PII), read-only chronological maintenance history, customer complaints, permitted inspection photos (via RLS-checked short-lived signed URLs), configurable commission agreements, and owner payout statements.
- **Manual + Midtrans Payment Architecture**: Working manual cash/bank-transfer recording and customer proof verification with audit trail, plus server-side Midtrans Snap checkout (`/api/payments/midtrans/session`) and SHA-512 signature-verified, idempotent webhook reconciliation (`/api/webhooks/midtrans`).
- **In-App Realtime Notifications**: Live notification bell backed by Supabase Realtime + database triggers for booking updates, maintenance logs, complaints, payouts, overdue rentals, and service reminders.
- **Mobile-First & PWA Ready**: Dedicated bottom navigation bars, mobile drawer, installable Web App Manifest (`public/manifest.webmanifest`), and a security-conscious Service Worker (`public/sw.js`) that only caches static assets and never caches private/authenticated data.

---

## Tech Stack

- **Frontend**: Next.js 16 (App Router, Server Components by default, `proxy.ts`), TypeScript, Tailwind CSS v4, Radix UI primitives, Lucide icons, React Hook Form, Zod, Sonner
- **Backend**: Supabase (PostgreSQL, Auth, Storage, Realtime)
- **Testing**: Automated in-memory PostgreSQL (PGlite) migration + RLS + business-logic test suite (`npm run test:db`)
- **Deployment**: Vercel + hosted Supabase

---

## Local Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env.local` and fill in your Supabase credentials:

```bash
cp .env.example .env.local
```

| Variable | Required | Exposure | Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Yes | Public | Base URL for auth redirects & Midtrans finish callbacks |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Public | Supabase anon/public key (all access enforced by RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | Recommended | **Server-only** | Signs short-lived owner attachment URLs, runs cron jobs, handles Midtrans webhooks |
| `CRON_SECRET` | Production | **Server-only** | Bearer secret protecting `/api/cron/scheduled` |
| `MIDTRANS_IS_PRODUCTION` | Optional | Server-only | `true` for live Midtrans, `false` for Sandbox |
| `NEXT_PUBLIC_MIDTRANS_CLIENT_KEY` | Optional | Public | Midtrans client key (leave empty for manual-only mode) |
| `MIDTRANS_SERVER_KEY` | Optional | **Server-only** | Midtrans server key for Snap & SHA-512 webhook verification |

> **Security**: `SUPABASE_SERVICE_ROLE_KEY` and `MIDTRANS_SERVER_KEY` are imported exclusively inside `server-only` modules and never exposed to client bundles.

### 3. Apply database migrations

Run the SQL migrations in `supabase/migrations/` in order using the Supabase CLI or the Supabase Dashboard SQL Editor:

1. `supabase/migrations/20261201000001_schema.sql` — Tables, enums, constraints, GiST exclusion constraints, indexes
2. `supabase/migrations/20261201000002_logic.sql` — SECURITY DEFINER RPCs, state machine, derived motorcycle status trigger, commission calculation, audit triggers, scheduled jobs
3. `supabase/migrations/20261201000003_rls_storage.sql` — Deny-by-default RLS policies, curated public/owner views, Realtime publication, 6 Storage buckets + policies
4. `supabase/migrations/20261201000004_extensions_and_helpers.sql` — Rental extension requests + customer-safe booking/complaint views

Using Supabase CLI:

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

### 4. Optional: Load demo seed motorcycles

Demo records are clearly flagged (`is_demo = true`, plate numbers prefixed with `DEMO`):

```sql
-- Run supabase/seed.sql in the Supabase SQL Editor
```

To hide demo records in production without losing history:

```sql
update public.motorcycles set is_published = false, is_active = false where is_demo;
```

### 5. Create your first Admin & test accounts

For security, public signup (`/register`) always assigns the `customer` role and ignores client metadata. To promote your first admin (and optional test accounts for owner/staff):

1. Register accounts normally at `/register` (e.g. `admin@draiive.id`, `owner@draiive.id`, `staff@draiive.id`, `customer@draiive.id`).
2. Promote the first admin in the Supabase SQL Editor:

```sql
update public.profiles set role = 'admin' where lower(email) = 'admin@draiive.id';
```

3. Sign in as admin and manage all other users, roles, and granular staff permissions directly from `/admin/staff`.

### 6. Start the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Verification & Automated Tests

```bash
npm run test:db     # Runs all 4 SQL migrations + 70+ RLS, booking-overlap, status, commission & audit tests in PGlite
npm run typecheck   # TypeScript strict check
npm run lint        # ESLint
npm run build       # Full production build verification
```

---

## Application Routes

| Area | Routes |
| --- | --- |
| **Public** | `/`, `/bikes`, `/bikes/[id]`, `/login`, `/register`, `/about`, `/contact` |
| **Customer** | `/my-bookings`, `/my-bookings/[id]`, `/my-profile`, `/my-reports` |
| **Owner** | `/owner/dashboard`, `/owner/fleet`, `/owner/fleet/[id]`, `/owner/maintenance`, `/owner/complaints`, `/owner/earnings`, `/owner/notifications`, `/owner/profile` |
| **Admin** | `/admin/dashboard`, `/admin/bookings`, `/admin/bookings/[id]`, `/admin/fleet`, `/admin/fleet/new`, `/admin/fleet/[id]`, `/admin/owners`, `/admin/owners/[id]`, `/admin/customers`, `/admin/maintenance`, `/admin/complaints`, `/admin/inspections`, `/admin/payments`, `/admin/reports`, `/admin/staff`, `/admin/settings` |
| **Staff** | `/staff/dashboard`, `/staff/bookings`, `/staff/bookings/[id]`, `/staff/fleet`, `/staff/maintenance`, `/staff/complaints`, `/staff/inspections` |
| **API** | `/api/files/[id]`, `/api/moto-docs/[id]`, `/api/payments/midtrans/session`, `/api/webhooks/midtrans`, `/api/cron/scheduled` |

---

## Deploying to Vercel

1. Push the repository to GitHub/GitLab/Bitbucket and import it in Vercel.
2. Add all required environment variables from `.env.example` in Vercel Project Settings (including `CRON_SECRET`).
3. Deploy — `vercel.json` automatically configures an hourly Cron Job calling `/api/cron/scheduled` to expire unreviewed/unpaid reservations, dispatch rental & service-due notifications, and refresh motorcycle statuses.
4. When ready to enable online payments via Midtrans:
   - Set `MIDTRANS_SERVER_KEY`, `NEXT_PUBLIC_MIDTRANS_CLIENT_KEY`, and `MIDTRANS_IS_PRODUCTION`.
   - In the Midtrans Dashboard, set the Payment Notification URL to `https://your-domain.com/api/webhooks/midtrans`.
5. Update placeholder business contact details in `src/lib/site.ts` before launch.
