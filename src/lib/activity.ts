import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Entity =
  | "client" | "lead" | "project" | "task" | "time_entry" | "service" | "product"
  | "invoice" | "payment" | "expense" | "subscription" | "payroll" | "member"
  | "credential" | "share" | "settings" | "export";

/** Append to the audit trail. Never throws — logging must not break the real action. */
export async function logActivity(
  supabase: SupabaseClient,
  entry: { entity_type: Entity; entity_id?: string | null; action: string; summary: string; meta?: Record<string, unknown> },
) {
  const { error } = await supabase.from("activity_log").insert({
    entity_type: entry.entity_type,
    entity_id: entry.entity_id ?? null,
    action: entry.action,
    summary: entry.summary,
    meta: entry.meta ?? {},
  });
  if (error) console.error("activity_log insert failed:", error.message);
}
