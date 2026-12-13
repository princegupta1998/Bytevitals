"use server";

import { z } from "zod";
import { BILLING_TYPES } from "@/lib/constants";
import { bool, deleteRow, insertRow, lines, nameOf, num, run, str, updateRow } from "./helpers";

const schema = z.object({
  category: z.string().min(1, "Choose a category").max(100),
  name: z.string().min(1, "Name is required").max(200),
  description: z.string().max(2000).nullable(),
  billing_type: z.enum(BILLING_TYPES.map((b) => b.value) as [string, ...string[]]),
  price: z.number().min(0),
  unit: z.string().max(50).nullable(),
  cost_estimate: z.number().min(0),
  delivery_days: z.number().int().min(0).nullable(),
  features: z.array(z.string().max(200)).max(30),
  is_active: z.boolean(),
  sort_order: z.number().int(),
});

function parse(fd: FormData) {
  return schema.parse({
    category: str(fd, "category") ?? "",
    name: str(fd, "name") ?? "",
    description: str(fd, "description"),
    billing_type: str(fd, "billing_type") ?? "one_time",
    price: num(fd, "price") ?? 0,
    unit: str(fd, "unit"),
    cost_estimate: num(fd, "cost_estimate") ?? 0,
    delivery_days: num(fd, "delivery_days"),
    features: lines(fd, "features"),
    is_active: fd.has("is_active_present") ? bool(fd, "is_active") : true,
    sort_order: num(fd, "sort_order") ?? 0,
  });
}

export async function createService(fd: FormData) {
  return run("catalog.manage", async ({ supabase }) => {
    const v = parse(fd);
    await insertRow(supabase, "services", v, { entity: "service", summary: `Added service “${v.name}”` });
    return "Service added";
  });
}

export async function updateService(id: string, fd: FormData) {
  return run("catalog.manage", async ({ supabase }) => {
    const v = parse(fd);
    await updateRow(supabase, "services", id, v, { entity: "service", summary: `Updated service “${v.name}”` });
    return "Service updated";
  });
}

export async function toggleService(id: string, active: boolean) {
  return run("catalog.manage", async ({ supabase }) => {
    const name = await nameOf(supabase, "services", id);
    await updateRow(supabase, "services", id, { is_active: active }, { entity: "service", summary: `${active ? "Activated" : "Archived"} service “${name}”` });
    return active ? "Service is live again" : "Service archived";
  });
}

export async function deleteService(id: string) {
  return run("catalog.manage", async ({ supabase }) => {
    const name = await nameOf(supabase, "services", id);
    await deleteRow(supabase, "services", id, { entity: "service", summary: `Deleted service “${name}”` });
    return "Service deleted";
  });
}
