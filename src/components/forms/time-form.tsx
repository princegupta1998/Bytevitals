import { CheckField, DateField, FormGrid, SelectField, TextField } from "@/components/fields";
import type { MemberLite } from "@/lib/types";
import { todayISO } from "@/lib/utils";

export function TimeFields({
  projects,
  tasks = [],
  members,
  canLogForOthers,
  defaultProjectId,
  defaultTaskId,
}: {
  projects: { id: string; name: string }[];
  tasks?: { id: string; title: string }[];
  members?: MemberLite[];
  canLogForOthers?: boolean;
  defaultProjectId?: string;
  defaultTaskId?: string;
}) {
  return (
    <>
      <FormGrid>
        <TextField name="duration" label="Time spent" required placeholder="1h 30m, 90, 1:30" />
        <DateField name="work_date" label="Date" defaultValue={todayISO()} />
      </FormGrid>
      <SelectField
        name="project_id"
        label="Project"
        options={projects.map((p) => ({ value: p.id, label: p.name }))}
        defaultValue={defaultProjectId}
        placeholder="Internal / no project"
      />
      {tasks.length > 0 && (
        <SelectField name="task_id" label="Task" options={tasks.map((t) => ({ value: t.id, label: t.title }))} defaultValue={defaultTaskId} placeholder="—" />
      )}
      {canLogForOthers && members && (
        <SelectField name="member_id" label="Team member" options={members.map((m) => ({ value: m.id, label: m.full_name }))} placeholder="Me" />
      )}
      <TextField name="note" label="What did you work on?" />
      <input type="hidden" name="billable_present" value="1" />
      <CheckField name="billable" label="Billable to the client" defaultChecked />
    </>
  );
}
