"use server";

import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { PAYMENT_METHODS } from "@/lib/constants";
import type { ActionResult } from "@/lib/types";
import { invoiceTotals, lineAmount } from "@/lib/invoice-math";
import { addDays, money, todayISO } from "@/lib/utils";
import { date, num, optionalUuid, run, str, uuid } from "./helpers";

const itemSchema = z.object({
  service_id: z.uuid().nullable().optional(),
  description: z.string().trim().min(1, "Every line needs a description").max(1000),
  quantity: z.number().positive("Quantity must be more than 0"),
  unit_price: z.number().min(0),
});

const schema = z
  .object({
    client_id: z.uuid("Choose a client"),
    project_id: optionalUuid,
    issue_date: z.string(),
    due_date: z.string(),
    discount: z.number().min(0),
    tax_rate: z.number().min(0).max(100),
    notes: z.string().max(5000).nullable(),
    terms: z.string().max(5000).nullable(),
    status: z.enum(["draft", "sent"]),
    items: z.array(itemSchema).min(1, "Add at least one line item").max(100),
  })
  .refine((v) => v.due_date >= v.issue_date, { message: "Due date can't be before the issue date", path: ["due_date"] });

function parse(fd: FormData) {
  let items: unknown = [];
  try {
    items = JSON.parse(str(fd, "items") ?? "[]");
  } catch {
    throw new Error("Line items are malformed");
  }
  const v = schema.parse({
    client_id: str(fd, "client_id"),
    project_id: str(fd, "project_id"),
    issue_date: date(fd, "issue_date") ?? todayISO(),
    due_date: date(fd, "due_date") ?? todayISO(),
    discount: num(fd, "discount") ?? 0,
    tax_rate: num(fd, "tax_rate") ?? 0,
    notes: str(fd, "notes"),
    terms: str(fd, "terms"),
    status: str(fd, "status") === "sent" ? "sent" : "draft",
    items,
  });
  const lines = v.items.map((it, i) => ({
    service_id: it.service_id ?? null,
    description: it.description,
    quantity: it.quantity,
    unit_price: it.unit_price,
    amount: lineAmount(it.quantity, it.unit_price),
    sort_order: i,
  }));
  const totals = invoiceTotals(lines, 0, v.tax_rate);
  if (v.discount > totals.subtotal) throw new Error("Discount can't be more than the subtotal");
  const { subtotal, taxAmount: tax_amount, total } = invoiceTotals(lines, v.discount, v.tax_rate);
  return {
    header: {
      client_id: v.client_id,
      project_id: v.project_id,
      issue_date: v.issue_date,
      due_date: v.due_date,
      discount: v.discount,
      tax_rate: v.tax_rate,
      notes: v.notes,
      terms: v.terms,
      status: v.status,
      subtotal,
      tax_amount,
      total,
    },
    lines,
  };
}

/**
 * Create (id = null) or update an invoice and its line items in ONE database
 * transaction (save_invoice), so a failure can never leave an invoice half-saved.
 */
export async function saveInvoice(id: string | null, fd: FormData): Promise<ActionResult<string>> {
  return run<string>("finance.manage", async ({ supabase }) => {
    if (id) uuid.parse(id);
    const { header, lines } = parse(fd);
    const { data: invoiceId, error } = await supabase.rpc("save_invoice", { p_id: id, p_header: header, p_items: lines });
    if (error) throw error;
    const { data: inv } = await supabase.from("invoices").select("number, currency").eq("id", invoiceId).single();
    await logActivity(supabase, {
      entity_type: "invoice",
      entity_id: invoiceId as string,
      action: id ? "updated" : "created",
      summary: `${id ? "Updated" : "Created"} invoice ${inv?.number ?? ""} (${money(header.total, inv?.currency ?? "INR")})`,
    });
    return { ok: true, data: invoiceId as string, message: id ? "Invoice updated" : `Invoice ${inv?.number ?? ""} created` };
  });
}

export async function setInvoiceStatus(id: string, status: "draft" | "sent" | "void") {
  return run("finance.manage", async ({ supabase }) => {
    uuid.parse(id);
    z.enum(["draft", "sent", "void"]).parse(status);
    const { data, error } = await supabase.from("invoices").update({ status }).eq("id", id).select("number").single();
    if (error) throw error;
    await logActivity(supabase, { entity_type: "invoice", entity_id: id, action: "status_changed", summary: `Marked invoice ${data.number} as ${status}` });
    return status === "sent" ? "Marked as sent" : status === "void" ? "Invoice voided" : "Moved back to draft";
  });
}

export async function deleteInvoice(id: string) {
  return run("finance.manage", async ({ supabase }) => {
    uuid.parse(id);
    const { count } = await supabase.from("payments").select("id", { count: "exact", head: true }).eq("invoice_id", id);
    if (count) throw new Error("This invoice has payments recorded. Void it instead of deleting.");
    const { data, error } = await supabase.from("invoices").delete().eq("id", id).select("number").single();
    if (error) throw error;
    await logActivity(supabase, { entity_type: "invoice", entity_id: id, action: "deleted", summary: `Deleted invoice ${data.number}` });
    return "Invoice deleted";
  });
}

export async function duplicateInvoice(id: string) {
  return run<string>("finance.manage", async ({ supabase }) => {
    uuid.parse(id);
    const [{ data: inv, error }, { data: items }, { data: settings }] = await Promise.all([
      supabase.from("invoices").select("*").eq("id", id).single(),
      supabase.from("invoice_items").select("service_id, description, quantity, unit_price, amount").eq("invoice_id", id).order("sort_order"),
      supabase.from("company_settings").select("payment_terms_days").eq("id", 1).single(),
    ]);
    if (error) throw error;
    const today = todayISO();
    const header = {
      client_id: inv.client_id,
      project_id: inv.project_id ?? "",
      issue_date: today,
      due_date: addDays(today, settings?.payment_terms_days ?? 15),
      status: "draft",
      subtotal: inv.subtotal,
      discount: inv.discount,
      tax_rate: inv.tax_rate,
      tax_amount: inv.tax_amount,
      total: inv.total,
      notes: inv.notes,
      terms: inv.terms,
    };
    const { data: newId, error: e2 } = await supabase.rpc("save_invoice", { p_id: null, p_header: header, p_items: items ?? [] });
    if (e2) throw e2;
    const { data: created } = await supabase.from("invoices").select("number").eq("id", newId).single();
    await logActivity(supabase, { entity_type: "invoice", entity_id: newId as string, action: "created", summary: `Duplicated ${inv.number} as ${created?.number}` });
    return { ok: true, data: newId as string, message: `Created draft ${created?.number}` };
  });
}

const paymentSchema = z.object({
  amount: z.number().positive("Enter the amount received"),
  received_on: z.string(),
  method: z.enum(PAYMENT_METHODS.map((m) => m.value) as [string, ...string[]]),
  reference: z.string().max(200).nullable(),
  notes: z.string().max(1000).nullable(),
});

export async function recordInvoicePayment(invoiceId: string, fd: FormData) {
  return run("finance.manage", async ({ supabase }) => {
    uuid.parse(invoiceId);
    const { data: inv, error } = await supabase.from("invoice_summary").select("number, client_id, balance, status, currency").eq("id", invoiceId).single();
    if (error) throw error;
    if (inv.status === "void") throw new Error("Can't record a payment on a void invoice");
    const v = paymentSchema.parse({
      amount: num(fd, "amount"),
      received_on: date(fd, "received_on") ?? todayISO(),
      method: str(fd, "method") ?? "bank_transfer",
      reference: str(fd, "reference"),
      notes: str(fd, "notes"),
    });
    if (v.amount > Number(inv.balance) + 0.01) throw new Error(`That's more than the balance due (${money(inv.balance, inv.currency)})`);
    const { data: pay, error: pErr } = await supabase
      .from("payments")
      .insert({ ...v, source: "invoice", invoice_id: invoiceId, client_id: inv.client_id })
      .select("id")
      .single();
    if (pErr) throw pErr;
    // A draft that gets paid has obviously been sent.
    if (inv.status === "draft") await supabase.from("invoices").update({ status: "sent" }).eq("id", invoiceId);
    await logActivity(supabase, { entity_type: "payment", entity_id: pay.id, action: "created", summary: `Received ${money(v.amount, inv.currency)} for ${inv.number}` });
    return "Payment recorded";
  });
}
