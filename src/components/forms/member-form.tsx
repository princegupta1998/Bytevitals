import { DateField, FormGrid, SelectField, Suggestions, TextField } from "@/components/fields";
import { DEPARTMENTS, EMPLOYMENT_TYPES, ROLES, type Role } from "@/lib/constants";
import type { Member } from "@/lib/types";
import { todayISO } from "@/lib/utils";

export function MemberFields({ m, actorRole, isNew }: { m?: Member; actorRole: Role; isNew?: boolean }) {
  const founderish = actorRole === "founder" || actorRole === "co_founder";
  const roles = ROLES.filter((r) => founderish || !["founder", "co_founder"].includes(r.value));
  return (
    <>
      <FormGrid>
        <TextField name="full_name" label="Full name" required defaultValue={m?.full_name} />
        {isNew ? <TextField name="email" label="Work email (login)" type="email" required /> : <TextField name="phone" label="Phone" defaultValue={m?.phone} />}
      </FormGrid>
      {isNew && (
        <FormGrid>
          <TextField name="password" label="Temporary password" type="text" hint="Min 8 chars. Skip if they already have a login." />
          <TextField name="phone" label="Phone" />
        </FormGrid>
      )}
      <FormGrid cols={3}>
        <SelectField name="role" label="Access role" options={roles} defaultValue={m?.role ?? "member"} />
        <TextField name="department" label="Department" defaultValue={m?.department} list="departments" />
        <TextField name="designation" label="Designation" defaultValue={m?.designation} placeholder="Shopify Developer" />
      </FormGrid>
      <Suggestions id="departments" values={DEPARTMENTS} />
      <FormGrid>
        <SelectField name="employment_type" label="Employment" options={EMPLOYMENT_TYPES} defaultValue={m?.employment_type ?? "full_time"} />
        <DateField name="joined_on" label="Joined on" defaultValue={m?.joined_on ?? (isNew ? todayISO() : null)} />
      </FormGrid>
      <TextField name="skills" label="Skills" hint="Comma separated" defaultValue={m?.skills.join(", ")} placeholder="Shopify, Liquid, Figma" />
      {isNew && <TextField name="monthly_salary" label="Monthly salary (optional, private)" type="number" />}
      <div className="rounded-md bg-zinc-50 p-3 text-xs text-zinc-600">
        <strong>Roles:</strong> Founder/Co-founder/Admin — everything. Manager — clients, leads, projects, products, vault. Accountant — invoices, payments,
        expenses, payroll, reports. Team member — their tasks, time, projects and expense claims.
      </div>
    </>
  );
}
