"use server";

import { z } from "zod";
import { can } from "@/lib/permissions";
import { money, normalizeUrl, todayISO } from "@/lib/utils";
import { bool, date, deleteRow, insertRow, num, optionalUuid, run, str, updateRow, uuid } from "./helpers";

const schema = z.object({
  category: z.string().min(1, "Choose a category").max(100),
  description: z.string().min(1, "What was it for?").max(500),
  vendor: z.string().max(200).nullable(),
  amount: z.number().positive("Enter the amount"),
  spent_on: z.string(),
  payment_method: z.string().max(100).nullable(),
  project_id: optionalUuid,
  is_billable: z.boolean(),
  is_recurring: z.boolean(),
  receipt_url: z.string().max(1000).nullable(),
  notes: z.string().max(2000).nullable(),
});

function parse(fd: FormData) {
  return schema.parse({
    category: str(fd, "category") ?? "",
    description: str(fd, "description") ?? "",
    vendor: str(fd, "vendor"),
    amount: num(fd, "amount"),
    spent_on: date(fd, "spent_on") ?? todayISO(),
    payment_method: str(fd, "payment_method"),
    project_id: str(fd, "project_id"),
    is_billable: bool(fd, "is_billable"),
    is_recurring: bool(fd, "is_recurring"),
    receipt_url: normalizeUrl(str(fd, "receipt_url")),
    notes: str(fd, "notes"),
  });
}

/** Anyone can submit; finance can record already-approved spend directly. */
export async function createExpense(fd: FormData) {
  return run(null, async ({ supabase, member }) => {
    const v = parse(fd);
    const approveNow = can(member.role, "expenses.approve") && str(fd, "status") !== "pending";
    await insertRow(
      supabase,
      "expenses",
      { ...v, submitted_by: member.id, status: approveNow ? "approved" : "pending", ...(approveNow ? { approved_by: member.id, approved_at: new Date().toISOString() } : {}) },
      { entity: "expense", summary: `${approveNow ? "Recorded" : "Submitted"} expense “${v.description}” (${money(v.amount)})` },
    );
    return approveNow ? "Expense recorded" : "Submitted for approval";
  });
}

export async function updateExpense(id: string, fd: FormData) {
  return run(null, async ({ supabase }) => {
    const v = parse(fd);
    await updateRow(supabase, "expenses", id, v, { entity: "expense", summary: `Updated expense “${v.description}”` });
    return "Expense updated";
  });
}

export async function reviewExpense(id: string, status: "approved" | "rejected" | "reimbursed" | "pending") {
  return run("expenses.approve", async ({ supabase, member }) => {
    uuid.parse(id);
    z.enum(["approved", "rejected", "reimbursed", "pending"]).parse(status);
    const { data } = await supabase.from("expenses").select("description, amount").eq("id", id).single();
    await updateRow(
      supabase,
      "expenses",
      id,
      { status, approved_by: status === "pending" ? null : member.id, approved_at: status === "pending" ? null : new Date().toISOString() },
      { entity: "expense", action: status, summary: `${status[0].toUpperCase()}${status.slice(1)} expense “${data?.description}” (${money(data?.amount)})` },
    );
    return `Marked ${status}`;
  });
}

export async function deleteExpense(id: string) {
  return run(null, async ({ supabase }) => {
    const { data } = await supabase.from("expenses").select("description").eq("id", id).maybeSingle();
    await deleteRow(supabase, "expenses", id, { entity: "expense", summary: `Deleted expense “${data?.description ?? id}”` });
    return "Expense deleted";
  });
}
