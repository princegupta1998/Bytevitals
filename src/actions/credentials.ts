"use server";

import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import type { ActionResult } from "@/lib/types";
import { normalizeUrl } from "@/lib/utils";
import { fail, optionalUuid, run, str, uuid } from "./helpers";
import { memberForAction } from "@/lib/supabase/server";

const credentialSchema = z.object({
  client_id: optionalUuid,
  project_id: optionalUuid,
  label: z.string().min(1, "Label is required").max(200),
  kind: z.string().min(1).max(100),
  login_url: z.url("Enter a valid login URL").nullable(),
  username: z.string().max(500).nullable(),
  notes: z.string().max(5000).nullable(),
});

function parseCredential(fd: FormData) {
  return credentialSchema.parse({
    client_id: str(fd, "client_id"),
    project_id: str(fd, "project_id"),
    label: str(fd, "label") ?? "",
    kind: str(fd, "kind") ?? "Other",
    login_url: normalizeUrl(str(fd, "login_url")),
    username: str(fd, "username"),
    notes: str(fd, "notes"),
  });
}

// Passwords are read raw (not trimmed) — leading/trailing spaces can be real.
function rawSecret(fd: FormData): string | null {
  const v = fd.get("secret");
  return typeof v === "string" && v.length ? v : null;
}

export async function createCredential(fd: FormData) {
  return run("vault.manage", async ({ supabase }) => {
    const input = parseCredential(fd);
    const secret = rawSecret(fd);
    if (!secret) throw new Error("Password / secret is required");
    const { data, error } = await supabase.from("credentials").insert({ ...input, secret_ciphertext: encryptSecret(secret) }).select("id").single();
    if (error) throw error;
    await logActivity(supabase, { entity_type: "credential", entity_id: data.id, action: "created", summary: `Saved credential “${input.label}”` });
    return "Credential saved (encrypted)";
  });
}

export async function updateCredential(id: string, fd: FormData) {
  return run("vault.manage", async ({ supabase }) => {
    uuid.parse(id);
    const input = parseCredential(fd);
    const secret = rawSecret(fd);
    const patch: Record<string, unknown> = { ...input };
    if (secret) {
      patch.secret_ciphertext = encryptSecret(secret);
      patch.last_rotated_at = new Date().toISOString();
    }
    const { error } = await supabase.from("credentials").update(patch).eq("id", id);
    if (error) throw error;
    await logActivity(supabase, {
      entity_type: "credential",
      entity_id: id,
      action: secret ? "rotated" : "updated",
      summary: secret ? `Changed password for “${input.label}”` : `Updated credential “${input.label}”`,
    });
    return secret ? "Password updated" : "Credential updated";
  });
}

export async function deleteCredential(id: string) {
  return run("vault.manage", async ({ supabase }) => {
    uuid.parse(id);
    const { data: c } = await supabase.from("credentials").select("label").eq("id", id).single();
    const { error } = await supabase.from("credentials").delete().eq("id", id);
    if (error) throw error;
    await logActivity(supabase, { entity_type: "credential", entity_id: id, action: "deleted", summary: `Deleted credential “${c?.label ?? id}”` });
    return "Credential deleted";
  });
}

/** Decrypts one secret on demand and records who viewed it. */
export async function revealCredential(id: string): Promise<ActionResult<string>> {
  try {
    uuid.parse(id);
    const { supabase } = await memberForAction();
    const { data, error } = await supabase.from("credentials").select("label, secret_ciphertext").eq("id", id).single();
    if (error) throw error;
    const secret = decryptSecret(data.secret_ciphertext);
    await logActivity(supabase, { entity_type: "credential", entity_id: id, action: "revealed", summary: `Viewed password for “${data.label}”` });
    return { ok: true, data: secret };
  } catch (e) {
    return fail(e);
  }
}

const shareSchema = z.object({
  shared_with: z.string().min(1, "Who did you share it with?").max(200),
  contact: z.string().max(200).nullable(),
  channel: z.string().max(100).nullable(),
  purpose: z.string().max(1000).nullable(),
});

export async function shareCredential(credentialId: string, fd: FormData) {
  return run(null, async ({ supabase }) => {
    uuid.parse(credentialId);
    const input = shareSchema.parse({ shared_with: str(fd, "shared_with") ?? "", contact: str(fd, "contact"), channel: str(fd, "channel"), purpose: str(fd, "purpose") });
    const { data: c } = await supabase.from("credentials").select("label").eq("id", credentialId).single();
    const { data, error } = await supabase.from("credential_shares").insert({ ...input, credential_id: credentialId }).select("id").single();
    if (error) throw error;
    await logActivity(supabase, {
      entity_type: "share",
      entity_id: data.id,
      action: "shared",
      summary: `Shared “${c?.label ?? "credential"}” with ${input.shared_with}${input.channel ? ` via ${input.channel}` : ""}`,
    });
    return "Share recorded";
  });
}

export async function revokeShare(id: string) {
  return run(null, async ({ supabase }) => {
    uuid.parse(id);
    const { data: s, error } = await supabase.from("credential_shares").update({ revoked_at: new Date().toISOString() }).eq("id", id).select("shared_with").single();
    if (error) throw error;
    await logActivity(supabase, { entity_type: "share", entity_id: id, action: "revoked", summary: `Marked access revoked for ${s.shared_with}` });
    return "Marked as revoked — remember to change the password";
  });
}

export async function deleteShare(id: string) {
  return run("vault.manage", async ({ supabase }) => {
    uuid.parse(id);
    const { error } = await supabase.from("credential_shares").delete().eq("id", id);
    if (error) throw error;
    return "Share record deleted";
  });
}
