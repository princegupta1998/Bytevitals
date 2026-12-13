import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { BarList } from "@/components/bar-list";
import { DonutChart, MoneyFlowChart } from "@/components/charts-lazy";
import { FilterForm } from "@/components/filter-form";
import { Card, CardHeader, Input, PageHeader, Select, StatCard } from "@/components/ui";
import { previousPeriod, resolvePeriod, seriesFromSummary } from "@/lib/analytics";
import { billedByService, financeSummary, invoiceStats, projectStats } from "@/lib/rpc";
import { PAYMENT_SOURCE_LABEL } from "@/lib/constants";
import { getClientOptions, getSettings } from "@/lib/data";
import { requireMember } from "@/lib/supabase/server";
import type { Project } from "@/lib/types";
import { byId, cn, formatDate, money, pctChange, sum } from "@/lib/utils";

export const metadata: Metadata = { title: "Reports" };

const PERIODS = [
  ["this_month", "This month"],
  ["last_month", "Last month"],
  ["this_quarter", "This quarter"],
  ["this_fy", "This financial year"],
  ["last_fy", "Last financial year"],
  ["last_12", "Last 12 months"],
  ["custom", "Custom range"],
];

const EXPORTS = [
  ["all", "Full company workbook", "Every sheet below in one file"],
  ["pnl", "Profit & loss", "Monthly revenue, expenses, profit"],
  ["invoices", "Invoices", "With paid amounts and balances"],
  ["payments", "Payments received", "All income in the period"],
  ["expenses", "Expenses", "Approved and pending"],
  ["clients", "Clients", "Contacts and lifetime value"],
  ["projects", "Projects", "Status, value, hours"],
  ["time", "Timesheets", "Hours by person and project"],
  ["payroll", "Payroll", "Payslips in the period"],
];

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ period?: string; from?: string; to?: string }> }) {
  const { supabase } = await requireMember("reports.view");
  const sp = await searchParams;
  const [settings, clients] = await Promise.all([getSettings(), getClientOptions()]);
  const cur = settings.currency;
  const period = resolvePeriod(sp.period ?? "this_fy", settings.fy_start_month, sp);
  const prev = previousPeriod(period.from, period.to);

  const [cur0, prev0, billed, stats, pstats, { data: projectRows }] = await Promise.all([
    financeSummary(supabase, period.from, period.to),
    financeSummary(supabase, prev.from, prev.to),
    billedByService(supabase, period.from, period.to),
    invoiceStats(supabase),
    projectStats(supabase),
    supabase.from("projects").select("id, name, client_id"),
  ]);
  const projectMap = byId((projectRows ?? []) as Pick<Project, "id" | "name" | "client_id">[]);
  const clientMap = byId(clients);

  const revenue = cur0.revenue;
  const expenses = cur0.expenses;
  const profit = revenue - expenses;
  const prevRevenue = prev0.revenue;
  const prevExpenses = prev0.expenses;
  const series = seriesFromSummary(cur0);
  const bySource = cur0.bySource;
  const byCategory = [...cur0.byCategory.entries()].sort((a, b) => b[1] - a[1]);
  const byClient = [...cur0.byClient.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([id, value]) => ({ label: clientMap.get(id)?.name ?? "Unknown", value, href: `/clients/${id}` }));
  const aging = stats.aging;

  // Project profitability (all-time): billed ex-tax − project expenses − labour (hours × internal cost)
  const profitability = [...pstats.entries()]
    .map(([id, st]) => {
      const cost = st.expenses + st.labour_cost;
      return { p: projectMap.get(id), id, billedEx: st.billed, received: st.received, cost, profit: st.billed - cost };
    })
    .filter((r) => r.p && (r.billedEx > 0 || r.cost > 0))
    .sort((a, b) => b.profit - a.profit);

  const qs = new URLSearchParams({ from: period.from, to: period.to }).toString();

  return (
    <>
      <PageHeader
        title="Reports"
        description={`${period.label}: ${formatDate(period.from)} – ${formatDate(period.to)} · cash basis (money actually received and spent)`}
      />

      <FilterForm className="mb-6 flex flex-wrap items-center gap-2">
        <Select name="period" defaultValue={period.key} className="w-52">
          {PERIODS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </Select>
        {period.key === "custom" && (
          <>
            <Input type="date" name="from" defaultValue={period.from} className="w-40" aria-label="From" />
            <span className="text-zinc-400">→</span>
            <Input type="date" name="to" defaultValue={period.to} className="w-40" aria-label="To" />
          </>
        )}
      </FilterForm>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Revenue" value={money(revenue, cur)} change={pctChange(revenue, prevRevenue)} changeLabel="vs previous period" />
        <StatCard label="Expenses" value={money(expenses, cur)} change={pctChange(expenses, prevExpenses)} changeLabel="vs previous period" invertChange />
        <StatCard label="Net profit" value={<span className={profit < 0 ? "text-red-600" : ""}>{money(profit, cur)}</span>} change={pctChange(profit, prevRevenue - prevExpenses)} changeLabel="vs previous period" />
        <StatCard label="Profit margin" value={revenue ? `${((profit / revenue) * 100).toFixed(1)}%` : "—"} hint={`Receivables: ${money(sum(aging, (a) => a.amount), cur)}`} />
      </div>

      <Card className="mt-6">
        <CardHeader title="Month by month" />
        <div className="px-3 py-4">
          <MoneyFlowChart data={series} currency={cur} height={260} />
        </div>
        <div className="overflow-x-auto border-t border-zinc-100">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-zinc-500">
                <th className="px-5 py-2 font-medium">Month</th>
                <th className="px-3 py-2 text-right font-medium">Revenue</th>
                <th className="px-3 py-2 text-right font-medium">Expenses</th>
                <th className="px-3 py-2 text-right font-medium">Profit</th>
                <th className="px-5 py-2 text-right font-medium">Margin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {series.map((s) => (
                <tr key={s.key}>
                  <td className="px-5 py-2">{s.label}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(s.revenue, cur)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(s.expenses, cur)}</td>
                  <td className={cn("px-3 py-2 text-right font-medium tabular-nums", s.profit < 0 && "text-red-600")}>{money(s.profit, cur)}</td>
                  <td className="px-5 py-2 text-right tabular-nums text-zinc-600">{s.revenue ? `${((s.profit / s.revenue) * 100).toFixed(0)}%` : "—"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-zinc-200 bg-zinc-50 font-semibold">
                <td className="px-5 py-2">Total</td>
                <td className="px-3 py-2 text-right tabular-nums">{money(revenue, cur)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{money(expenses, cur)}</td>
                <td className={cn("px-3 py-2 text-right tabular-nums", profit < 0 && "text-red-600")}>{money(profit, cur)}</td>
                <td className="px-5 py-2 text-right tabular-nums">{revenue ? `${((profit / revenue) * 100).toFixed(0)}%` : "—"}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Income statement" />
          <div className="space-y-1 px-5 py-4 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Revenue</p>
            {(["invoice", "product", "other"] as const).map((s) => (
              <Line key={s} label={PAYMENT_SOURCE_LABEL[s]} value={money(bySource.get(s) ?? 0, cur)} />
            ))}
            <Line label="Total revenue" value={money(revenue, cur)} strong />
            <p className="pt-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">Expenses</p>
            {byCategory.map(([c, v]) => (
              <Line key={c} label={c} value={money(v, cur)} />
            ))}
            <Line label="Total expenses" value={money(expenses, cur)} strong />
            <div className={cn("mt-3 flex justify-between rounded-md px-2 py-2 font-semibold", profit >= 0 ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800")}>
              <span>Net profit</span>
              <span className="tabular-nums">{money(profit, cur)}</span>
            </div>
          </div>
        </Card>
        <Card>
          <CardHeader title="Billed by service" description="Invoices issued in this period (ex-tax)" />
          <div className="px-5 py-5">
            <DonutChart data={billed} currency={cur} centerLabel="billed" />
          </div>
        </Card>
        <Card>
          <CardHeader title="Revenue by client" description="Top 10 in this period" />
          <div className="px-5 py-4">
            <BarList items={byClient} currency={cur} />
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Receivables aging" description="Unpaid balances today" />
          <div className="px-5 py-4">
            <BarList items={aging.map((a) => ({ label: a.label, value: a.amount, sub: `${a.count}` }))} currency={cur} color="#ec4647" emptyText="Nothing outstanding" />
          </div>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Export to Excel" description={`Uses the period above (${formatDate(period.from)} – ${formatDate(period.to)})`} />
          <div className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {EXPORTS.map(([type, label, desc]) => (
              <a
                key={type}
                href={`/api/export?type=${type}&${qs}`}
                className={cn(
                  "flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition hover:border-indigo-300 hover:bg-indigo-50/40",
                  type === "all" ? "border-indigo-200 bg-indigo-50/50" : "border-zinc-200",
                )}
              >
                <Download className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                <span>
                  <span className="block font-medium text-zinc-900">{label}</span>
                  <span className="block text-xs text-zinc-500">{desc}</span>
                </span>
              </a>
            ))}
          </div>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Project profitability" description="All-time: billed (ex-tax) minus project expenses minus labour (hours × internal hourly cost)" />
        {profitability.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-zinc-500">No billed projects yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-zinc-500">
                  <th className="px-5 py-2 font-medium">Project</th>
                  <th className="px-3 py-2 text-right font-medium">Billed</th>
                  <th className="px-3 py-2 text-right font-medium">Received</th>
                  <th className="px-3 py-2 text-right font-medium">Costs</th>
                  <th className="px-3 py-2 text-right font-medium">Profit</th>
                  <th className="px-5 py-2 text-right font-medium">Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {profitability.slice(0, 25).map(({ p, id, billedEx, received, cost, profit: pr }) => (
                  <tr key={id}>
                    <td className="px-5 py-2">
                      <Link href={`/projects/${id}`} className="font-medium text-zinc-900 hover:text-indigo-600">
                        {p!.name}
                      </Link>
                      <p className="text-xs text-zinc-500">{p!.client_id ? clientMap.get(p!.client_id)?.name : "Internal"}</p>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{money(billedEx, cur)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{money(received, cur)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{money(cost, cur)}</td>
                    <td className={cn("px-3 py-2 text-right font-medium tabular-nums", pr < 0 && "text-red-600")}>{money(pr, cur)}</td>
                    <td className="px-5 py-2 text-right tabular-nums text-zinc-600">{billedEx ? `${((pr / billedEx) * 100).toFixed(0)}%` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-3 py-0.5", strong && "border-t border-zinc-200 pt-1.5 font-semibold")}>
      <span className={strong ? "text-zinc-900" : "text-zinc-600"}>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
