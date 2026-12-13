import ExcelJS from "exceljs";
import { NextResponse, type NextRequest } from "next/server";
import { monthlySeries, monthsInRange } from "@/lib/analytics";
import { logActivity } from "@/lib/activity";
import {
  COUNTED_EXPENSE_STATUSES,
  INVOICE_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  PAYMENT_SOURCE_LABEL,
  PROJECT_STATUS_LABEL,
  type InvoiceStatus,
  type ProjectStatus,
} from "@/lib/constants";
import { BRAND } from "@/lib/brand";
import { can } from "@/lib/permissions";
import { getSession } from "@/lib/supabase/server";
import { addMonths, monthStart, todayISO } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Supabase = Awaited<ReturnType<typeof getSession>>["supabase"];
const TYPES = ["all", "pnl", "invoices", "payments", "expenses", "clients", "projects", "time", "payroll"] as const;
type ExportType = (typeof TYPES)[number];

/** PostgREST caps rows per request (default 1000) — page through everything. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: any; error: any }>): Promise<T[]> {
  const size = 1000;
  const out: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await build(from, from + size - 1);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < size) break;
  }
  return out;
}

const xlDate = (d: string | null | undefined) => (d ? new Date(`${d.slice(0, 10)}T00:00:00Z`) : null);
const MONEY = '#,##0.00;[Red]-#,##0.00';
const DATE = "dd-mmm-yyyy";

function addSheet(
  wb: ExcelJS.Workbook,
  name: string,
  columns: { header: string; key: string; width?: number; fmt?: string }[],
  rows: Record<string, unknown>[],
  totals?: string[],
) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = columns.map((c) => ({ header: c.header, key: c.key, width: c.width ?? 18, style: c.fmt ? { numFmt: c.fmt } : {} }));
  ws.addRows(rows);
  const header = ws.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4F46E5" } };
  header.alignment = { vertical: "middle" };
  header.height = 22;
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  if (totals?.length && rows.length) {
    const last = rows.length + 1;
    const r = ws.addRow({});
    r.font = { bold: true };
    r.getCell(1).value = "Total";
    for (const key of totals) {
      const idx = columns.findIndex((c) => c.key === key) + 1;
      const col = ws.getColumn(idx).letter;
      r.getCell(idx).value = { formula: `SUBTOTAL(9,${col}2:${col}${last})` };
    }
  }
  return ws;
}

async function lookups(supabase: Supabase) {
  const [{ data: clients }, { data: projects }, { data: members }] = await Promise.all([
    supabase.from("clients").select("id, name"),
    supabase.from("projects").select("id, name"),
    supabase.from("members").select("id, full_name"),
  ]);
  return {
    client: new Map((clients ?? []).map((c) => [c.id, c.name as string])),
    project: new Map((projects ?? []).map((p) => [p.id, p.name as string])),
    member: new Map((members ?? []).map((m) => [m.id, m.full_name as string])),
  };
}

export async function GET(request: NextRequest) {
  const { supabase, member } = await getSession();
  if (!member) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!can(member.role, "reports.view")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const sp = request.nextUrl.searchParams;
  const type = (TYPES as readonly string[]).includes(sp.get("type") ?? "") ? (sp.get("type") as ExportType) : "all";
  const today = todayISO();
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const from = iso.test(sp.get("from") ?? "") ? sp.get("from")! : addMonths(monthStart(today), -11);
  const to = iso.test(sp.get("to") ?? "") ? sp.get("to")! : today;
  const want = (t: ExportType) => type === "all" || type === t;

  try {
    const L = await lookups(supabase);
    const wb = new ExcelJS.Workbook();
    wb.creator = BRAND.product;
    wb.created = new Date();

    if (want("pnl")) {
      const [payments, expenses] = await Promise.all([
        fetchAll<{ amount: number; received_on: string; source: string; client_id: string | null; invoice_id: string | null; product_id: string | null }>((a, b) =>
          supabase.from("payments").select("amount, received_on, source, client_id, invoice_id, product_id").gte("received_on", from).lte("received_on", to).range(a, b),
        ),
        fetchAll<{ amount: number; spent_on: string; category: string; project_id: string | null; is_recurring: boolean }>((a, b) =>
          supabase.from("expenses").select("amount, spent_on, category, project_id, is_recurring").in("status", COUNTED_EXPENSE_STATUSES).gte("spent_on", from).lte("spent_on", to).range(a, b),
        ),
      ]);
      const series = monthlySeries(monthsInRange(from, to), payments.map((p) => ({ ...p, amount: Number(p.amount) })), expenses.map((e) => ({ ...e, amount: Number(e.amount) })));
      const ws = addSheet(
        wb,
        "Profit & loss",
        [
          { header: "Month", key: "month", width: 14 },
          { header: "Revenue", key: "revenue", fmt: MONEY },
          { header: "Expenses", key: "expenses", fmt: MONEY },
          { header: "Net profit", key: "profit", fmt: MONEY },
          { header: "Margin", key: "margin", fmt: "0.0%" },
        ],
        series.map((s) => ({ month: s.key, revenue: s.revenue, expenses: s.expenses, profit: s.profit, margin: s.revenue ? s.profit / s.revenue : null })),
        ["revenue", "expenses", "profit"],
      );
      ws.getColumn("margin").numFmt = "0.0%";
    }

    if (want("invoices")) {
      const rows = await fetchAll<Record<string, string & number>>((a, b) =>
        supabase.from("invoice_summary").select("*").gte("issue_date", from).lte("issue_date", to).order("issue_date").range(a, b),
      );
      addSheet(
        wb,
        "Invoices",
        [
          { header: "Number", key: "number", width: 14 },
          { header: "Client", key: "client", width: 28 },
          { header: "Project", key: "project", width: 30 },
          { header: "Issued", key: "issue", fmt: DATE, width: 14 },
          { header: "Due", key: "due", fmt: DATE, width: 14 },
          { header: "Status", key: "status", width: 14 },
          { header: "Subtotal", key: "subtotal", fmt: MONEY },
          { header: "Discount", key: "discount", fmt: MONEY },
          { header: "Tax", key: "tax", fmt: MONEY },
          { header: "Total", key: "total", fmt: MONEY },
          { header: "Paid", key: "paid", fmt: MONEY },
          { header: "Balance", key: "balance", fmt: MONEY },
        ],
        rows.map((i) => ({
          number: i.number,
          client: L.client.get(i.client_id) ?? "",
          project: i.project_id ? L.project.get(i.project_id) : "",
          issue: xlDate(i.issue_date),
          due: xlDate(i.due_date),
          status: INVOICE_STATUS_LABEL[i.payment_status as InvoiceStatus] ?? i.payment_status,
          subtotal: Number(i.subtotal),
          discount: Number(i.discount),
          tax: Number(i.tax_amount),
          total: Number(i.total),
          paid: Number(i.amount_paid),
          balance: i.payment_status === "void" ? 0 : Number(i.balance),
        })),
        ["subtotal", "discount", "tax", "total", "paid", "balance"],
      );
    }

    if (want("payments")) {
      const [rows, { data: invoices }, { data: products }] = await Promise.all([
        fetchAll<Record<string, string & number>>((a, b) => supabase.from("payments").select("*").gte("received_on", from).lte("received_on", to).order("received_on").range(a, b)),
        supabase.from("invoices").select("id, number"),
        supabase.from("products").select("id, name"),
      ]);
      const inv = new Map((invoices ?? []).map((i) => [i.id, i.number]));
      const prod = new Map((products ?? []).map((p) => [p.id, p.name]));
      addSheet(
        wb,
        "Payments",
        [
          { header: "Date", key: "date", fmt: DATE, width: 14 },
          { header: "Source", key: "source", width: 16 },
          { header: "Invoice", key: "invoice", width: 14 },
          { header: "Client", key: "client", width: 28 },
          { header: "Product", key: "product", width: 22 },
          { header: "Method", key: "method", width: 16 },
          { header: "Reference", key: "reference", width: 22 },
          { header: "Amount", key: "amount", fmt: MONEY },
        ],
        rows.map((p) => ({
          date: xlDate(p.received_on),
          source: PAYMENT_SOURCE_LABEL[p.source as keyof typeof PAYMENT_SOURCE_LABEL] ?? p.source,
          invoice: p.invoice_id ? inv.get(p.invoice_id) : "",
          client: p.client_id ? L.client.get(p.client_id) : "",
          product: p.product_id ? prod.get(p.product_id) : "",
          method: PAYMENT_METHOD_LABEL[p.method as keyof typeof PAYMENT_METHOD_LABEL] ?? p.method,
          reference: p.reference ?? "",
          amount: Number(p.amount),
        })),
        ["amount"],
      );
    }

    if (want("expenses")) {
      const rows = await fetchAll<Record<string, string & number & boolean>>((a, b) =>
        supabase.from("expenses").select("*").gte("spent_on", from).lte("spent_on", to).order("spent_on").range(a, b),
      );
      addSheet(
        wb,
        "Expenses",
        [
          { header: "Date", key: "date", fmt: DATE, width: 14 },
          { header: "Category", key: "category", width: 24 },
          { header: "Description", key: "description", width: 40 },
          { header: "Vendor", key: "vendor", width: 22 },
          { header: "Project", key: "project", width: 26 },
          { header: "Status", key: "status", width: 12 },
          { header: "Recurring", key: "recurring", width: 10 },
          { header: "Submitted by", key: "by", width: 20 },
          { header: "Amount", key: "amount", fmt: MONEY },
        ],
        rows.map((e) => ({
          date: xlDate(e.spent_on),
          category: e.category,
          description: e.description,
          vendor: e.vendor ?? "",
          project: e.project_id ? L.project.get(e.project_id) : "",
          status: e.status,
          recurring: e.is_recurring ? "Yes" : "",
          by: e.submitted_by ? L.member.get(e.submitted_by) : "",
          amount: Number(e.amount),
        })),
        ["amount"],
      );
    }

    if (want("clients")) {
      const [rows, inv] = await Promise.all([
        fetchAll<Record<string, string>>((a, b) => supabase.from("clients").select("*").order("name").range(a, b)),
        fetchAll<{ client_id: string; total: number; amount_paid: number; balance: number; payment_status: string }>((a, b) =>
          supabase.from("invoice_summary").select("client_id, total, amount_paid, balance, payment_status").neq("status", "void").range(a, b),
        ),
      ]);
      const agg = new Map<string, { billed: number; paid: number; due: number }>();
      for (const i of inv) {
        if (i.payment_status === "draft") continue;
        const a = agg.get(i.client_id) ?? { billed: 0, paid: 0, due: 0 };
        a.billed += Number(i.total);
        a.paid += Number(i.amount_paid);
        a.due += Number(i.balance);
        agg.set(i.client_id, a);
      }
      addSheet(
        wb,
        "Clients",
        [
          { header: "Client", key: "name", width: 28 },
          { header: "Contact", key: "contact", width: 22 },
          { header: "Email", key: "email", width: 28 },
          { header: "Phone", key: "phone", width: 18 },
          { header: "Industry", key: "industry", width: 16 },
          { header: "City", key: "city", width: 14 },
          { header: "GSTIN", key: "gstin", width: 18 },
          { header: "Status", key: "status", width: 12 },
          { header: "Billed", key: "billed", fmt: MONEY },
          { header: "Paid", key: "paid", fmt: MONEY },
          { header: "Outstanding", key: "due", fmt: MONEY },
        ],
        rows.map((c) => ({
          name: c.name,
          contact: c.contact_name ?? "",
          email: c.email ?? "",
          phone: c.phone ?? "",
          industry: c.industry ?? "",
          city: c.city ?? "",
          gstin: c.gstin ?? "",
          status: c.status,
          ...(agg.get(c.id) ?? { billed: 0, paid: 0, due: 0 }),
        })),
        ["billed", "paid", "due"],
      );
    }

    if (want("projects")) {
      const [rows, time] = await Promise.all([
        fetchAll<Record<string, string & number>>((a, b) => supabase.from("projects").select("*").order("created_at").range(a, b)),
        fetchAll<{ project_id: string; minutes: number }>((a, b) => supabase.from("time_entries").select("project_id, minutes").range(a, b)),
      ]);
      const mins = new Map<string, number>();
      for (const t of time) mins.set(t.project_id, (mins.get(t.project_id) ?? 0) + t.minutes);
      addSheet(
        wb,
        "Projects",
        [
          { header: "Project", key: "name", width: 34 },
          { header: "Client", key: "client", width: 26 },
          { header: "Status", key: "status", width: 14 },
          { header: "Billing", key: "billing", width: 12 },
          { header: "Manager", key: "manager", width: 20 },
          { header: "Start", key: "start", fmt: DATE, width: 14 },
          { header: "Deadline", key: "due", fmt: DATE, width: 14 },
          { header: "Progress %", key: "progress", width: 11 },
          { header: "Hours", key: "hours", fmt: "0.00", width: 10 },
          { header: "Value", key: "budget", fmt: MONEY },
        ],
        rows.map((p) => ({
          name: p.name,
          client: p.client_id ? L.client.get(p.client_id) : "Internal",
          status: PROJECT_STATUS_LABEL[p.status as ProjectStatus] ?? p.status,
          billing: p.billing_type,
          manager: p.manager_id ? L.member.get(p.manager_id) : "",
          start: xlDate(p.start_date),
          due: xlDate(p.due_date),
          progress: p.progress,
          hours: Math.round(((mins.get(p.id) ?? 0) / 60) * 100) / 100,
          budget: Number(p.budget),
        })),
        ["hours", "budget"],
      );
    }

    if (want("time")) {
      const rows = await fetchAll<Record<string, string & number & boolean>>((a, b) =>
        supabase.from("time_entries").select("*").gte("work_date", from).lte("work_date", to).order("work_date").range(a, b),
      );
      addSheet(
        wb,
        "Timesheets",
        [
          { header: "Date", key: "date", fmt: DATE, width: 14 },
          { header: "Member", key: "member", width: 22 },
          { header: "Project", key: "project", width: 30 },
          { header: "Note", key: "note", width: 40 },
          { header: "Billable", key: "billable", width: 10 },
          { header: "Hours", key: "hours", fmt: "0.00", width: 10 },
        ],
        rows.map((t) => ({
          date: xlDate(t.work_date),
          member: L.member.get(t.member_id) ?? "",
          project: t.project_id ? L.project.get(t.project_id) : "Internal",
          note: t.note ?? "",
          billable: t.billable ? "Yes" : "No",
          hours: Math.round((t.minutes / 60) * 100) / 100,
        })),
        ["hours"],
      );
    }

    if (want("payroll") && can(member.role, "payroll.manage")) {
      const rows = await fetchAll<Record<string, string & number>>((a, b) =>
        supabase.from("payroll").select("*").gte("period", monthStart(from)).lte("period", to).order("period").range(a, b),
      );
      addSheet(
        wb,
        "Payroll",
        [
          { header: "Month", key: "period", fmt: "mmm-yyyy", width: 12 },
          { header: "Member", key: "member", width: 24 },
          { header: "Base", key: "base", fmt: MONEY },
          { header: "Bonus", key: "bonus", fmt: MONEY },
          { header: "Deductions", key: "deductions", fmt: MONEY },
          { header: "Net", key: "net", fmt: MONEY },
          { header: "Status", key: "status", width: 10 },
          { header: "Paid on", key: "paid", fmt: DATE, width: 14 },
        ],
        rows.map((r) => ({
          period: xlDate(r.period),
          member: L.member.get(r.member_id) ?? "",
          base: Number(r.base),
          bonus: Number(r.bonus),
          deductions: Number(r.deductions),
          net: Number(r.net),
          status: r.status,
          paid: xlDate(r.paid_on),
        })),
        ["base", "bonus", "deductions", "net"],
      );
    }

    if (!wb.worksheets.length) addSheet(wb, "Empty", [{ header: "No data", key: "x" }], []);

    const buffer = await wb.xlsx.writeBuffer();
    await logActivity(supabase, { entity_type: "export", action: "exported", summary: `Exported ${type} (${from} → ${to}) to Excel` });
    return new NextResponse(buffer as ArrayBuffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${BRAND.product.toLowerCase()}-${type}-${from}-to-${to}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Export failed" }, { status: 500 });
  }
}
