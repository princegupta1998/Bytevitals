import type { Role } from "@/lib/constants";

/**
 * What each role can do in the app. This mirrors the RLS policies in
 * supabase/schema.sql — the database is the real gate, this map just
 * hides buttons and pages people can't use anyway.
 */
const OWNERS: Role[] = ["founder", "co_founder", "admin"];
const MANAGE: Role[] = [...OWNERS, "manager"];
const FINANCE: Role[] = [...OWNERS, "accountant"];
const EVERYONE: Role[] = [...OWNERS, "manager", "accountant", "member"];

export const CAPABILITIES = {
  "dashboard.company": [...OWNERS, "accountant", "manager"],
  "crm.view": EVERYONE,
  "crm.manage": MANAGE,
  "projects.manage": MANAGE,
  "catalog.manage": MANAGE,
  "products.manage": MANAGE,
  "invoices.view": [...FINANCE, "manager"],
  "finance.manage": FINANCE,
  "finance.view": FINANCE,
  "expenses.approve": FINANCE,
  "subscriptions.view": [...MANAGE, "accountant"],
  "payroll.manage": FINANCE,
  "salary.view": FINANCE,
  "team.manage": OWNERS,
  "time.viewAll": [...MANAGE, "accountant"],
  "vault.manage": MANAGE,
  "activity.viewAll": OWNERS,
  "reports.view": FINANCE,
  "settings.manage": OWNERS,
} as const satisfies Record<string, readonly Role[]>;

export type Capability = keyof typeof CAPABILITIES;

export function can(role: Role | null | undefined, capability: Capability): boolean {
  if (!role) return false;
  return (CAPABILITIES[capability] as readonly Role[]).includes(role);
}

/** Founders/co-founders can only be edited by founders/co-founders. */
export function canEditMember(actor: Role, target: Role): boolean {
  if (!can(actor, "team.manage")) return false;
  if (target === "founder" || target === "co_founder") return actor === "founder" || actor === "co_founder";
  return true;
}
