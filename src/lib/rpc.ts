import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Typed wrappers around the SQL aggregate functions in
 * supabase/migrations/002_performance_and_integrity.sql.
 * Totals are computed inside Postgres — fast, and never truncated by the
 * API's 1,000-row page limit. RLS still applies (SECURITY INVOKER).
 */

function check<T>(res: { data: T | null; error: { message: string; code?: string } | null }, fn: string): T {
  if (res.error) {
    if (res.error.code === "PGRST202" || /could not find the function/i.test(res.error.message)) {
      throw new Error(`Database function "${fn}" is missing. Run supabase/migrations/002_performance_and_integrity.sql in the Supabase SQL Editor.`);
    }
    throw new Error(res.error.message);
  }
  return res.data as T;
}

const toMap = (o: Record<string, number | string> | null | undefined) => new Map(Object.entries(o ?? {}).map(([k, v]) => [k, Number(v)]));

export type FinanceSummary = {
  revenue: number;
  expenses: number;
  recurring: number;
  monthly: { month: string; revenue: number; expenses: number }[];
  bySource: Map<string, number>;
  byClient: Map<string, number>;
  byProduct: Map<string, number>;
  byCategory: Map<string, number>;
};

export async function financeSummary(supabase: SupabaseClient, from: string, to: string): Promise<FinanceSummary> {
  const d = check(
    await supabase.rpc("finance_summary", { p_from: from, p_to: to }),
    "finance_summary",
  ) as {
    revenue: number;
    expenses: number;
    recurring_expenses: number;
    monthly: { month: string; revenue: number; expenses: number }[];
    by_source: Record<string, number>;
    by_client: Record<string, number>;
    by_product: Record<string, number>;
    by_category: Record<string, number>;
  };
  return {
    revenue: Number(d.revenue),
    expenses: Number(d.expenses),
    recurring: Number(d.recurring_expenses),
    monthly: d.monthly.map((m) => ({ month: m.month, revenue: Number(m.revenue), expenses: Number(m.expenses) })),
    bySource: toMap(d.by_source),
    byClient: toMap(d.by_client),
    byProduct: toMap(d.by_product),
    byCategory: toMap(d.by_category),
  };
}

export async function billedByService(supabase: SupabaseClient, from: string, to: string) {
  const rows = check(await supabase.rpc("billed_by_service", { p_from: from, p_to: to }), "billed_by_service") as { category: string; amount: number }[];
  return rows.map((r) => ({ name: r.category, value: Number(r.amount) }));
}

export type InvoiceStats = {
  outstanding: number;
  outstanding_count: number;
  overdue: number;
  overdue_count: number;
  drafts: number;
  total_count: number;
  aging: { label: string; amount: number; count: number }[];
};

export async function invoiceStats(supabase: SupabaseClient): Promise<InvoiceStats> {
  const d = check(await supabase.rpc("invoice_stats"), "invoice_stats") as InvoiceStats;
  return {
    outstanding: Number(d.outstanding),
    outstanding_count: Number(d.outstanding_count),
    overdue: Number(d.overdue),
    overdue_count: Number(d.overdue_count),
    drafts: Number(d.drafts),
    total_count: Number(d.total_count),
    aging: d.aging.map((a) => ({ label: a.label, amount: Number(a.amount), count: Number(a.count) })),
  };
}

export type ClientStat = { billed: number; paid: number; outstanding: number; overdue_count: number };
export async function clientStats(supabase: SupabaseClient): Promise<Map<string, ClientStat>> {
  const rows = check(await supabase.rpc("client_stats"), "client_stats") as (ClientStat & { client_id: string })[];
  return new Map(
    rows.map((r) => [r.client_id, { billed: Number(r.billed), paid: Number(r.paid), outstanding: Number(r.outstanding), overdue_count: Number(r.overdue_count) }]),
  );
}

export type ProjectStat = { minutes: number; billable_minutes: number; labour_cost: number; expenses: number; billed: number; received: number; outstanding: number };
export async function projectStats(supabase: SupabaseClient, projectId?: string): Promise<Map<string, ProjectStat>> {
  const rows = check(await supabase.rpc("project_stats", { p_project: projectId ?? null }), "project_stats") as (ProjectStat & { project_id: string })[];
  return new Map(
    rows.map((r) => [
      r.project_id,
      {
        minutes: Number(r.minutes),
        billable_minutes: Number(r.billable_minutes),
        labour_cost: Number(r.labour_cost),
        expenses: Number(r.expenses),
        billed: Number(r.billed),
        received: Number(r.received),
        outstanding: Number(r.outstanding),
      },
    ]),
  );
}
export const EMPTY_PROJECT_STAT: ProjectStat = { minutes: 0, billable_minutes: 0, labour_cost: 0, expenses: 0, billed: 0, received: 0, outstanding: 0 };

export type TimeSummary = {
  minutes: number;
  billable: number;
  count: number;
  byDay: Map<string, number>;
  byMonth: Map<string, number>;
  byMember: Map<string, { minutes: number; billable: number }>;
};

export async function timeSummary(
  supabase: SupabaseClient,
  from: string,
  to: string,
  opts: { member?: string | null; project?: string | null } = {},
): Promise<TimeSummary> {
  const d = check(
    await supabase.rpc("time_summary", { p_from: from, p_to: to, p_member: opts.member ?? null, p_project: opts.project ?? null }),
    "time_summary",
  ) as {
    minutes: number;
    billable_minutes: number;
    count: number;
    by_day: Record<string, number>;
    by_month: Record<string, number>;
    by_member: Record<string, { minutes: number; billable: number }>;
  };
  return {
    minutes: Number(d.minutes),
    billable: Number(d.billable_minutes),
    count: Number(d.count),
    byDay: toMap(d.by_day),
    byMonth: toMap(d.by_month),
    byMember: new Map(Object.entries(d.by_member ?? {}).map(([k, v]) => [k, { minutes: Number(v.minutes), billable: Number(v.billable) }])),
  };
}

export async function sidebarCounts(supabase: SupabaseClient) {
  const res = await supabase.rpc("sidebar_counts");
  // Badges are non-essential: never break the whole app if the function is missing.
  if (res.error || !res.data) return { my_open_tasks: 0, pending_expenses: 0, overdue_invoices: 0 };
  const d = res.data as Record<string, number>;
  return { my_open_tasks: Number(d.my_open_tasks), pending_expenses: Number(d.pending_expenses), overdue_invoices: Number(d.overdue_invoices) };
}
