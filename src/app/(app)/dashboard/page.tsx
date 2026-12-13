import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Banknote, Briefcase, CalendarClock, FolderKanban, Receipt, Target, TrendingUp, Wallet } from "lucide-react";
import { BarList } from "@/components/bar-list";
import { DonutChart, MoneyFlowChart } from "@/components/charts-lazy";
import { Avatar, Badge, Card, CardHeader, PageHeader, Progress, StatCard } from "@/components/ui";
import { fyStart, seriesFromSummary } from "@/lib/analytics";
import { billedByService, financeSummary, invoiceStats, type FinanceSummary } from "@/lib/rpc";
import {
  CYCLE_MONTHS,
  INVOICE_STATUS_LABEL,
  INVOICE_STATUS_TONE,
  PROJECT_STATUS_LABEL,
  PROJECT_STATUS_TONE,
  TASK_STATUS_LABEL,
  TASK_STATUS_TONE,
} from "@/lib/constants";
import { getClientOptions, getMemberOptions, getSettings } from "@/lib/data";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/supabase/server";
import type { ActivityEntry, InvoiceSummary, Lead, Product, Project, Subscription, Task } from "@/lib/types";
import { addDays, byId, cn, formatDate, formatMinutes, lastMonths, money, monthStart, pctChange, relativeDays, sum, todayISO, TZ } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: TZ }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default async function DashboardPage() {
  const { supabase, member } = await requireMember();
  const settings = await getSettings();
  const cur = settings.currency;
  const today = todayISO();
  const ms = monthStart(today);
  const finance = can(member.role, "finance.view");
  const invoicesView = can(member.role, "invoices.view");
  const company = can(member.role, "dashboard.company");
  const firstName = member.full_name.split(" ")[0];

  // ---------- Personal data (everyone) ----------
  const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  const weekStart = addDays(today, -dow);
  const [{ data: myTaskRows }, { data: myTime }, members, clients, { count: activeClients }] = await Promise.all([
    supabase.from("tasks").select("*").eq("assignee_id", member.id).neq("status", "done").order("due_date", { nullsFirst: false }).limit(8),
    supabase.from("time_entries").select("minutes, work_date").eq("member_id", member.id).gte("work_date", weekStart),
    getMemberOptions(),
    getClientOptions(),
    supabase.from("clients").select("id", { count: "exact", head: true }).eq("status", "active"),
  ]);
  const myTasks = (myTaskRows ?? []) as Task[];
  const memberMap = byId(members);
  const clientMap = byId(clients);

  // ---------- Company data ----------
  const months = lastMonths(12);
  const yearFrom = `${months[0]}-01`;
  const emptySummary: FinanceSummary = { revenue: 0, expenses: 0, recurring: 0, monthly: months.map((m) => ({ month: m, revenue: 0, expenses: 0 })), bySource: new Map(), byClient: new Map(), byProduct: new Map(), byCategory: new Map() };
  const [summary, monthSummary, projectsRes, leadsRes, productsRes, invoicesRes, subsRes, activityRes, billed, pendingExp, stats] = await Promise.all([
    finance ? financeSummary(supabase, yearFrom, today) : Promise.resolve(emptySummary),
    finance ? financeSummary(supabase, ms, today) : Promise.resolve(emptySummary),
    company ? supabase.from("projects").select("*").in("status", ["planning", "active", "on_hold", "review"]) : Promise.resolve({ data: [] }),
    company ? supabase.from("leads").select("*") : Promise.resolve({ data: [] }),
    company ? supabase.from("products").select("*").in("status", ["live", "beta"]) : Promise.resolve({ data: [] }),
    invoicesView ? supabase.from("invoice_summary").select("*").in("payment_status", ["sent", "partial", "overdue"]).order("due_date").limit(6) : Promise.resolve({ data: [] }),
    can(member.role, "subscriptions.view")
      ? supabase.from("subscriptions").select("*").eq("status", "active").order("next_renewal", { nullsFirst: false })
      : Promise.resolve({ data: [] }),
    supabase.from("activity_log").select("*").order("created_at", { ascending: false }).limit(8),
    finance ? billedByService(supabase, fyStart(today, settings.fy_start_month), today) : Promise.resolve([]),
    can(member.role, "expenses.approve") ? supabase.from("expenses").select("id", { count: "exact", head: true }).eq("status", "pending") : Promise.resolve({ count: 0 }),
    invoicesView ? invoiceStats(supabase) : Promise.resolve(null),
  ]);
  const projects = (projectsRes.data ?? []) as Project[];
  const leads = (leadsRes.data ?? []) as Lead[];
  const products = (productsRes.data ?? []) as Product[];
  const unpaid = (invoicesRes.data ?? []) as InvoiceSummary[];
  const subs = (subsRes.data ?? []) as Subscription[];
  const activity = (activityRes.data ?? []) as ActivityEntry[];

  const series = seriesFromSummary(summary);
  const thisM = series[series.length - 1];
  const lastM = series[series.length - 2];
  const margin = thisM.revenue ? (thisM.profit / thisM.revenue) * 100 : null;
  const ytdRevenue = sum(series, (s) => s.revenue);
  const ytdProfit = sum(series, (s) => s.profit);
  const outstanding = stats?.outstanding ?? 0;
  const overdueCount = stats?.overdue_count ?? 0;
  const overdueAmount = stats?.overdue ?? 0;
  const pendingCount = pendingExp.count ?? 0;
  const openLeads = leads.filter((l) => !["won", "lost"].includes(l.stage));
  const weighted = openLeads.reduce((a, l) => a + (l.estimated_value * l.probability) / 100, 0);
  const retainerMrr = projects.filter((p) => p.billing_type === "retainer" && p.status === "active").reduce((a, p) => a + p.budget, 0);
  const productMrr = products.reduce((a, p) => a + p.mrr, 0);
  const target = settings.monthly_revenue_target;
  const burn = subs.reduce((a, s) => a + s.cost / (CYCLE_MONTHS[s.billing_cycle] ?? 1), 0);

  const expByCat = [...monthSummary.byCategory.entries()].map(([name, value]) => ({ name, value }));
  const topClients = [...summary.byClient.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([id, value]) => ({ label: clientMap.get(id)?.name ?? "Unknown", value, href: `/clients/${id}` }));
  const revBySource = monthSummary.bySource;

  const dueSoon = projects.filter((p) => p.due_date && p.due_date <= addDays(today, 14)).sort((a, b) => (a.due_date! < b.due_date! ? -1 : 1)).slice(0, 6);
  const renewals = subs.filter((s) => s.next_renewal && s.next_renewal <= addDays(today, 14)).slice(0, 5);
  const followUps = openLeads.filter((l) => l.next_follow_up && l.next_follow_up <= today).length;
  const myWeek = sum(myTime ?? [], (t) => t.minutes);
  const myToday = sum((myTime ?? []).filter((t) => t.work_date === today), (t) => t.minutes);

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${firstName}`}
        description={
          <>
            {new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TZ }).format(new Date())} · Here&apos;s how{" "}
            {settings.name} is doing.
          </>
        }
      />

      {/* ---------- Alerts ---------- */}
      {(overdueCount > 0 || pendingCount > 0 || followUps > 0 || renewals.length > 0) && (
        <div className="mb-6 flex flex-wrap gap-2">
          {overdueCount > 0 && (
            <Alert href="/invoices?status=overdue" tone="red">
              {overdueCount} overdue invoice{overdueCount > 1 ? "s" : ""} · {money(overdueAmount, cur)}
            </Alert>
          )}
          {pendingCount > 0 && (
            <Alert href="/expenses?tab=pending" tone="amber">
              {pendingCount} expense claim{pendingCount > 1 ? "s" : ""} to approve
            </Alert>
          )}
          {followUps > 0 && (
            <Alert href="/leads" tone="blue">
              {followUps} lead follow-up{followUps > 1 ? "s" : ""} due
            </Alert>
          )}
          {renewals.length > 0 && (
            <Alert href="/subscriptions" tone="zinc">
              {renewals.length} subscription renewal{renewals.length > 1 ? "s" : ""} in 14 days
            </Alert>
          )}
        </div>
      )}

      {/* ---------- Money KPIs ---------- */}
      {finance && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Revenue this month" value={money(thisM.revenue, cur)} change={pctChange(thisM.revenue, lastM.revenue)} icon={TrendingUp} href="/payments" />
            <StatCard label="Expenses this month" value={money(thisM.expenses, cur)} change={pctChange(thisM.expenses, lastM.expenses)} invertChange icon={Receipt} href="/expenses" />
            <StatCard
              label="Net profit this month"
              value={<span className={thisM.profit < 0 ? "text-red-600" : ""}>{money(thisM.profit, cur)}</span>}
              hint={margin == null ? "no revenue yet" : `${margin.toFixed(0)}% margin`}
              icon={Banknote}
              href="/reports"
            />
            <StatCard label="Outstanding" value={money(outstanding, cur)} hint={`${stats?.outstanding_count ?? 0} unpaid · ${overdueCount} overdue`} icon={Wallet} href="/invoices?status=unpaid" />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Card className="col-span-2 p-4">
              <div className="flex items-baseline justify-between">
                <p className="text-xs font-medium text-zinc-500">Monthly revenue target</p>
                <p className="text-xs text-zinc-500">{target ? `${money(thisM.revenue, cur)} of ${money(target, cur)}` : <Link href="/settings" className="text-indigo-600 hover:underline">Set a target</Link>}</p>
              </div>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums">{target ? `${Math.round((thisM.revenue / target) * 100)}%` : "—"}</p>
              <Progress value={target ? (thisM.revenue / target) * 100 : 0} tone={thisM.revenue >= target ? "green" : "indigo"} className="mt-2 h-2" />
              <p className="mt-2 text-xs text-zinc-500">
                This month: {money(revBySource.get("invoice") ?? 0, cur)} client work · {money(revBySource.get("product") ?? 0, cur)} products
                {revBySource.get("other") ? ` · ${money(revBySource.get("other"), cur)} other` : ""}
              </p>
            </Card>
            <StatCard label="Recurring revenue (MRR)" value={money(retainerMrr + productMrr, cur)} hint={`${money(retainerMrr, cur)} retainers · ${money(productMrr, cur)} products`} />
            <StatCard label="Last 12 months" value={money(ytdRevenue, cur)} hint={`${money(ytdProfit, cur)} profit`} />
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader title="Revenue, expenses & profit" description="Last 12 months · cash received vs. money spent" action={<Link href="/reports" className="text-xs font-medium text-indigo-600 hover:underline">Full report →</Link>} />
              <div className="px-3 py-4">
                <MoneyFlowChart data={series} currency={cur} />
              </div>
            </Card>
            <Card>
              <CardHeader title="Billed by service" description="This financial year" />
              <div className="px-5 py-5">
                <DonutChart data={billed} currency={cur} centerLabel="billed" emptyText="No invoices this year yet" />
              </div>
            </Card>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader title="Where money went" description="This month by category" />
              <div className="px-5 py-5">
                <DonutChart data={expByCat} currency={cur} centerLabel="spent" emptyText="No expenses this month" />
              </div>
            </Card>
            <Card>
              <CardHeader title="Top clients" description="Revenue received · last 12 months" />
              <div className="px-5 py-4">
                <BarList items={topClients} currency={cur} />
              </div>
            </Card>
            <Card>
              <CardHeader title="Money to collect" action={<Link href="/invoices?status=unpaid" className="text-xs font-medium text-indigo-600 hover:underline">All →</Link>} />
              {unpaid.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-zinc-500">Everything is paid. 🎉</p>
              ) : (
                <ul className="divide-y divide-zinc-100">
                  {unpaid.map((i) => (
                    <li key={i.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                      <div className="min-w-0 flex-1">
                        <Link href={`/invoices/${i.id}`} className="font-medium text-zinc-900 hover:text-indigo-600">
                          {clientMap.get(i.client_id)?.name ?? i.number}
                        </Link>
                        <p className={cn("text-xs", i.payment_status === "overdue" ? "text-red-600" : "text-zinc-500")}>
                          {i.number} · due {relativeDays(i.due_date)}
                        </p>
                      </div>
                      <span className="text-right">
                        <span className="block font-medium tabular-nums">{money(i.balance, cur)}</span>
                        <Badge tone={INVOICE_STATUS_TONE[i.payment_status]} className="mt-0.5">
                          {INVOICE_STATUS_LABEL[i.payment_status]}
                        </Badge>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}

      {/* ---------- Operations KPIs (managers & up) ---------- */}
      {company && (
        <div className={cn("grid grid-cols-2 gap-4 lg:grid-cols-4", finance && "mt-6")}>
          <StatCard label="Active projects" value={projects.filter((p) => p.status === "active").length} hint={`${projects.filter((p) => p.due_date && p.due_date < today).length} past deadline`} icon={FolderKanban} href="/projects" />
          <StatCard label="Active clients" value={activeClients ?? 0} icon={Briefcase} href="/clients" />
          <StatCard label="Pipeline (weighted)" value={money(weighted, cur)} hint={`${openLeads.length} open deals`} icon={Target} href="/leads" />
          {can(member.role, "subscriptions.view") ? (
            <StatCard label="Tool subscriptions" value={`${money(burn, cur)}/mo`} hint={`${subs.length} active tools`} icon={CalendarClock} href="/subscriptions" />
          ) : (
            <StatCard label="Team" value={members.length} hint="active members" href="/team" />
          )}
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {/* My work */}
        <Card>
          <CardHeader title="My tasks" description={`${myTasks.length} open · ${formatMinutes(myToday)} logged today · ${formatMinutes(myWeek)} this week`} action={<Link href="/tasks" className="text-xs font-medium text-indigo-600 hover:underline">All →</Link>} />
          {myTasks.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-zinc-500">Nothing assigned to you. 🎉</p>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {myTasks.map((t) => (
                <li key={t.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                  <Badge tone={TASK_STATUS_TONE[t.status]}>{TASK_STATUS_LABEL[t.status]}</Badge>
                  <span className="min-w-0 flex-1 truncate">{t.title}</span>
                  {t.due_date && <span className={cn("shrink-0 text-xs", t.due_date < today ? "font-medium text-red-600" : "text-zinc-500")}>{relativeDays(t.due_date)}</span>}
                </li>
              ))}
            </ul>
          )}
        </Card>

        {company ? (
          <Card>
            <CardHeader title="Deadlines in the next 14 days" action={<Link href="/projects" className="text-xs font-medium text-indigo-600 hover:underline">Projects →</Link>} />
            {dueSoon.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-zinc-500">No deadlines coming up.</p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {dueSoon.map((p) => (
                  <li key={p.id} className="px-5 py-2.5 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <Link href={`/projects/${p.id}`} className="min-w-0 truncate font-medium text-zinc-900 hover:text-indigo-600">
                        {p.name}
                      </Link>
                      <span className={cn("shrink-0 text-xs", p.due_date! < today ? "font-medium text-red-600" : "text-zinc-500")}>{formatDate(p.due_date)}</span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-3">
                      <Progress value={p.progress} className="flex-1" />
                      <Badge tone={PROJECT_STATUS_TONE[p.status]}>{PROJECT_STATUS_LABEL[p.status]}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ) : (
          <Card>
            <CardHeader title="Quick links" />
            <div className="grid grid-cols-2 gap-2 p-4 text-sm">
              {[
                ["/time", "Log time"],
                ["/expenses", "Submit expense"],
                ["/projects?mine=1", "My projects"],
                ["/vault", "Credential vault"],
              ].map(([href, label]) => (
                <Link key={href} href={href} className="rounded-lg border border-zinc-200 px-3 py-3 font-medium text-zinc-700 hover:border-indigo-200 hover:text-indigo-700">
                  {label}
                </Link>
              ))}
            </div>
          </Card>
        )}

        <Card>
          <CardHeader title="Recent activity" action={<Link href="/activity" className="text-xs font-medium text-indigo-600 hover:underline">All →</Link>} />
          {activity.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-zinc-500">No activity yet.</p>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {activity.map((a) => {
                const name = a.actor_id ? memberMap.get(a.actor_id)?.full_name : null;
                return (
                  <li key={a.id} className="flex items-start gap-2.5 px-5 py-2.5 text-sm">
                    <Avatar name={name ?? "?"} size="xs" className="mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-zinc-700">
                        <span className="font-medium text-zinc-900">{name?.split(" ")[0] ?? "Someone"}</span> {a.summary}
                      </p>
                      <p className="text-xs text-zinc-400">{new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(a.created_at)) === today ? new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(new Date(a.created_at)) : formatDate(a.created_at)}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {company && renewals.length > 0 && (
        <Card className="mt-6">
          <CardHeader title="Upcoming renewals" description="Subscriptions renewing in the next 14 days" />
          <ul className="grid divide-y divide-zinc-100 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-5">
            {renewals.map((s) => (
              <li key={s.id} className="px-5 py-3 text-sm">
                <p className="font-medium text-zinc-900">{s.name}</p>
                <p className="text-xs text-zinc-500">
                  {money(s.cost, cur)} · {relativeDays(s.next_renewal)}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      )}

    </>
  );
}

function Alert({ href, tone, children }: { href: string; tone: "red" | "amber" | "blue" | "zinc"; children: React.ReactNode }) {
  const cls = {
    red: "border-red-200 bg-red-50 text-red-800",
    amber: "border-amber-200 bg-amber-50 text-amber-900",
    blue: "border-blue-200 bg-blue-50 text-blue-800",
    zinc: "border-zinc-200 bg-white text-zinc-700",
  }[tone];
  return (
    <Link href={href} className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition hover:shadow-sm", cls)}>
      <AlertTriangle className="h-3.5 w-3.5" /> {children}
    </Link>
  );
}
