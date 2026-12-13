import "server-only";
import { cache } from "react";
import { getSession } from "@/lib/supabase/server";
import { BRAND } from "@/lib/brand";
import type { Client, CompanySettings, MemberLite, Project, Service } from "@/lib/types";

const DEFAULT_SETTINGS: CompanySettings = {
  name: BRAND.name,
  legal_name: null,
  tagline: null,
  email: null,
  phone: null,
  website: null,
  address: null,
  gstin: null,
  pan: null,
  currency: "INR",
  tax_rate: 18,
  invoice_prefix: BRAND.invoicePrefix,
  next_invoice_number: 1001,
  payment_terms_days: 15,
  fy_start_month: 4,
  monthly_revenue_target: 0,
  monthly_expense_budget: 0,
  bank_details: null,
  invoice_notes: null,
};

/** Company settings, cached per request. */
export const getSettings = cache(async (): Promise<CompanySettings> => {
  const { supabase } = await getSession();
  const { data } = await supabase.from("company_settings").select("*").eq("id", 1).maybeSingle();
  if (!data) return DEFAULT_SETTINGS;
  return {
    ...DEFAULT_SETTINGS,
    ...data,
    tax_rate: Number(data.tax_rate),
    monthly_revenue_target: Number(data.monthly_revenue_target),
    monthly_expense_budget: Number(data.monthly_expense_budget),
  };
});

/* Small option lists for form selects, cached per request. */
export const getMemberOptions = cache(async (): Promise<MemberLite[]> => {
  const { supabase } = await getSession();
  const { data } = await supabase.from("members").select("id, full_name").eq("status", "active").order("full_name");
  return data ?? [];
});

export const getClientOptions = cache(async (): Promise<Pick<Client, "id" | "name">[]> => {
  const { supabase } = await getSession();
  const { data } = await supabase.from("clients").select("id, name").order("name");
  return data ?? [];
});

export const getProjectOptions = cache(async (): Promise<Pick<Project, "id" | "name" | "client_id" | "status">[]> => {
  const { supabase } = await getSession();
  const { data } = await supabase.from("projects").select("id, name, client_id, status").order("name");
  return data ?? [];
});

export const getServiceOptions = cache(async (): Promise<Pick<Service, "id" | "name" | "category" | "price" | "billing_type" | "unit">[]> => {
  const { supabase } = await getSession();
  const { data } = await supabase
    .from("services")
    .select("id, name, category, price, billing_type, unit")
    .eq("is_active", true)
    .order("category")
    .order("sort_order");
  return (data ?? []).map((s) => ({ ...s, price: Number(s.price) }));
});

/** Postgres numerics arrive as strings — convert the listed keys to numbers. */
export function nums<T extends Record<string, unknown>>(rows: T[] | null | undefined, keys: (keyof T)[]): T[] {
  return (rows ?? []).map((r) => {
    const out = { ...r };
    for (const k of keys) if (out[k] !== null && out[k] !== undefined) (out as Record<keyof T, unknown>)[k] = Number(out[k]);
    return out;
  });
}
