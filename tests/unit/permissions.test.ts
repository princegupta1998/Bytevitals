import { describe, expect, it } from "vitest";
import { ROLES, type Role } from "@/lib/constants";
import { CAPABILITIES, can, canEditMember, type Capability } from "@/lib/permissions";

const all = ROLES.map((r) => r.value) as Role[];
const allowed = (cap: Capability) => all.filter((r) => can(r, cap));

describe("role → capability matrix (must match the database RLS)", () => {
  it("only founders, co-founders and admins manage the team and settings", () => {
    expect(allowed("team.manage")).toEqual(["founder", "co_founder", "admin"]);
    expect(allowed("settings.manage")).toEqual(["founder", "co_founder", "admin"]);
  });
  it("finance (money, payroll, salaries, reports) = owners + accountant", () => {
    for (const cap of ["finance.manage", "payroll.manage", "salary.view", "reports.view", "expenses.approve"] as Capability[]) {
      expect(allowed(cap)).toEqual(["founder", "co_founder", "admin", "accountant"]);
    }
  });
  it("managers run CRM and delivery but never see money or salaries", () => {
    expect(can("manager", "crm.manage")).toBe(true);
    expect(can("manager", "projects.manage")).toBe(true);
    expect(can("manager", "invoices.view")).toBe(true);
    expect(can("manager", "finance.view")).toBe(false);
    expect(can("manager", "salary.view")).toBe(false);
    expect(can("manager", "payroll.manage")).toBe(false);
  });
  it("team members get only the basics", () => {
    const memberCaps = (Object.keys(CAPABILITIES) as Capability[]).filter((c) => can("member", c));
    expect(memberCaps.sort()).toEqual(["crm.view"]);
  });
  it("no role → no access", () => expect(can(null, "crm.view")).toBe(false));
});

describe("who can edit whom", () => {
  it("founders can edit anyone", () => {
    for (const t of all) expect(canEditMember("founder", t)).toBe(true);
  });
  it("admins can't edit founders or co-founders", () => {
    expect(canEditMember("admin", "founder")).toBe(false);
    expect(canEditMember("admin", "co_founder")).toBe(false);
    expect(canEditMember("admin", "manager")).toBe(true);
  });
  it("managers and below can't edit anyone", () => {
    for (const actor of ["manager", "accountant", "member"] as Role[]) for (const t of all) expect(canEditMember(actor, t)).toBe(false);
  });
});
