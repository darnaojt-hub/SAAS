# FixTrack — Repair Shop Management SaaS

**Repair Smarter. Track Better.**

FixTrack is a multi-tenant SaaS for cellphone, laptop, computer and electronics repair shops in the Philippines. Shops log repairs at the
counter, print QR claim stubs, record deposits and payments, and customers follow their repair on a public tracking page — no account needed.

This repository contains **Phase 1 (MVP)** plus the expenses and reports parts of Phase 2. See [Status](#status) for exactly what is and isn't built.

---

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 15 (App Router, Server Components, Server Actions), TypeScript |
| Styling | Tailwind CSS 3, hand-written shadcn-style components, Lucide icons, Inter |
| Charts | Recharts |
| Database | PostgreSQL 16+ (Railway), SQL migrations in `db/migrations` |
| Auth | Built-in: scrypt password hashing, opaque session tokens (SHA-256 stored), httpOnly cookies |
| Validation | Zod on every server action |
| Hosting | Railway (Nixpacks/Railpack build) |
| Currency / TZ | PHP (₱), Asia/Manila |

> The original spec called for Supabase (Auth, Storage, Realtime) and Vercel. This build uses **Railway Postgres with its own auth** so it can
> be deployed end-to-end without extra accounts. Postgres row-level security is still used for tenant isolation (see below).

## Status

### Built and working
- **Landing page** — hero, interactive product preview (clearly marked sample data), features, how it works, benefits, pricing comparison (from the database), FAQ, contact, Terms, Privacy. No fabricated testimonials or statistics.
- **Authentication** — email/password registration, login, logout, sessions, protected routes, role-based permissions, password change, rate limiting. Email verification and password-reset emails work when Resend is configured.
- **Onboarding** — business name, workspace address (`/shop/<slug>`), owner, address, contact, email, category, hours, logo. Creates an isolated workspace with a 14-day Professional trial.
- **Dashboard** — total/pending/in-progress/completed/unclaimed repairs, today's and monthly revenue, outstanding balances, customers, revenue chart, status distribution, recent orders, technician performance, upcoming pickups, overdue repairs, recent activity, quick actions, date-range filter. All computed from real records.
- **Repair orders** — auto ticket numbers, all spec fields, 10 statuses with timestamped history, search (ticket/name/phone/device/IMEI), filters (status, technician, date), sort (priority, due date…), edit, archive, list and Kanban (drag-and-drop) views, CSV export. No field for device passwords/PINs.
- **Public tracking portal** — `/track/<token>` with shop branding, progress timeline, dates, approved cost, paid, balance, customer-visible updates, warranty, shop contact, and **approve/decline estimate**. Never shows phone, email, IMEI, internal notes or admin data. Tokens are random and rate-limited.
- **QR codes & printable tickets** — A4, 58 mm and 80 mm thermal layouts with logo, shop info, customer, device, issue, costs, deposit, balance, QR, terms and signature area. PDF via the browser's "Save as PDF".
- **Customers** — profiles, repair history, totals, outstanding balance, warranty history, notes, search, duplicate detection by phone/email, CSV export, one-click "new repair" for returning customers.
- **Payments** — deposits, partial payments and refunds (Cash, GCash, Maya, Bank Transfer, Other) with overpayment/over-refund protection, void (owner), transactions list and CSV.
- **Expenses & reports** (Professional+) — expenses by category, daily/weekly/monthly sales, payment-method breakdown, estimated gross profit, outstanding balances; CSV and print/PDF. Labeled as operational summaries, not accounting documents.
- **Team** — owner, front-desk staff and technician roles; owners create logins, reset passwords, change roles, deactivate (sessions revoked). Technicians only see repairs assigned to them.
- **Notifications** — in-app notifications for new/assigned repairs, ready-for-pickup, customer approvals, verified payments, support replies. Customer status emails when Resend is configured.
- **Subscriptions** — Starter ₱199, Professional ₱399, Business ₱799 (monthly or annual), 14-day trial, trial countdown, plan limits enforced **on the server** (orders/month, users, features), expired plans become read-only, manual GCash submission with reference number, duplicate-reference protection. Plans activate **only** when a super admin approves the payment.
- **Super admin portal** — businesses, users, payments verification, MRR/ARR, trials/expired/cancellations, new registrations, usage, pricing plans, announcements (banner in every workspace), support tickets, audit logs, system settings (GCash number, support email), suspend/activate businesses, manual subscription changes.
- **Demo workspace** — `/demo` signs visitors into an isolated "Demo Repair Shop" with sample data, reset on every deploy. Destructive account actions are disabled there.

### Not built yet (roadmap)
| Item | Phase | Notes |
| --- | --- | --- |
| Google sign-in | 1 (spec) | Needs Google OAuth credentials |
| Device photo uploads | 1 (spec) | Needs object storage (e.g. Railway bucket / S3). Table `repair_attachments` exists |
| Inventory, suppliers, parts on repairs, stock deductions | 2 | Tables exist (`inventory_items`, `inventory_transactions`, `repair_parts`, `suppliers`) |
| Warranty claims module | 2 | Warranty periods are tracked from release date today; tables `warranties`, `warranty_claims` exist |
| Multi-branch, SMS, custom notification templates, advanced analytics | 3 | Tables `branches`, `notification_templates` exist |
| PayMongo automated payments + webhook signature verification | 3 | Manual GCash verification is used instead |
| Progressive Web App (manifest, offline page) | 3 | |
| Realtime push (dashboard updates without refresh) | — | Pages are server-rendered on each request |

Items marked "Soon" on the pricing page correspond to this table.

## Security model

- **Tenant isolation in the database.** Every tenant query runs in `tenantTx(businessId, …)`, which opens a transaction, switches to the
  restricted `fixtrack_app` role and pins `app.business_id`. Row-level security policies on every tenant table only expose rows of that
  business — even if a query forgot its `WHERE business_id = …`. The role has column-level grants (e.g. it cannot change its own subscription,
  suspension status or read password hashes).
- **Composite foreign keys** stop a repair from pointing at another shop's customer, and payments from pointing at another shop's repair.
- **Server-side authorization** on every page and action (`requireTenant`, `tenantAction`, `requireSuperAdmin`); middleware is only a fast cookie gate.
- **Passwords** hashed with scrypt + per-user salt; sessions are random 256-bit tokens stored as SHA-256; password changes revoke other sessions.
- **Rate limiting** on login, registration, password reset, demo, tracking pages and customer approvals (in-memory, single instance).
- **Input validation** with Zod; SQL is always parameterized; React escapes output; CSV exports neutralize spreadsheet formulas.
- **Audit log** for logins-related events, money movements, status changes, team and admin actions.
- **Headers**: HSTS, X-Frame-Options DENY, nosniff, strict referrer policy; tenant pages are `Cache-Control: private, no-store`.
- No secrets reach the browser; there are no client-side database keys.

`npm run db:migrate` with `SELF_TEST=true` (or `node scripts/selftest.mjs`) runs a database self-test that proves cross-tenant reads, writes and
privilege escalations are blocked and that balances, refunds and ticket numbering compute correctly. Everything runs in a rolled-back transaction.

## Testing

| Suite | Command | What it proves | Last result |
| --- | --- | --- | --- |
| Database self-test | `SELF_TEST=true npm run db:migrate` or `npm test` | RLS blocks cross-tenant reads/writes/updates, the app role can't touch subscriptions, suspension or password hashes, composite FKs, balance math (deposit/payment/refund/final cost/cancelled), ticket numbering, lapsed trials, duplicate GCash references | 19/19 on the production database |
| End-to-end (browser) | `BASE=… DATABASE_URL=… ADMIN_SETUP_CODE=… npm run test:e2e` | Two real shops in Chromium: onboarding, repairs, duplicate customers, status history, overpayment guard, public approval, tracking-page privacy, printing, search/Kanban/CSV, dashboard figures, cross-shop URL and forged-form attacks, expired plans, plan limits, technician scoping, admin bootstrap, GCash approval flow, suspension, demo, mobile nav | 24/24 against a disposable Railway fork |

The e2e suite needs a **disposable** database: it creates and modifies shops, plans and settings.

## Known limitations
- No route-level skeleton screens: a dashboard `loading.tsx` made roughly half of client navigations stall in Next.js 15.5, so it was removed. Buttons and forms still show pending states.
- Rate limiting is in-memory (fine for one instance; use Redis/Postgres before scaling out).
- Email sending is implemented but untested until `RESEND_API_KEY` is configured.

## Getting started (local)

Requirements: Node 20+, PostgreSQL 15+.

```bash
cp .env.example .env.local      # then edit DATABASE_URL, APP_URL, ADMIN_SETUP_CODE
npm install
export $(grep -v '^#' .env.local | xargs)   # or use direnv
npm run db:migrate              # applies db/migrations/*.sql (and seeds the demo if SEED_DEMO=true)
npm run dev                     # http://localhost:3000
```

### Become the platform super admin
1. Register an account using an email listed in `SUPER_ADMIN_EMAILS`.
2. Open `/admin-setup` and enter `ADMIN_SETUP_CODE`. This works only while no super admin exists.
3. In **Admin → System Settings**, set the GCash number and name customers should pay to.

## Deploying on Railway

1. Create a project with a **PostgreSQL** service and a service connected to this GitHub repo.
2. Set variables on the web service: `DATABASE_URL=${{Postgres.DATABASE_URL}}`, `APP_URL`, `SUPER_ADMIN_EMAILS`, `ADMIN_SETUP_CODE`,
   `SEED_DEMO=true`, `PORT=8080`, `TZ=Asia/Manila`.
3. Generate a domain targeting port 8080. `npm start` runs migrations, then starts Next.js.
4. Turn on **Backups** for the Postgres service (daily recommended).

## Integrations that need credentials

| Integration | Variables | State |
| --- | --- | --- |
| Email (verification, reset, customer updates) | `RESEND_API_KEY`, `EMAIL_FROM` | Implemented; **not tested against a live Resend account** in this deployment |
| Google sign-in | — | Not implemented |
| PayMongo | — | Not implemented |
| SMS | — | Not implemented |

## Project layout

```
app/                 Routes (landing, auth, onboarding, /dashboard, /admin, /track, /shop, /print, /api)
actions/             Server actions (validated with Zod, wrapped by safeAction)
components/          UI primitives, forms, shell, charts, kanban
lib/                 db (pool, tenantTx), auth, entitlements, validation, SQL fragments, formatting
db/migrations/       SQL schema, RLS policies, grants, seed plans
scripts/             migrate.mjs, seed-demo.mjs, selftest.mjs
```

## Notes
- Legal pages are starting drafts; have them reviewed by a lawyer before taking paying customers.
- Financial reports are operational summaries, not official accounting or BIR documents.
