import { AreaField, DateField, FormGrid, SelectField, TextField } from "@/components/fields";
import { PRIORITIES, TASK_STATUSES } from "@/lib/constants";
import type { MemberLite, Task } from "@/lib/types";
import { formatMinutes } from "@/lib/utils";

export function TaskFields({
  t,
  projects,
  members,
  defaultProjectId,
  defaultAssigneeId,
}: {
  t?: Task;
  projects: { id: string; name: string }[];
  members: MemberLite[];
  defaultProjectId?: string;
  defaultAssigneeId?: string;
}) {
  return (
    <>
      <TextField name="title" label="Task" required defaultValue={t?.title} placeholder="e.g. Build product page template" />
      <FormGrid>
        <SelectField
          name="project_id"
          label="Project"
          options={projects.map((p) => ({ value: p.id, label: p.name }))}
          defaultValue={t?.project_id ?? defaultProjectId}
          placeholder="No project"
        />
        <SelectField
          name="assignee_id"
          label="Assignee"
          options={members.map((m) => ({ value: m.id, label: m.full_name }))}
          defaultValue={t?.assignee_id ?? defaultAssigneeId}
          placeholder="Unassigned"
        />
      </FormGrid>
      <FormGrid cols={2}>
        <SelectField name="status" label="Status" options={TASK_STATUSES} defaultValue={t?.status ?? "todo"} />
        <SelectField name="priority" label="Priority" options={PRIORITIES} defaultValue={t?.priority ?? "medium"} />
        <DateField name="due_date" label="Due date" defaultValue={t?.due_date} />
        <TextField name="estimate" label="Estimate" placeholder="2h, 1h 30m" defaultValue={t?.estimated_minutes ? formatMinutes(t.estimated_minutes) : ""} />
      </FormGrid>
      <AreaField name="description" label="Details" rows={4} defaultValue={t?.description} />
    </>
  );
}
