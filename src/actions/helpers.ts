import "server-only";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { logActivity, type Entity } from "@/lib/activity";
import type { Capability } from "@/lib/permissions";
import { memberForAction } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

/* ------------------------------ FormData readers ------------------------------ */

/** Trimmed string, or null when empty. */
export function str(fd: FormData, key: string): string | null {
  const v = fd.get(key);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length ? t : null;
}

/** Number (commas allowed), or null when empty. Throws on garbage. */
export function num(fd: FormData, key: string): number | null {
  const v = str(fd, key);
  if (v === null) return null;
  const n = Number(v.replace(/,/g, ""));
  if (!Number.isFinite(n)) throw new Error(`${key.replace(/_/g, " ")}: enter a valid number`);
  return n;
}

export function bool(fd: FormData, key: string): boolean {
  const v = fd.get(key);
  return v === "on" || v === "true" || v === "1";
}

/** "a, b, c" → ["a","b","c"]; also accepts one value per line. */
export function list(fd: FormData, key: string): string[] {
  const v = str(fd, key);
  if (!v) return [];
  return Array.from(new Set(v.split(/[,\n]/).map((s) => s.trim()).filter(Boolean)));
}

/** One value per line (commas allowed inside a value) — for things like "what's included". */
export function lines(fd: FormData, key: string): string[] {
  const v = str(fd, key);
  if (!v) return [];
  return Array.from(new Set(v.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)));
}

/** YYYY-MM-DD or null. */
export function date(fd: FormData, key: string): string | null {
  const v = str(fd, key);
  if (!v) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error(`${key.replace(/_/g, " ")}: invalid date`);
  return v;
}

/* ------------------------------ Results ------------------------------ */

export function fail(error: unknown): ActionResult<never> {
  if (error instanceof z.ZodError) {
    const issue = error.issues[0];
    const path = issue?.path?.join(".");
    return { ok: false, error: path ? `${path.replace(/_/g, " ")}: ${issue.message}` : (issue?.message ?? "Invalid input") };
  }
  if (error && typeof error === "object" && "message" in error) {
    const msg = String((error as { message: unknown }).message);
    if (/row-level security|permission denied/i.test(msg)) return { ok: false, error: "You don't have permission to do that" };
    if (/duplicate key/i.test(msg)) return { ok: false, error: "That already exists" };
    if (/violates foreign key constraint/i.test(msg)) return { ok: false, error: "It's still in use elsewhere (e.g. linked invoices), so it can't be removed" };
    return { ok: false, error: msg };
  }
  return { ok: false, error: "Something went wrong" };
}

export const uuid = z.uuid();
export const optionalUuid = z.uuid().nullable();

/* ------------------------------ Action wrapper ------------------------------ */

type Ctx = Awaited<ReturnType<typeof memberForAction>>;

/**
 * Runs an action body with: permission check, error → toast message,
 * and a full revalidate afterwards so every page shows fresh numbers.
 */
export async function run<T = undefined>(
  capability: Capability | null,
  body: (ctx: Ctx) => Promise<ActionResult<T> | string | void>,
): Promise<ActionResult<T>> {
  try {
    const ctx = await memberForAction(capability ?? undefined);
    const result = await body(ctx);
    revalidatePath("/", "layout");
    if (typeof result === "string") return { ok: true, message: result };
    return result ?? { ok: true };
  } catch (e) {
    // Let Next.js redirects bubble up.
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
    return fail(e);
  }
}

/* ------------------------------ Generic CRUD ------------------------------ */

export async function insertRow(
  supabase: SupabaseClient,
  table: string,
  values: Record<string, unknown>,
  log: { entity: Entity; summary: string; meta?: Record<string, unknown> },
): Promise<string> {
  const { data, error } = await supabase.from(table).insert(values).select("id").single();
  if (error) throw error;
  await logActivity(supabase, { entity_type: log.entity, entity_id: data.id, action: "created", summary: log.summary, meta: log.meta });
  return data.id as string;
}

export async function updateRow(
  supabase: SupabaseClient,
  table: string,
  id: string,
  values: Record<string, unknown>,
  log: { entity: Entity; summary: string; action?: string; meta?: Record<string, unknown> },
) {
  uuid.parse(id);
  const { data, error } = await supabase.from(table).update(values).eq("id", id).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("Not found, or you don't have permission to change it");
  await logActivity(supabase, { entity_type: log.entity, entity_id: id, action: log.action ?? "updated", summary: log.summary, meta: log.meta });
}

export async function deleteRow(
  supabase: SupabaseClient,
  table: string,
  id: string,
  log: { entity: Entity; summary: string },
) {
  uuid.parse(id);
  const { data, error } = await supabase.from(table).delete().eq("id", id).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("Not found, or you don't have permission to delete it");
  await logActivity(supabase, { entity_type: log.entity, entity_id: id, action: "deleted", summary: log.summary });
}

/** Reads one column for activity-log summaries. */
export async function nameOf(supabase: SupabaseClient, table: string, id: string, column = "name"): Promise<string> {
  const { data } = await supabase.from(table).select(column).eq("id", id).maybeSingle();
  return (data as Record<string, string> | null)?.[column] ?? "item";
}
