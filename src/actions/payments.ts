"use server";

import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { PAYMENT_METHODS } from "@/lib/constants";
import { money, todayISO } from "@/lib/utils";
import { date, num, optionalUuid, run, str, uuid } from "./helpers";

const schema = z.object({
  source: z.enum(["product", "other"]),
  product_id: optionalUuid,
  client_id: optionalUuid,
  amount: z.number().positive("Enter an amount"),
  received_on: z.string(),
  method: z.enum(PAYMENT_METHODS.map((m) => m.value) as [string, ...string[]]),
  reference: z.string().max(200).nullable(),
  notes: z.string().max(1000).nullable(),
});

/** Non-invoice income: product sales/payouts, grants, interest, refunds… */
export async function recordIncome(fd: FormData) {
  return run("finance.manage", async ({ supabase }) => {
    const v = schema.parse({
      source: str(fd, "source") === "product" ? "product" : "other",
      product_id: str(fd, "product_id"),
      client_id: str(fd, "client_id"),
      amount: num(fd, "amount"),
      received_on: date(fd, "received_on") ?? todayISO(),
      method: str(fd, "method") ?? "bank_transfer",
      reference: str(fd, "reference"),
      notes: str(fd, "notes"),
    });
    if (v.source === "product" && !v.product_id) throw new Error("Choose which product this income is from");
    const { data, error } = await supabase.from("payments").insert(v).select("id").single();
    if (error) throw error;
    await logActivity(supabase, { entity_type: "payment", entity_id: data.id, action: "created", summary: `Recorded ${v.source} income of ${money(v.amount)}` });
    return "Income recorded";
  });
}

export async function deletePayment(id: string) {
  return run("finance.manage", async ({ supabase }) => {
    uuid.parse(id);
    const { data, error } = await supabase.from("payments").delete().eq("id", id).select("amount").single();
    if (error) throw error;
    await logActivity(supabase, { entity_type: "payment", entity_id: id, action: "deleted", summary: `Deleted a payment of ${money(data.amount)}` });
    return "Payment deleted";
  });
}
