import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { COUNTED_EXPENSE_STATUSES } from "@/lib/constants";
import { addDays, addMonths, daysBetween, groupSum, monthKey, monthLabel, monthStart, todayISO } from "@/lib/utils";

/**
 * Money is counted on a CASH basis:
 *   revenue  = payments received (invoice + product + other income)
 *   expenses = approved / reimbursed expenses (payroll is booked as an expense when paid)
 * "Billed" figures (by service) use invoice line items on non-void, non-draft invoices.
 */

export type Period = { key: string; label: string; from: string; to: string };

export function fyStart(today: string, fyStartMonth: number): string {
  const [y, m] = today.split("-").map(Number);
  return `${m >= fyStartMonth ? y : y - 1}-${String(fyStartMonth).padStart(2, "0")}-01`;
}

export function resolvePeriod(key: string | undefined, fyStartMonth: number, custom?: { from?: string; to?: string }): Period {
  const today = todayISO();
  const ms = monthStart(today);
  switch (key) {
    case "last_month": {
      const from = addMonths(ms, -1);
      return { key, label: "Last month", from, to: addDays(ms, -1) };
    }
    case "this_quarter": {
      const [y, m] = today.split("-").map(Number);
      const qStartMonth = Math.floor((m - 1) / 3) * 3 + 1;
      return { key, label: "This quarter", from: `${y}-${String(qStartMonth).padStart(2, "0")}-01`, to: today };
    }
    case "this_fy":
      return { key, label: "This financial year", from: fyStart(today, fyStartMonth), to: today };
    case "last_fy": {
      const thisFy = fyStart(today, fyStartMonth);
      return { key, label: "Last financial year", from: addMonths(thisFy, -12), to: addDays(thisFy, -1) };
    }
    case "last_12":
      return { key, label: "Last 12 months", from: addMonths(ms, -11), to: today };
    case "custom":
      if (custom?.from && custom?.to && custom.from <= custom.to) return { key, label: "Custom range", from: custom.from, to: custom.to };
      return { key: "this_month", label: "This month", from: ms, to: today };
    default:
      return { key: "this_month", label: "This month", from: ms, to: today };
  }
}

/** Month keys covering a date range, oldest first. */
export function monthsInRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = monthStart(from); d <= to; d = addMonths(d, 1)) out.push(monthKey(d));
  return out;
}

export type PaymentRow = { amount: number; received_on: string; source: string; client_id: string | null; invoice_id: string | null; product_id: string | null };
export type ExpenseRow = { amount: number; spent_on: string; category: string; project_id: string | null; is_recurring: boolean };

export async function loadCashflow(supabase: SupabaseClient, from: string, to: string) {
  const [{ data: payments }, { data: expenses }] = await Promise.all([
    supabase.from("payments").select("amount, received_on, source, client_id, invoice_id, product_id").gte("received_on", from).lte("received_on", to),
    supabase.from("expenses").select("amount, spent_on, category, project_id, is_recurring").in("status", COUNTED_EXPENSE_STATUSES).gte("spent_on", from).lte("spent_on", to),
  ]);
  return {
    payments: ((payments ?? []) as PaymentRow[]).map((p) => ({ ...p, amount: Number(p.amount) })),
    expenses: ((expenses ?? []) as ExpenseRow[]).map((e) => ({ ...e, amount: Number(e.amount) })),
  };
}

export function monthlySeries(months: string[], payments: PaymentRow[], expenses: ExpenseRow[]) {
  const rev = groupSum(payments, (p) => monthKey(p.received_on), (p) => p.amount);
  const exp = groupSum(expenses, (e) => monthKey(e.spent_on), (e) => e.amount);
  return months.map((k) => {
    const revenue = Math.round(rev.get(k) ?? 0);
    const expensesTotal = Math.round(exp.get(k) ?? 0);
    return { key: k, label: monthLabel(k, months.length > 12 || months[0].slice(0, 4) !== months[months.length - 1].slice(0, 4)), revenue, expenses: expensesTotal, profit: revenue - expensesTotal };
  });
}

/** Billed amount (ex-tax line items) per service category, for invoices issued in range. */
export async function billedByService(supabase: SupabaseClient, from: string, to: string) {
  const { data: invoices } = await supabase.from("invoices").select("id").in("status", ["sent"]).gte("issue_date", from).lte("issue_date", to);
  const ids = (invoices ?? []).map((i) => i.id);
  if (!ids.length) return [] as { name: string; value: number }[];
  const [{ data: items }, { data: services }] = await Promise.all([
    supabase.from("invoice_items").select("amount, service_id").in("invoice_id", ids),
    supabase.from("services").select("id, category"),
  ]);
  const cat = new Map((services ?? []).map((s) => [s.id as string, s.category as string]));
  const totals = groupSum(items ?? [], (i) => (i.service_id && cat.get(i.service_id)) || "Other / custom", (i) => Number(i.amount));
  return [...totals.entries()].map(([name, value]) => ({ name, value }));
}

export type AgingBucket = { label: string; amount: number; count: number };

export function receivablesAging(invoices: { balance: number; due_date: string; payment_status: string }[]): AgingBucket[] {
  const today = todayISO();
  const buckets: AgingBucket[] = [
    { label: "Not yet due", amount: 0, count: 0 },
    { label: "1–30 days late", amount: 0, count: 0 },
    { label: "31–60 days late", amount: 0, count: 0 },
    { label: "61–90 days late", amount: 0, count: 0 },
    { label: "90+ days late", amount: 0, count: 0 },
  ];
  for (const i of invoices) {
    if (!["sent", "partial", "overdue"].includes(i.payment_status) || i.balance <= 0) continue;
    const late = daysBetween(i.due_date, today);
    const idx = late <= 0 ? 0 : late <= 30 ? 1 : late <= 60 ? 2 : late <= 90 ? 3 : 4;
    buckets[idx].amount += Number(i.balance);
    buckets[idx].count++;
  }
  return buckets;
}
