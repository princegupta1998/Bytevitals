"use server";

import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { money, monthLabel, todayISO } from "@/lib/utils";
import { num, run, str, uuid } from "./helpers";

const period = z.string().regex(/^\d{4}-\d{2}-01$/, "Invalid month");

/** Creates a pending payroll row for every active member with a salary, skipping ones that exist. */
export async function generatePayroll(month: string) {
  return run("payroll.manage", async ({ supabase }) => {
    const p = period.parse(month);
    const [{ data: members }, { data: comp }, { data: existing }] = await Promise.all([
      supabase.from("members").select("id").eq("status", "active"),
      supabase.from("member_compensation").select("member_id, monthly_salary"),
      supabase.from("payroll").select("member_id").eq("period", p),
    ]);
    const have = new Set((existing ?? []).map((r) => r.member_id));
    const salary = new Map((comp ?? []).map((c) => [c.member_id, Number(c.monthly_salary)]));
    const rows = (members ?? [])
      .filter((m) => !have.has(m.id) && (salary.get(m.id) ?? 0) > 0)
      .map((m) => ({ member_id: m.id, period: p, base: salary.get(m.id) ?? 0 }));
    if (!rows.length) return have.size ? "Payroll for this month is already generated" : "No salaries set — add them on the Team page first";
    const { error } = await supabase.from("payroll").insert(rows);
    if (error) throw error;
    await logActivity(supabase, { entity_type: "payroll", action: "generated", summary: `Generated payroll for ${monthLabel(p.slice(0, 7), true)} (${rows.length} people)` });
    return `Added ${rows.length} payslips`;
  });
}

export async function updatePayroll(id: string, fd: FormData) {
  return run("payroll.manage", async ({ supabase }) => {
    uuid.parse(id);
    const v = z
      .object({ base: z.number().min(0), bonus: z.number().min(0), deductions: z.number().min(0), notes: z.string().max(1000).nullable() })
      .parse({ base: num(fd, "base") ?? 0, bonus: num(fd, "bonus") ?? 0, deductions: num(fd, "deductions") ?? 0, notes: str(fd, "notes") });
    if (v.deductions > v.base + v.bonus) throw new Error("Deductions can't exceed pay");
    const { data: row } = await supabase.from("payroll").select("status").eq("id", id).single();
    if (row?.status === "paid") throw new Error("This payslip is already paid");
    const { error } = await supabase.from("payroll").update(v).eq("id", id);
    if (error) throw error;
    return "Payslip updated";
  });
}

/** Marks a payslip paid and books it as an approved Salaries expense. */
export async function markPayrollPaid(id: string) {
  return run("payroll.manage", async ({ supabase, member }) => {
    uuid.parse(id);
    const { data: row, error } = await supabase.from("payroll").select("*, members(full_name)").eq("id", id).single();
    if (error) throw error;
    if (row.status === "paid") return "Already paid";
    const name = (row.members as { full_name: string } | null)?.full_name ?? "team member";
    const today = todayISO();
    const { data: exp, error: eErr } = await supabase
      .from("expenses")
      .insert({
        category: "Salaries & Payroll",
        description: `Salary — ${name} (${monthLabel(String(row.period).slice(0, 7), true)})`,
        amount: row.net,
        spent_on: today,
        payment_method: "Bank transfer",
        is_recurring: true,
        status: "approved",
        submitted_by: member.id,
        approved_by: member.id,
        approved_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (eErr) throw eErr;
    const { error: uErr } = await supabase.from("payroll").update({ status: "paid", paid_on: today, expense_id: exp.id }).eq("id", id);
    if (uErr) throw uErr;
    await logActivity(supabase, { entity_type: "payroll", entity_id: id, action: "paid", summary: `Paid salary to ${name} (${money(row.net)})` });
    return "Marked paid & booked as expense";
  });
}

export async function deletePayroll(id: string) {
  return run("payroll.manage", async ({ supabase }) => {
    uuid.parse(id);
    const { data: row } = await supabase.from("payroll").select("status").eq("id", id).single();
    if (row?.status === "paid") throw new Error("Paid payslips can't be deleted (delete the linked expense first if it was a mistake)");
    const { error } = await supabase.from("payroll").delete().eq("id", id);
    if (error) throw error;
    return "Payslip removed";
  });
}
