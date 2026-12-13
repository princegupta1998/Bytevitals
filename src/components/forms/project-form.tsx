import { AreaField, DateField, FormGrid, MoneyField, NumberField, SelectField, TextField } from "@/components/fields";
import { PRIORITIES, PROJECT_BILLING, PROJECT_STATUSES } from "@/lib/constants";
import type { MemberLite, Project } from "@/lib/types";
import { todayISO } from "@/lib/utils";

type Opt = { id: string; name: string };

export function ProjectFields({
  p,
  clients,
  services,
  members,
  defaultClientId,
}: {
  p?: Project;
  clients: Opt[];
  services: (Opt & { category: string })[];
  members: MemberLite[];
  defaultClientId?: string;
}) {
  return (
    <>
      <TextField name="name" label="Project name" required defaultValue={p?.name} placeholder="e.g. Arjoni Shopify revamp" />
      <FormGrid>
        <SelectField
          name="client_id"
          label="Client"
          options={clients.map((c) => ({ value: c.id, label: c.name }))}
          defaultValue={p?.client_id ?? defaultClientId}
          placeholder="Internal project (no client)"
        />
        <SelectField
          name="service_id"
          label="Service"
          options={services.map((s) => ({ value: s.id, label: `${s.category} — ${s.name}` }))}
          defaultValue={p?.service_id}
          placeholder="—"
        />
      </FormGrid>
      <FormGrid cols={3}>
        <SelectField name="billing_type" label="Billing" options={PROJECT_BILLING} defaultValue={p?.billing_type ?? "fixed"} />
        <MoneyField name="budget" label="Contract value" hint="Monthly fee for retainers" defaultValue={p?.budget} />
        <SelectField name="priority" label="Priority" options={PRIORITIES} defaultValue={p?.priority ?? "medium"} />
      </FormGrid>
      <FormGrid cols={3}>
        <SelectField name="status" label="Status" options={PROJECT_STATUSES} defaultValue={p?.status ?? "planning"} />
        <DateField name="start_date" label="Start" defaultValue={p?.start_date ?? (p ? null : todayISO())} />
        <DateField name="due_date" label="Deadline" defaultValue={p?.due_date} />
      </FormGrid>
      <FormGrid>
        <SelectField
          name="manager_id"
          label="Project manager"
          options={members.map((m) => ({ value: m.id, label: m.full_name }))}
          defaultValue={p?.manager_id}
          placeholder="—"
        />
        <NumberField name="progress" label="Progress %" min={0} max={100} defaultValue={p?.progress ?? 0} />
      </FormGrid>
      <AreaField name="description" label="Scope / notes" defaultValue={p?.description} />
      <TextField name="tags" label="Tags" hint="Comma separated" defaultValue={p?.tags.join(", ")} />
    </>
  );
}
