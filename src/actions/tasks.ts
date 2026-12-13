"use server";

import { z } from "zod";
import { PRIORITIES, TASK_STATUSES, TASK_STATUS_LABEL, type TaskStatus } from "@/lib/constants";
import { parseDuration } from "@/lib/utils";
import { date, deleteRow, insertRow, nameOf, optionalUuid, run, str, updateRow } from "./helpers";

const enumOf = (opts: readonly { value: string }[]) => z.enum(opts.map((o) => o.value) as [string, ...string[]]);

const schema = z.object({
  title: z.string().min(1, "Task title is required").max(300),
  project_id: optionalUuid,
  assignee_id: optionalUuid,
  status: enumOf(TASK_STATUSES),
  priority: enumOf(PRIORITIES),
  due_date: z.string().nullable(),
  estimated_minutes: z.number().int().min(0).nullable(),
  description: z.string().max(10000).nullable(),
});

function parse(fd: FormData) {
  const est = str(fd, "estimate");
  const minutes = est ? parseDuration(est) : null;
  if (est && minutes === null) throw new Error("Estimate: use a format like 2h, 1h 30m or 90");
  return schema.parse({
    title: str(fd, "title") ?? "",
    project_id: str(fd, "project_id"),
    assignee_id: str(fd, "assignee_id"),
    status: str(fd, "status") ?? "todo",
    priority: str(fd, "priority") ?? "medium",
    due_date: date(fd, "due_date"),
    estimated_minutes: minutes,
    description: str(fd, "description"),
  });
}

export async function createTask(fd: FormData) {
  return run(null, async ({ supabase }) => {
    const v = parse(fd);
    await insertRow(supabase, "tasks", v, { entity: "task", summary: `Created task “${v.title}”` });
    return "Task created";
  });
}

export async function updateTask(id: string, fd: FormData) {
  return run(null, async ({ supabase }) => {
    const v = parse(fd);
    await updateRow(supabase, "tasks", id, v, { entity: "task", summary: `Updated task “${v.title}”` });
    return "Task updated";
  });
}

export async function setTaskStatus(id: string, status: string) {
  return run(null, async ({ supabase }) => {
    const s = enumOf(TASK_STATUSES).parse(status) as TaskStatus;
    const title = await nameOf(supabase, "tasks", id, "title");
    await updateRow(supabase, "tasks", id, { status: s }, { entity: "task", action: "status_changed", summary: `Marked “${title}” as ${TASK_STATUS_LABEL[s]}` });
    return `Marked as ${TASK_STATUS_LABEL[s]}`;
  });
}

export async function deleteTask(id: string) {
  return run(null, async ({ supabase }) => {
    const title = await nameOf(supabase, "tasks", id, "title");
    await deleteRow(supabase, "tasks", id, { entity: "task", summary: `Deleted task “${title}”` });
    return "Task deleted";
  });
}
