"use server";

import { z } from "zod";
import { can } from "@/lib/permissions";
import { formatMinutes, parseDuration, todayISO } from "@/lib/utils";
import { bool, date, deleteRow, insertRow, optionalUuid, run, str } from "./helpers";

const schema = z.object({
  member_id: z.uuid(),
  project_id: optionalUuid,
  task_id: optionalUuid,
  work_date: z.string(),
  minutes: z.number().int().min(1, "Enter time spent").max(1440, "Max 24h per entry"),
  billable: z.boolean(),
  note: z.string().max(1000).nullable(),
});

export async function logTime(fd: FormData) {
  return run(null, async ({ supabase, member }) => {
    const raw = str(fd, "duration") ?? "";
    const minutes = parseDuration(raw);
    if (minutes === null) throw new Error("Time: use a format like 2h, 1h 30m, 1:30 or 90");
    const forMember = str(fd, "member_id");
    if (forMember && forMember !== member.id && !can(member.role, "projects.manage")) throw new Error("You can only log your own time");
    let projectId = str(fd, "project_id");
    const taskId = str(fd, "task_id");
    if (taskId && !projectId) {
      const { data } = await supabase.from("tasks").select("project_id").eq("id", taskId).maybeSingle();
      projectId = data?.project_id ?? null;
    }
    const v = schema.parse({
      member_id: forMember ?? member.id,
      project_id: projectId,
      task_id: taskId,
      work_date: date(fd, "work_date") ?? todayISO(),
      minutes,
      billable: fd.has("billable_present") ? bool(fd, "billable") : true,
      note: str(fd, "note"),
    });
    await insertRow(supabase, "time_entries", v, { entity: "time_entry", summary: `Logged ${formatMinutes(v.minutes)}${v.note ? ` — ${v.note}` : ""}` });
    return `Logged ${formatMinutes(v.minutes)}`;
  });
}

export async function deleteTimeEntry(id: string) {
  return run(null, async ({ supabase }) => {
    await deleteRow(supabase, "time_entries", id, { entity: "time_entry", summary: "Deleted a time entry" });
    return "Entry deleted";
  });
}
