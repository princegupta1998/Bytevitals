"use server";

import { z } from "zod";
import { CYCLE_MONTHS } from "@/lib/constants";
import { addMonths, money, normalizeUrl, todayISO } from "@/lib/utils";
import { date, deleteRow, insertRow, nameOf, num, optionalUuid, run, str, updateRow, uuid } from "./helpers";

const schema = z.object({
  name: z.string().min(1, "Tool name is required").max(200),
  vendor: z.string().max(200).nullable(),
  category: z.string().min(1).max(100),
  cost: z.number().min(0),
  billing_cycle: z.enum(["monthly", "quarterly", "yearly"]),
  next_renewal: z.string().nullable(),
  seats: z.number().int().min(0),
  owner_id: optionalUuid,
  url: z.string().max(500).nullable(),
  status: z.enum(["active", "paused", "cancelled"]),
  notes: z.string().max(2000).nullable(),
});

function parse(fd: FormData) {
  return schema.parse({
    name: str(fd, "name") ?? "",
    vendor: str(fd, "vendor"),
    category: str(fd, "category") ?? "Other",
    cost: num(fd, "cost") ?? 0,
    billing_cycle: str(fd, "billing_cycle") ?? "monthly",
    next_renewal: date(fd, "next_renewal"),
    seats: Math.round(num(fd, "seats") ?? 1),
    owner_id: str(fd, "owner_id"),
    url: normalizeUrl(str(fd, "url")),
    status: str(fd, "status") ?? "active",
    notes: str(fd, "notes"),
  });
}

export async function createSubscription(fd: FormData) {
  return run("subscriptions.view", async ({ supabase }) => {
    const v = parse(fd);
    await insertRow(supabase, "subscriptions", v, { entity: "subscription", summary: `Added subscription “${v.name}”` });
    return "Subscription added";
  });
}

export async function updateSubscription(id: string, fd: FormData) {
  return run("subscriptions.view", async ({ supabase }) => {
    const v = parse(fd);
    await updateRow(supabase, "subscriptions", id, v, { entity: "subscription", summary: `Updated subscription “${v.name}”` });
    return "Subscription updated";
  });
}

export async function deleteSubscription(id: string) {
  return run("subscriptions.view", async ({ supabase }) => {
    const name = await nameOf(supabase, "subscriptions", id);
    await deleteRow(supabase, "subscriptions", id, { entity: "subscription", summary: `Deleted subscription “${name}”` });
    return "Subscription deleted";
  });
}

/** Books the renewal as an approved expense and moves the next renewal date forward one cycle. */
export async function logRenewal(id: string) {
  return run("finance.manage", async ({ supabase, member }) => {
    uuid.parse(id);
    const { data: s, error } = await supabase.from("subscriptions").select("*").eq("id", id).single();
    if (error) throw error;
    const today = todayISO();
    const on = s.next_renewal && s.next_renewal <= today ? s.next_renewal : today;
    await insertRow(
      supabase,
      "expenses",
      {
        category: "Software & Subscriptions",
        description: `${s.name} — ${s.billing_cycle} renewal`,
        vendor: s.vendor ?? s.name,
        amount: s.cost,
        spent_on: on,
        payment_method: "Card",
        is_recurring: true,
        status: "approved",
        submitted_by: member.id,
        approved_by: member.id,
        approved_at: new Date().toISOString(),
      },
      { entity: "expense", summary: `Logged ${s.name} renewal (${money(s.cost)})` },
    );
    const next = addMonths(s.next_renewal ?? today, CYCLE_MONTHS[s.billing_cycle] ?? 1);
    await supabase.from("subscriptions").update({ next_renewal: next }).eq("id", id);
    return `Expense logged — next renewal ${next}`;
  });
}
