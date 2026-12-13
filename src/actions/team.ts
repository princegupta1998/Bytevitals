"use server";

import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { EMPLOYMENT_TYPES, ROLE_LABEL, ROLES, type Role } from "@/lib/constants";
import { can, canEditMember } from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/server";
import { date, list, num, run, str, uuid } from "./helpers";

const roleEnum = z.enum(ROLES.map((r) => r.value) as [Role, ...Role[]]);

const profileSchema = z.object({
  full_name: z.string().min(1, "Name is required").max(200),
  phone: z.string().max(50).nullable(),
  role: roleEnum,
  department: z.string().max(100).nullable(),
  designation: z.string().max(200).nullable(),
  employment_type: z.enum(EMPLOYMENT_TYPES.map((e) => e.value) as [string, ...string[]]),
  joined_on: z.string().nullable(),
  skills: z.array(z.string().max(50)).max(30),
});

function parseProfile(fd: FormData) {
  return profileSchema.parse({
    full_name: str(fd, "full_name") ?? "",
    phone: str(fd, "phone"),
    role: str(fd, "role") ?? "member",
    department: str(fd, "department"),
    designation: str(fd, "designation"),
    employment_type: str(fd, "employment_type") ?? "full_time",
    joined_on: date(fd, "joined_on"),
    skills: list(fd, "skills"),
  });
}

function needAdmin() {
  const admin = createAdminClient();
  if (!admin) throw new Error("Add SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) to your environment to create logins from here (see README).");
  return admin;
}

async function findUserIdByEmail(admin: NonNullable<ReturnType<typeof createAdminClient>>, email: string) {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (hit) return hit.id;
    if (data.users.length < 200) break;
  }
  return null;
}

/** Creates a login (or links an existing one) and adds the person to the team. */
export async function addMember(fd: FormData) {
  return run("team.manage", async ({ supabase, member }) => {
    const p = parseProfile(fd);
    const email = z.email("Enter a valid email").parse(str(fd, "email")?.toLowerCase());
    const password = str(fd, "password");
    if (!canEditMember(member.role, p.role)) throw new Error("Only founders can add founders or co-founders");

    const admin = needAdmin();
    let userId = await findUserIdByEmail(admin, email);
    if (!userId) {
      if (!password || password.length < 8) throw new Error("Set a temporary password of at least 8 characters");
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: p.full_name } });
      if (error) throw error;
      userId = data.user.id;
    }

    const { error } = await supabase.from("members").insert({ id: userId, email, ...p, status: "active" });
    if (error) throw /duplicate/i.test(error.message) ? new Error("This person is already on the team") : error;

    const salary = num(fd, "monthly_salary");
    if (salary !== null && can(member.role, "salary.view")) {
      await supabase.from("member_compensation").upsert({ member_id: userId, monthly_salary: salary, hourly_cost: Math.round((salary / 176) * 100) / 100 });
    }
    await logActivity(supabase, { entity_type: "member", entity_id: userId, action: "created", summary: `Added ${p.full_name} as ${ROLE_LABEL[p.role]}` });
    return `${p.full_name} added — share their email and temporary password with them`;
  });
}

export async function updateMember(id: string, fd: FormData) {
  return run("team.manage", async ({ supabase, member }) => {
    uuid.parse(id);
    const p = parseProfile(fd);
    const { data: target } = await supabase.from("members").select("role, full_name").eq("id", id).single();
    if (!target) throw new Error("Member not found");
    if (!canEditMember(member.role, target.role) || !canEditMember(member.role, p.role)) throw new Error("Only founders can change founders or co-founders");
    if (id === member.id && p.role !== member.role) throw new Error("You can't change your own role — ask another founder/admin");
    const { error } = await supabase.from("members").update(p).eq("id", id);
    if (error) throw error;
    const changed = target.role !== p.role ? ` (role: ${ROLE_LABEL[target.role as Role]} → ${ROLE_LABEL[p.role]})` : "";
    await logActivity(supabase, { entity_type: "member", entity_id: id, action: "updated", summary: `Updated ${p.full_name}${changed}` });
    return "Profile updated";
  });
}

export async function setMemberStatus(id: string, status: "active" | "inactive") {
  return run("team.manage", async ({ supabase, member }) => {
    uuid.parse(id);
    z.enum(["active", "inactive"]).parse(status);
    if (id === member.id) throw new Error("You can't deactivate yourself");
    const { data: target } = await supabase.from("members").select("role, full_name").eq("id", id).single();
    if (!target || !canEditMember(member.role, target.role)) throw new Error("You can't change this person");
    const { error } = await supabase.from("members").update({ status }).eq("id", id);
    if (error) throw error;
    // Also block / unblock their login when we can.
    const admin = createAdminClient();
    if (admin) await admin.auth.admin.updateUserById(id, { ban_duration: status === "inactive" ? "876000h" : "none" });
    await logActivity(supabase, { entity_type: "member", entity_id: id, action: status === "inactive" ? "deactivated" : "reactivated", summary: `${status === "inactive" ? "Deactivated" : "Reactivated"} ${target.full_name}` });
    return status === "inactive" ? "Access removed" : "Access restored";
  });
}

export async function setCompensation(memberId: string, fd: FormData) {
  return run("salary.view", async ({ supabase }) => {
    uuid.parse(memberId);
    const v = z
      .object({ monthly_salary: z.number().min(0), hourly_cost: z.number().min(0), notes: z.string().max(1000).nullable() })
      .parse({
        monthly_salary: num(fd, "monthly_salary") ?? 0,
        hourly_cost: num(fd, "hourly_cost") ?? Math.round(((num(fd, "monthly_salary") ?? 0) / 176) * 100) / 100,
        notes: str(fd, "notes"),
      });
    const { error } = await supabase.from("member_compensation").upsert({ member_id: memberId, ...v });
    if (error) throw error;
    const { data: m } = await supabase.from("members").select("full_name").eq("id", memberId).single();
    await logActivity(supabase, { entity_type: "member", entity_id: memberId, action: "compensation_updated", summary: `Updated compensation for ${m?.full_name}` });
    return "Compensation saved";
  });
}

export async function resetMemberPassword(memberId: string, fd: FormData) {
  return run("team.manage", async ({ supabase, member }) => {
    uuid.parse(memberId);
    const password = str(fd, "password");
    if (!password || password.length < 8) throw new Error("Password must be at least 8 characters");
    const { data: target } = await supabase.from("members").select("role, full_name").eq("id", memberId).single();
    if (!target || !canEditMember(member.role, target.role)) throw new Error("You can't change this person");
    const admin = needAdmin();
    const { error } = await admin.auth.admin.updateUserById(memberId, { password });
    if (error) throw error;
    await logActivity(supabase, { entity_type: "member", entity_id: memberId, action: "password_reset", summary: `Reset password for ${target.full_name}` });
    return "Password changed — share it securely";
  });
}

/** Any signed-in member can change their own password. */
export async function changeOwnPassword(fd: FormData) {
  return run(null, async ({ supabase }) => {
    const password = str(fd, "password");
    if (!password || password.length < 8) throw new Error("Password must be at least 8 characters");
    if (password !== str(fd, "confirm")) throw new Error("Passwords don't match");
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
    return "Password updated";
  });
}
