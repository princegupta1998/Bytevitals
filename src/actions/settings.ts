"use server";

import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { normalizeUrl } from "@/lib/utils";
import { num, run, str } from "./helpers";

const schema = z.object({
  name: z.string().min(1, "Company name is required").max(200),
  legal_name: z.string().max(300).nullable(),
  tagline: z.string().max(300).nullable(),
  email: z.email("Enter a valid email").nullable(),
  phone: z.string().max(50).nullable(),
  website: z.string().max(500).nullable(),
  address: z.string().max(1000).nullable(),
  gstin: z.string().max(30).nullable(),
  pan: z.string().max(20).nullable(),
  currency: z.string().length(3, "Use a 3-letter currency code like INR or USD"),
  tax_rate: z.number().min(0).max(100),
  invoice_prefix: z.string().max(20),
  next_invoice_number: z.number().int().min(1),
  payment_terms_days: z.number().int().min(0).max(365),
  fy_start_month: z.number().int().min(1).max(12),
  monthly_revenue_target: z.number().min(0),
  monthly_expense_budget: z.number().min(0),
  bank_details: z.string().max(2000).nullable(),
  invoice_notes: z.string().max(2000).nullable(),
});

export async function updateSettings(fd: FormData) {
  return run("settings.manage", async ({ supabase }) => {
    const v = schema.parse({
      name: str(fd, "name") ?? "",
      legal_name: str(fd, "legal_name"),
      tagline: str(fd, "tagline"),
      email: str(fd, "email"),
      phone: str(fd, "phone"),
      website: normalizeUrl(str(fd, "website")),
      address: str(fd, "address"),
      gstin: str(fd, "gstin")?.toUpperCase() ?? null,
      pan: str(fd, "pan")?.toUpperCase() ?? null,
      currency: (str(fd, "currency") ?? "INR").toUpperCase(),
      tax_rate: num(fd, "tax_rate") ?? 18,
      invoice_prefix: str(fd, "invoice_prefix") ?? "",
      next_invoice_number: Math.round(num(fd, "next_invoice_number") ?? 1001),
      payment_terms_days: Math.round(num(fd, "payment_terms_days") ?? 15),
      fy_start_month: Math.round(num(fd, "fy_start_month") ?? 4),
      monthly_revenue_target: num(fd, "monthly_revenue_target") ?? 0,
      monthly_expense_budget: num(fd, "monthly_expense_budget") ?? 0,
      bank_details: str(fd, "bank_details"),
      invoice_notes: str(fd, "invoice_notes"),
    });
    // The next number must not reuse one that already exists for this prefix.
    const { data: used } = await supabase.from("invoices").select("number").like("number", `${v.invoice_prefix.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    const highest = Math.max(0, ...(used ?? []).map((r) => Number(r.number.slice(v.invoice_prefix.length))).filter((n) => Number.isInteger(n)));
    if (v.next_invoice_number <= highest) {
      throw new Error(`Next invoice number must be higher than ${v.invoice_prefix}${highest}, which is already used`);
    }
    const { error } = await supabase.from("company_settings").update(v).eq("id", 1);
    if (error) throw error;
    await logActivity(supabase, { entity_type: "settings", action: "updated", summary: "Updated company settings" });
    return "Settings saved";
  });
}
