<div align="center">

# 🫀 ByteVitals

**ByteVitals' operations panel — sales, delivery, finance, team and products on a single source of truth.**

ByteVitals is a digital studio that sells website development, Shopify & e-commerce stores, AI tools, SEO, logo & branding, UI/UX, maintenance, video editing and product photoshoots (studio or AI) — and also builds its own products. This panel is how the founders and team run all of it.

[![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres_+_Auth_+_RLS-3FCF8E?logo=supabase&logoColor=white)](https://supabase.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

</div>

---

## ✨ Modules

| Area | What you get |
|---|---|
| **Dashboard** | Revenue, expenses, net profit & margin this month (vs last), outstanding receivables, revenue target progress, MRR (retainers + products), 12-month revenue/expense/profit chart, billed-by-service and spend-by-category donuts, top clients, money to collect, deadlines, alerts (overdue invoices, claims to approve, follow-ups, renewals), your own tasks and hours |
| **Leads & pipeline** | Kanban board (New → Contacted → Qualified → Proposal → Negotiation), deal value & win probability, weighted forecast, win rate, follow-up reminders, **one-click “Won → create client + project”** |
| **Clients** | Contacts, GSTIN, billing address, account manager, status; per-client projects, invoices, lifetime paid & outstanding, vault logins |
| **Projects** | Fixed / retainer / hourly, budget, deadlines, priority, progress, PM & team assignment, tasks, time log, invoices, **estimated profit (billed − expenses − labour cost)** |
| **Tasks** | My tasks / created by me / all / unassigned, inline status, priority, due dates, estimates |
| **Timesheets** | Log hours (`1h 30m`, `90`, `1:30`), billable flag, 14-day chart, team utilisation vs capacity |
| **Services & pricing** | Your rate card by category, billing type (one-time, monthly, hourly, per unit), what's included, delivery days, **margin** from internal cost — feeds straight into invoices |
| **Products & tools** | AI tools, SaaS, Shopify apps, plugins, templates the company builds: stage, pricing model, users, MRR/ARR, 12-month revenue |
| **Invoices** | Line-item editor pulling from services, discount, GST (CGST+SGST for same-state clients, IGST otherwise), auto-numbering, draft/sent/void, partial payments, overdue tracking, duplicate, **print / save as PDF** |
| **Payments** | All money in — invoice payments, product payouts, other income; FY-to-date |
| **Expenses** | Team members submit claims → finance approves/rejects/reimburses; categories, receipts, recurring flag, project linking, monthly budget tracking |
| **Subscriptions** | Figma, Adobe, Elementor, hosting, AI tools…: monthly burn, renewals, seats, “log renewal as expense” |
| **Payroll** | Generate monthly payslips from salaries, bonuses & deductions, mark paid → booked as an expense automatically |
| **Team** | Founders, co-founders, admins, managers, accountants, team members; departments, employment type, skills, private compensation, create logins, reset passwords, deactivate |
| **Credential vault** | Client & company logins encrypted with AES-256-GCM, reveal-on-demand (logged), share log with revoke + “password not rotated” warning |
| **Reports & export** | P&L for any period vs previous period, income statement, billed by service, revenue by client, receivables aging, project profitability; Excel export of every dataset or one full workbook |
| **Activity log** | Append-only audit trail of everything — who did what, when |
| **Settings** | Company profile, GSTIN/PAN, currency, tax rate, invoice prefix & numbering, payment terms, financial-year start, bank details, revenue target, expense budget |

## 🔐 Roles & permissions

Enforced twice: by **Postgres Row Level Security** (the real gate) and in the UI (hides what you can't use).

| | Founder / Co-founder / Admin | Manager | Accountant | Team member |
|---|:-:|:-:|:-:|:-:|
| Company dashboard & finances | ✅ | ops only | ✅ | personal |
| Leads, clients, projects, services, products | ✅ edit | ✅ edit | view | view |
| Tasks & own timesheet | ✅ | ✅ | ✅ | ✅ |
| Everyone's time | ✅ | ✅ | ✅ | — |
| Invoices | ✅ | view | ✅ | — |
| Payments, payroll, salaries, reports | ✅ | — | ✅ | — |
| Expenses | approve | own claims | approve | own claims |
| Team & settings | ✅ | — | — | — |
| Vault | ✅ edit | ✅ edit | use | use |

Only founders/co-founders can add, edit or remove other founders/co-founders. Nobody can change their own role.

## 🧰 Tech stack

Next.js 15 (App Router, Server Components + Server Actions) · TypeScript strict · Tailwind CSS v4 · Radix Dialog · Recharts · Supabase (Postgres, Auth, RLS) · Zod · ExcelJS · Vercel.

Money is reported on a **cash basis**: revenue = payments received; expenses = approved expenses (payroll included once paid). "Billed" numbers use invoice line items.

## 🚀 Getting started

```bash
npm install
cp .env.example .env.local
```

1. **Database** — Supabase → SQL Editor → paste [`supabase/schema.sql`](supabase/schema.sql) → Run.
2. **(Optional) demo data** — run [`supabase/seed.sql`](supabase/seed.sql) to fill a year of sample clients, projects, invoices, payments, expenses, products and subscriptions so the dashboard comes alive. Only on a test project.
3. **First login** — Authentication → Users → *Add user* → *Create new user* (tick *Auto Confirm User*). Then Authentication → **Sign In / Providers** → turn **off** *Allow new users to sign up*.
4. **Env vars** — fill `.env.local` (see `.env.example`). Keys come from **Project Settings → API Keys**: publishable key (`sb_publishable_…`) → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, secret key (`sb_secret_…`) → `SUPABASE_SECRET_KEY` (needed to create team logins; the Vercel–Supabase integration sets both keys for you). Run [`supabase/verify-install.sql`](supabase/verify-install.sql) any time to check the database is set up correctly.
5. `npm run dev` → sign in → you'll be asked to **set up ByteVitals** (name pre-filled). The first person becomes **Founder**.
6. Settings → add ByteVitals' GSTIN, address, bank details and targets. Invoices are numbered `BV-1001`, `BV-1002`… (change the prefix in Settings). Team → add co-founders and staff. Team → each person → set salary.

### Moving from WorkLog

Reusing the Supabase project that ran WorkLog? Run [`supabase/reset-from-worklog.sql`](supabase/reset-from-worklog.sql) **instead of** `schema.sql`. It deletes the old WorkLog tables and data (login users are kept) and installs ByteVitals in one go. On a brand-new project, use `schema.sql`.

## ⬆️ Updating an existing install

When a new file appears in [`supabase/migrations/`](supabase/migrations), run it once in the Supabase SQL Editor **before** pushing the new code. Then run [`supabase/verify-install.sql`](supabase/verify-install.sql) — every row should be ✅.

## 🧪 Testing

```bash
npm test          # 113 unit + database tests (Vitest + PGlite, no Supabase needed)
npm run check     # lint + typecheck + tests
```

Database tests install the real `schema.sql` into an in-memory Postgres and sign in as each role to prove the permissions. See [`docs/QA-REPORT.md`](docs/QA-REPORT.md) for the latest test report and a manual checklist.

## ⚡ Speed: match regions

Vercel runs functions in Washington D.C. (`iad1`) by default. Put them next to your database:

1. Find your database region: Supabase → **Project Settings → Infrastructure**, or look at the `POSTGRES_POOLER_HOST` value in Vercel — e.g. `aws-0-ap-south-1.pooler.supabase.com` means `ap-south-1` = Mumbai.
2. Vercel → project → **Settings → Functions → Function Regions** → pick the matching region (`ap-south-1` Mumbai → `bom1`, `ap-southeast-1` Singapore → `sin1`, `eu-central-1` Frankfurt → `fra1`, `us-east-1` N. Virginia → `iad1`) → Save → redeploy.

## ▲ Deploy

Import the repo in Vercel (e.g. as `bytevitals`), add the env vars, deploy, then in Supabase go to Authentication → **URL Configuration** and set the Site URL to your domain.

## 🗺️ Ideas for next

Client portal (clients view their invoices & project status) · Razorpay/Stripe payment links on invoices · proposals & quotations that convert to invoices · leave & attendance · email reminders for overdue invoices · file attachments via Supabase Storage · dark mode.

## 📄 License

[MIT](LICENSE) © [Prince Gupta](https://devoprince.com)
