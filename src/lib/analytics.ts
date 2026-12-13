import "server-only";
import type { FinanceSummary } from "@/lib/rpc";
import { addDays, addMonths, monthKey, monthLabel, monthStart, todayISO } from "@/lib/utils";

/**
 * Money is counted on a CASH basis:
 *   revenue  = payments received (invoice + product + other income)
 *   expenses = approved / reimbursed expenses (payroll is booked as an expense when paid)
 * "Billed" figures use invoice line items on sent (non-draft, non-void) invoices.
 */

export type Period = { key: string; label: string; from: string; to: string };

export function fyStart(today: string, fyStartMonth: number): string {
  const [y, m] = today.split("-").map(Number);
  return `${m >= fyStartMonth ? y : y - 1}-${String(fyStartMonth).padStart(2, "0")}-01`;
}

export function resolvePeriod(key: string | undefined, fyStartMonth: number, custom?: { from?: string; to?: string }, today = todayISO()): Period {
  const ms = monthStart(today);
  switch (key) {
    case "last_month":
      return { key, label: "Last month", from: addMonths(ms, -1), to: addDays(ms, -1) };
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
    case "custom": {
      const iso = /^\d{4}-\d{2}-\d{2}$/;
      if (custom?.from && custom?.to && iso.test(custom.from) && iso.test(custom.to) && custom.from <= custom.to) {
        return { key, label: "Custom range", from: custom.from, to: custom.to };
      }
      return { key: "this_month", label: "This month", from: ms, to: today };
    }
    default:
      return { key: "this_month", label: "This month", from: ms, to: today };
  }
}

/** Same-length window immediately before a period (for "vs previous period"). */
export function previousPeriod(from: string, to: string): { from: string; to: string } {
  const len = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
  const prevTo = addDays(from, -1);
  return { from: addDays(prevTo, -(len - 1)), to: prevTo };
}

/** Month keys covering a date range, oldest first. */
export function monthsInRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = monthStart(from); d <= to; d = addMonths(d, 1)) out.push(monthKey(d));
  return out;
}

/** Chart-ready series from a finance summary (keeps months with no activity). */
export function seriesFromSummary(summary: FinanceSummary) {
  const months = summary.monthly.map((m) => m.month);
  const crossesYear = months.length > 0 && months[0].slice(0, 4) !== months[months.length - 1].slice(0, 4);
  return summary.monthly.map((m) => {
    const revenue = Math.round(m.revenue);
    const expenses = Math.round(m.expenses);
    return { key: m.month, label: monthLabel(m.month, crossesYear || months.length > 12), revenue, expenses, profit: revenue - expenses };
  });
}
