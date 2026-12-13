"use server";

import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { PAYMENT_METHODS } from "@/lib/constants";
import type { ActionResult } from "@/lib/types";
import { money, round2, todayISO } from "@/lib/utils";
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
    amount: round2(it.quantity * it.unit_price),
    sort_order: i,
  }));
  const subtotal = round2(lines.reduce((a, l) => a + l.amount, 0));
  if (v.discount > subtotal) throw new Error("Discount can't be more than the subtotal");
  const taxable = subtotal - v.discount;
  const tax_amount = round2((taxable * v.tax_rate) / 100);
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
      total: round2(taxable + tax_amount),
    },
    lines,
  };
}

/** Create (id = null) or update an invoice and its line items. Returns the invoice id. */
export async function saveInvoice(id: string | null, fd: FormData): Promise<ActionResult<string>> {
  return run<string>("finance.manage", async ({ supabase }) => {
    const { header, lines } = parse(fd);
    const { data: settings } = await supabase.from("company_settings").select("currency").eq("id", 1).single();

    let invoiceId = id;
    let number: string;
    if (!invoiceId) {
      const { data: n, error: nErr } = await supabase.rpc("next_invoice_number");
      if (nErr) throw nErr;
      number = n as string;
      const { data, error } = await supabase
        .from("invoices")
        .insert({ ...header, number, currency: settings?.currency ?? "INR" })
        .select("id")
        .single();
      if (error) throw error;
      invoiceId = data.id as string;
    } else {
      uuid.parse(invoiceId);
      const { data: existing } = await supabase.from("invoices").select("number, status").eq("id", invoiceId).single();
      if (!existing) throw new Error("Invoice not found");
      if (existing.status === "void") throw new Error("Void invoices can't be edited");
      number = existing.number;
      const { error } = await supabase.from("invoices").update(header).eq("id", invoiceId);
      if (error) throw error;
      const { error: delErr } = await supabase.from("invoice_items").delete().eq("invoice_id", invoiceId);
      if (delErr) throw delErr;
    }

    const { error: itemsErr } = await supabase.from("invoice_items").insert(lines.map((l) => ({ ...l, invoice_id: invoiceId })));
    if (itemsErr) throw itemsErr;

    await logActivity(supabase, {
      entity_type: "invoice",
      entity_id: invoiceId,
      action: id ? "updated" : "created",
      summary: `${id ? "Updated" : "Created"} invoice ${number} (${money(header.total, settings?.currency ?? "INR")})`,
    });
    return { ok: true, data: invoiceId, message: id ? "Invoice updated" : `Invoice ${number} created` };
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
    const [{ data: inv, error }, { data: items }] = await Promise.all([
      supabase.from("invoices").select("*").eq("id", id).single(),
      supabase.from("invoice_items").select("service_id, description, quantity, unit_price, amount, sort_order").eq("invoice_id", id),
    ]);
    if (error) throw error;
    const { data: settings } = await supabase.from("company_settings").select("payment_terms_days").eq("id", 1).single();
    const { data: number, error: nErr } = await supabase.rpc("next_invoice_number");
    if (nErr) throw nErr;
    const today = todayISO();
    const due = new Date(`${today}T00:00:00Z`);
    due.setUTCDate(due.getUTCDate() + (settings?.payment_terms_days ?? 15));
    const { data: created, error: insErr } = await supabase
      .from("invoices")
      .insert({
        number,
        client_id: inv.client_id,
        project_id: inv.project_id,
        issue_date: today,
        due_date: due.toISOString().slice(0, 10),
        status: "draft",
        subtotal: inv.subtotal,
        discount: inv.discount,
        tax_rate: inv.tax_rate,
        tax_amount: inv.tax_amount,
        total: inv.total,
        currency: inv.currency,
        notes: inv.notes,
        terms: inv.terms,
      })
      .select("id")
      .single();
    if (insErr) throw insErr;
    if (items?.length) await supabase.from("invoice_items").insert(items.map((i) => ({ ...i, invoice_id: created.id })));
    await logActivity(supabase, { entity_type: "invoice", entity_id: created.id, action: "created", summary: `Duplicated ${inv.number} as ${number}` });
    return { ok: true, data: created.id as string, message: `Created draft ${number}` };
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
