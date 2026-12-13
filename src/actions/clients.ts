"use server";

import { z } from "zod";
import { CLIENT_STATUSES } from "@/lib/constants";
import { normalizeUrl } from "@/lib/utils";
import { deleteRow, insertRow, list, nameOf, optionalUuid, run, str, updateRow } from "./helpers";

const schema = z.object({
  name: z.string().min(1, "Client / company name is required").max(200),
  contact_name: z.string().max(200).nullable(),
  email: z.email("Enter a valid email").nullable(),
  phone: z.string().max(50).nullable(),
  website: z.string().max(500).nullable(),
  industry: z.string().max(100).nullable(),
  city: z.string().max(100).nullable(),
  country: z.string().max(100).nullable(),
  address: z.string().max(1000).nullable(),
  gstin: z.string().max(30).nullable(),
  source: z.string().max(100).nullable(),
  status: z.enum(CLIENT_STATUSES.map((s) => s.value) as [string, ...string[]]),
  account_manager_id: optionalUuid,
  tags: z.array(z.string().max(50)).max(20),
  notes: z.string().max(5000).nullable(),
});

function parse(fd: FormData) {
  return schema.parse({
    name: str(fd, "name") ?? "",
    contact_name: str(fd, "contact_name"),
    email: str(fd, "email"),
    phone: str(fd, "phone"),
    website: normalizeUrl(str(fd, "website")),
    industry: str(fd, "industry"),
    city: str(fd, "city"),
    country: str(fd, "country"),
    address: str(fd, "address"),
    gstin: str(fd, "gstin")?.toUpperCase() ?? null,
    source: str(fd, "source"),
    status: str(fd, "status") ?? "active",
    account_manager_id: str(fd, "account_manager_id"),
    tags: list(fd, "tags"),
    notes: str(fd, "notes"),
  });
}

export async function createClientRecord(fd: FormData) {
  return run("crm.manage", async ({ supabase }) => {
    const v = parse(fd);
    await insertRow(supabase, "clients", v, { entity: "client", summary: `Added client “${v.name}”` });
    return "Client added";
  });
}

export async function updateClientRecord(id: string, fd: FormData) {
  return run("crm.manage", async ({ supabase }) => {
    const v = parse(fd);
    await updateRow(supabase, "clients", id, v, { entity: "client", summary: `Updated client “${v.name}”` });
    return "Client updated";
  });
}

export async function setClientStatus(id: string, status: string) {
  return run("crm.manage", async ({ supabase }) => {
    z.enum(CLIENT_STATUSES.map((s) => s.value) as [string, ...string[]]).parse(status);
    const name = await nameOf(supabase, "clients", id);
    await updateRow(supabase, "clients", id, { status }, { entity: "client", action: "status_changed", summary: `Marked “${name}” as ${status}` });
  });
}

export async function deleteClientRecord(id: string) {
  return run("crm.manage", async ({ supabase }) => {
    const name = await nameOf(supabase, "clients", id);
    await deleteRow(supabase, "clients", id, { entity: "client", summary: `Deleted client “${name}”` });
    return "Client deleted";
  });
}
