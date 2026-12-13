"use server";

import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { PRIORITIES, PROJECT_BILLING, PROJECT_STATUSES } from "@/lib/constants";
import { date, deleteRow, insertRow, list, nameOf, num, optionalUuid, run, str, updateRow, uuid } from "./helpers";

const enumOf = (opts: readonly { value: string }[]) => z.enum(opts.map((o) => o.value) as [string, ...string[]]);

const schema = z
  .object({
    name: z.string().min(1, "Project name is required").max(300),
    client_id: optionalUuid,
    service_id: optionalUuid,
    status: enumOf(PROJECT_STATUSES),
    billing_type: enumOf(PROJECT_BILLING),
    budget: z.number().min(0),
    priority: enumOf(PRIORITIES),
    start_date: z.string().nullable(),
    due_date: z.string().nullable(),
    manager_id: optionalUuid,
    progress: z.number().int().min(0).max(100),
    description: z.string().max(5000).nullable(),
    tags: z.array(z.string().max(50)).max(20),
  })
  .refine((v) => !v.start_date || !v.due_date || v.due_date >= v.start_date, { message: "Due date must be after the start date", path: ["due_date"] });

function parse(fd: FormData) {
  return schema.parse({
    name: str(fd, "name") ?? "",
    client_id: str(fd, "client_id"),
    service_id: str(fd, "service_id"),
    status: str(fd, "status") ?? "planning",
    billing_type: str(fd, "billing_type") ?? "fixed",
    budget: num(fd, "budget") ?? 0,
    priority: str(fd, "priority") ?? "medium",
    start_date: date(fd, "start_date"),
    due_date: date(fd, "due_date"),
    manager_id: str(fd, "manager_id"),
    progress: Math.round(num(fd, "progress") ?? 0),
    description: str(fd, "description"),
    tags: list(fd, "tags"),
  });
}

export async function createProject(fd: FormData) {
  return run<string>("projects.manage", async ({ supabase }) => {
    const v = parse(fd);
    const id = await insertRow(supabase, "projects", v, { entity: "project", summary: `Created project “${v.name}”` });
    if (v.manager_id) await supabase.from("project_members").insert({ project_id: id, member_id: v.manager_id });
    return { ok: true, data: id, message: "Project created" };
  });
}

export async function updateProject(id: string, fd: FormData) {
  return run("projects.manage", async ({ supabase }) => {
    const v = parse(fd);
    await updateRow(supabase, "projects", id, v, { entity: "project", summary: `Updated project “${v.name}”` });
    if (v.manager_id) await supabase.from("project_members").upsert({ project_id: id, member_id: v.manager_id }, { ignoreDuplicates: true });
    return "Project updated";
  });
}

export async function setProjectStatus(id: string, status: string) {
  return run("projects.manage", async ({ supabase }) => {
    enumOf(PROJECT_STATUSES).parse(status);
    const name = await nameOf(supabase, "projects", id);
    await updateRow(supabase, "projects", id, { status }, { entity: "project", action: "status_changed", summary: `Moved “${name}” to ${status.replace("_", " ")}` });
  });
}

export async function deleteProject(id: string) {
  return run("projects.manage", async ({ supabase }) => {
    const name = await nameOf(supabase, "projects", id);
    await deleteRow(supabase, "projects", id, { entity: "project", summary: `Deleted project “${name}”` });
    return "Project deleted";
  });
}

export async function addProjectMember(projectId: string, fd: FormData) {
  return run("projects.manage", async ({ supabase }) => {
    uuid.parse(projectId);
    const memberId = uuid.parse(str(fd, "member_id"));
    const { error } = await supabase.from("project_members").upsert({ project_id: projectId, member_id: memberId }, { ignoreDuplicates: true });
    if (error) throw error;
    const [p, m] = await Promise.all([nameOf(supabase, "projects", projectId), nameOf(supabase, "members", memberId, "full_name")]);
    await logActivity(supabase, { entity_type: "project", entity_id: projectId, action: "member_added", summary: `Added ${m} to “${p}”` });
    return "Added to the project";
  });
}

export async function removeProjectMember(projectId: string, memberId: string) {
  return run("projects.manage", async ({ supabase }) => {
    uuid.parse(projectId);
    uuid.parse(memberId);
    const { error } = await supabase.from("project_members").delete().eq("project_id", projectId).eq("member_id", memberId);
    if (error) throw error;
    return "Removed from the project";
  });
}
