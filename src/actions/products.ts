"use server";

import { z } from "zod";
import { PRICING_MODELS, PRODUCT_STATUSES } from "@/lib/constants";
import { normalizeUrl } from "@/lib/utils";
import { date, deleteRow, insertRow, list, nameOf, num, optionalUuid, run, str, updateRow } from "./helpers";

const enumOf = (opts: readonly { value: string }[]) => z.enum(opts.map((o) => o.value) as [string, ...string[]]);

const schema = z.object({
  name: z.string().min(1, "Product name is required").max(200),
  type: z.string().min(1).max(100),
  status: enumOf(PRODUCT_STATUSES),
  tagline: z.string().max(300).nullable(),
  description: z.string().max(5000).nullable(),
  url: z.string().max(500).nullable(),
  repo_url: z.string().max(500).nullable(),
  tech_stack: z.array(z.string().max(50)).max(30),
  pricing_model: enumOf(PRICING_MODELS),
  price: z.number().min(0),
  active_users: z.number().int().min(0),
  mrr: z.number().min(0),
  owner_id: optionalUuid,
  launched_on: z.string().nullable(),
});

function parse(fd: FormData) {
  return schema.parse({
    name: str(fd, "name") ?? "",
    type: str(fd, "type") ?? "Other",
    status: str(fd, "status") ?? "idea",
    tagline: str(fd, "tagline"),
    description: str(fd, "description"),
    url: normalizeUrl(str(fd, "url")),
    repo_url: normalizeUrl(str(fd, "repo_url")),
    tech_stack: list(fd, "tech_stack"),
    pricing_model: str(fd, "pricing_model") ?? "subscription",
    price: num(fd, "price") ?? 0,
    active_users: Math.round(num(fd, "active_users") ?? 0),
    mrr: num(fd, "mrr") ?? 0,
    owner_id: str(fd, "owner_id"),
    launched_on: date(fd, "launched_on"),
  });
}

export async function createProduct(fd: FormData) {
  return run("products.manage", async ({ supabase }) => {
    const v = parse(fd);
    await insertRow(supabase, "products", v, { entity: "product", summary: `Added product “${v.name}”` });
    return "Product added";
  });
}

export async function updateProduct(id: string, fd: FormData) {
  return run("products.manage", async ({ supabase }) => {
    const v = parse(fd);
    await updateRow(supabase, "products", id, v, { entity: "product", summary: `Updated product “${v.name}”` });
    return "Product updated";
  });
}

export async function setProductStatus(id: string, status: string) {
  return run("products.manage", async ({ supabase }) => {
    enumOf(PRODUCT_STATUSES).parse(status);
    const name = await nameOf(supabase, "products", id);
    await updateRow(supabase, "products", id, { status }, { entity: "product", action: "status_changed", summary: `Moved “${name}” to ${status}` });
  });
}

export async function deleteProduct(id: string) {
  return run("products.manage", async ({ supabase }) => {
    const name = await nameOf(supabase, "products", id);
    await deleteRow(supabase, "products", id, { entity: "product", summary: `Deleted product “${name}”` });
    return "Product deleted";
  });
}
