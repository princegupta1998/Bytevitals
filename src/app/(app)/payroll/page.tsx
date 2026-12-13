import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Pencil, Wand2 } from "lucide-react";
import { deletePayroll, generatePayroll, markPayrollPaid, updatePayroll } from "@/actions/payroll";
import { ActionButton, ConfirmAction } from "@/components/client-bits";
import { FormGrid, MoneyField, TextField } from "@/components/fields";
import { FormDialog } from "@/components/form-dialog";
import { Badge, Button, buttonClass, EmptyState, PageHeader, PersonChip, StatCard } from "@/components/ui";
import { getSettings } from "@/lib/data";
import { requireMember } from "@/lib/supabase/server";
import type { PayrollRow } from "@/lib/types";
import { addMonths, byId, formatDate, money, monthLabel, monthStart, sum, todayISO } from "@/lib/utils";

export const metadata: Metadata = { title: "Payroll" };

export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { supabase } = await requireMember("payroll.manage");
  const sp = await searchParams;
  const period = sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? `${sp.month}-01` : monthStart(todayISO());
  const key = period.slice(0, 7);
  const [{ currency }, { data }, { data: members }, { data: comp }] = await Promise.all([
    getSettings(),
    supabase.from("payroll").select("*").eq("period", period),
    supabase.from("members").select("id, full_name, designation, status"),
    supabase.from("member_compensation").select("member_id, monthly_salary"),
  ]);
  const rows = (data ?? []) as PayrollRow[];
  const memberMap = byId(members ?? []);
  rows.sort((a, b) => (memberMap.get(a.member_id)?.full_name ?? "").localeCompare(memberMap.get(b.member_id)?.full_name ?? ""));
  const monthlyBill = sum(comp ?? [], (c) => c.monthly_salary);
  const paid = rows.filter((r) => r.status === "paid");
  const nav = (offset: number) => `/payroll?month=${addMonths(period, offset).slice(0, 7)}`;

  return (
    <>
      <PageHeader
        title="Payroll"
        description="Generate monthly payslips from salaries, add bonuses or deductions, and mark them paid — each payment is booked as an expense automatically."
        actions={
          <>
            <div className="flex items-center rounded-md border border-zinc-300 bg-white shadow-xs">
              <Link href={nav(-1)} className="p-2 text-zinc-500 hover:text-zinc-900" aria-label="Previous month">
                <ChevronLeft className="h-4 w-4" />
              </Link>
              <span className="min-w-24 text-center text-sm font-medium">{monthLabel(key, true)}</span>
              <Link href={nav(1)} className="p-2 text-zinc-500 hover:text-zinc-900" aria-label="Next month">
                <ChevronRight className="h-4 w-4" />
              </Link>
            </div>
            <ActionButton variant="primary" size="md" action={generatePayroll.bind(null, period)}>
              <Wand2 className="h-4 w-4" /> Generate payslips
            </ActionButton>
          </>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Payroll this month" value={money(sum(rows, (r) => r.net), currency)} hint={`${rows.length} payslips`} />
        <StatCard label="Paid" value={money(sum(paid, (r) => r.net), currency)} hint={`${paid.length} of ${rows.length}`} />
        <StatCard label="Still to pay" value={money(sum(rows.filter((r) => r.status === "pending"), (r) => r.net), currency)} />
        <StatCard label="Monthly salary bill" value={money(monthlyBill, currency)} hint="from Team salaries" href="/team" />
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title={`No payslips for ${monthLabel(key, true)}`}
          description="Set each person's monthly salary on the Team page, then click “Generate payslips”."
          action={
            <Link href="/team" className={buttonClass("outline")}>
              Go to Team
            </Link>
          }
        />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Team member</th>
                <th className="num">Base</th>
                <th className="num">Bonus</th>
                <th className="num">Deductions</th>
                <th className="num">Net pay</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const m = memberMap.get(r.member_id);
                return (
                  <tr key={r.id}>
                    <td>
                      <PersonChip name={m?.full_name} />
                      {m?.designation && <p className="pl-6 text-xs text-zinc-500">{m.designation}</p>}
                    </td>
                    <td className="num">{money(r.base, currency)}</td>
                    <td className="num text-emerald-700">{r.bonus ? `+ ${money(r.bonus, currency)}` : "—"}</td>
                    <td className="num text-red-700">{r.deductions ? `− ${money(r.deductions, currency)}` : "—"}</td>
                    <td className="num font-semibold">{money(r.net, currency)}</td>
                    <td>
                      {r.status === "paid" ? <Badge tone="green">Paid {formatDate(r.paid_on)}</Badge> : <Badge tone="amber">Pending</Badge>}
                      {r.notes && <p className="mt-0.5 text-xs text-zinc-500">{r.notes}</p>}
                    </td>
                    <td>
                      {r.status === "pending" && (
                        <div className="flex justify-end gap-1">
                          <FormDialog
                            title={`Payslip — ${m?.full_name ?? ""}`}
                            action={updatePayroll.bind(null, r.id)}
                            trigger={
                              <Button variant="ghost" size="icon" aria-label="Edit">
                                <Pencil className="h-3.5 w-3.5 text-zinc-500" />
                              </Button>
                            }
                          >
                            <FormGrid cols={3}>
                              <MoneyField name="base" label="Base" defaultValue={r.base} />
                              <MoneyField name="bonus" label="Bonus" defaultValue={r.bonus} />
                              <MoneyField name="deductions" label="Deductions" hint="TDS, PF, leave…" defaultValue={r.deductions} />
                            </FormGrid>
                            <TextField name="notes" label="Notes" defaultValue={r.notes} />
                          </FormDialog>
                          <ConfirmAction title="Remove payslip" description="Remove this payslip from the month?" action={deletePayroll.bind(null, r.id)} />
                          <ActionButton variant="outline" action={markPayrollPaid.bind(null, r.id)}>
                            Mark paid
                          </ActionButton>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td>Total</td>
                <td className="num">{money(sum(rows, (r) => r.base), currency)}</td>
                <td className="num">{money(sum(rows, (r) => r.bonus), currency)}</td>
                <td className="num">{money(sum(rows, (r) => r.deductions), currency)}</td>
                <td className="num">{money(sum(rows, (r) => r.net), currency)}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </>
  );
}
