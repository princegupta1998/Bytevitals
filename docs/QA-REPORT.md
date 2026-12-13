# ByteVitals — QA & performance report

**Release:** migration 002 + app update · **Date:** 13 Dec 2026

## How it was tested

| Layer | Method | Result |
|---|---|---|
| Database (schema, RLS, triggers, functions) | 41 automated tests on a real Postgres (PGlite) with Supabase's auth stubbed, signed in as each role | ✅ 41/41 |
| Business logic (money, dates, durations, invoice maths, periods, permissions) | 72 automated unit tests (Vitest) | ✅ 72/72 |
| Types & code quality | `tsc --noEmit` (strict), ESLint with zero warnings allowed | ✅ clean |
| Production build | `next build` | ✅ clean |
| Live UI click-through | Not run — needs a browser connected to the live site. Use the manual checklist below. | ⏳ |

Run everything locally with `npm run check`. CI runs lint, typecheck, tests and build on every push.

## Bugs found and fixed

| # | Severity | Module | Bug | Fix |
|---|---|---|---|---|
| 1 | **Critical** | Dashboard, Reports, Invoices, Clients, Projects, Payments, Expenses, Timesheets, Team, Products | Supabase's API returns at most 1,000 rows per request, so totals would silently under-count once the company has more than 1,000 payments / time entries / invoices | Totals now computed in Postgres by SQL functions (`finance_summary`, `invoice_stats`, `client_stats`, `project_stats`, `time_summary`, `billed_by_service`). Lists are capped with a visible "showing latest N" note. Test proves 1,500+ rows are counted. |
| 2 | **High** | Invoices | Saving an edit deleted line items, then re-inserted them in a separate request — a failure in between left an invoice with no lines | `save_invoice` does header + lines in one transaction; a bad line rolls back everything (tested) |
| 3 | **High** | Payroll | "Mark paid" created the expense, then updated the payslip in a separate request — a failure or double-click could book the salary twice | `pay_payroll` is atomic and idempotent (clicking twice books one expense — tested) |
| 4 | Medium | Search (Clients, Vault, Invoices) | Typing a comma, bracket or quote in search broke the filter and errored | Values are quoted/escaped for PostgREST; `%` and `_` match literally (tested) |
| 5 | Medium | Services | "What's included" was split on commas — "Up to 8 pages, mobile ready" became two features | Split on new lines only |
| 6 | Medium | Leads | "Won this month" used the last-edited date, so editing an old won deal moved it into this month | New `closed_at` set by a trigger when a deal is won/lost (tested) |
| 7 | Medium | Settings | Setting "next invoice number" below an existing number made every new invoice fail with a duplicate error | Validated against the highest number already used |
| 8 | Medium | Database | `current_date` ran in UTC, so between 00:00–05:30 IST "today" was yesterday (overdue checks) | Database timezone set to Asia/Kolkata |
| 9 | Low | Leads | Open leads couldn't be deleted from the board | Delete added to each card |
| 10 | Low | Payments | Long lists could show "undefined" instead of the invoice number | Invoice number fetched with each payment |
| 11 | Low | Projects | Project page loaded every time entry of the project | Shows latest 50; totals from SQL |
| 12 | Low | Charts | Duplicate labels (e.g. two "Unknown" clients) caused React key warnings | Unique keys |
| 13 | Low | Errors | Production hides server error text, so a missing migration showed a blank "something went wrong" | Error page explains the two likely causes and shows the error ID |

## Performance changes

| Change | Effect |
|---|---|
| Totals computed in SQL instead of downloading rows | Dashboard: 2 large downloads → 2 small JSON results; scales to any data size |
| Session verified with `getClaims()` (local JWT check) instead of `getUser()` on every request | Removes up to 2 Auth-server round trips per page view |
| Sidebar badges: 3–4 count queries → 1 call (`sidebar_counts`) | Fewer round trips on every page |
| Removed duplicate `router.refresh()` after every save | Every save/delete/status change renders the page once instead of twice |
| Charts lazy-loaded | First-load JS: Dashboard 262 → 109 kB, Reports 263 → 109 kB, Timesheets 291 → 147 kB |
| 18 new indexes for the app's most common filters | Faster lists and totals as data grows |
| Independent queries run in parallel (projects, payments, time, products) | Fewer sequential round trips |

**Biggest remaining speed lever (settings, not code):** run Vercel Functions in the same region as the Supabase database. Vercel's default is Washington D.C. (`iad1`); if Supabase is in Mumbai, every query crosses the world. See "Speed: match regions" in the README.

## Manual checklist for the live site

Tick these once on https://bytevitals.vercel.app after deploying. ✅ = expected result.

**Access & roles**
- [ ] Sign out → visit `/dashboard` → ✅ redirected to `/login`
- [ ] Sign in with a wrong password → ✅ error shown, no crash
- [ ] Team → add a test **member** → sign in as them in a private window → ✅ no Invoices, Payments, Payroll, Reports, Settings in the sidebar; opening `/payroll` directly → ✅ "You don't have access"
- [ ] Deactivate that member → ✅ their next page load shows "You're not on the team yet"

**Sales**
- [ ] Leads → add a lead → move its stage on the board → ✅ toast, card moves, probability updates
- [ ] Mark it Won → create client + project → ✅ lands on the new project; lead shows under Won with today's date
- [ ] Clients → search with a comma, e.g. `a, b` → ✅ no error

**Delivery**
- [ ] Projects → new project → add a team member → add 2 tasks → change task status inline → ✅ progress counts update
- [ ] Log time `1h 30m` on the project → ✅ appears in Time log, Hours logged = 1h 30m, Timesheets shows it today

**Finance**
- [ ] Invoices → New → pick 2 services, discount 1,000, GST 18% → ✅ totals match the preview after saving
- [ ] Record a partial payment → ✅ status "Partly paid", balance correct; full payment → ✅ "Paid"
- [ ] Print / PDF → ✅ only the invoice prints (no sidebar)
- [ ] Settings → set next invoice number lower than an existing one → ✅ clear error, nothing saved
- [ ] Expenses → as the member, submit a claim → as founder, approve → ✅ badge clears, member can't edit it any more
- [ ] Team → set a salary → Payroll → Generate → Mark paid twice quickly → ✅ one "Salaries & Payroll" expense
- [ ] Reports → each period → ✅ month table totals equal the summary cards; Excel export downloads and opens

**Company**
- [ ] Vault → add a login → reveal → ✅ shows for 30 s, and Activity log records "Viewed password"
- [ ] Services → feature "Up to 8 pages, mobile ready" → ✅ saved as one line

## Known limitations (by design, not bugs)

- No self-service "forgot password": founders/admins reset passwords from Team → person → Reset password.
- Money is cash-basis (received vs spent). Billed-by-service uses invoice line items.
- Lists show the latest 300–2,000 rows depending on the page; totals are always complete. Use filters or Excel export for older records.
