import { AreaField, DateField, FormGrid, MoneyField, NumberField, SelectField, Suggestions, TextField } from "@/components/fields";
import { LEAD_SOURCES, LEAD_STAGES } from "@/lib/constants";
import type { Lead, MemberLite } from "@/lib/types";

export function LeadFields({ l, members, services }: { l?: Lead; members: MemberLite[]; services: { id: string; name: string; category: string }[] }) {
  return (
    <>
      <TextField name="title" label="Opportunity" required defaultValue={l?.title} placeholder="e.g. D2C skincare Shopify store" />
      <FormGrid>
        <TextField name="company" label="Company" defaultValue={l?.company} />
        <TextField name="contact_name" label="Contact person" defaultValue={l?.contact_name} />
        <TextField name="email" label="Email" type="email" defaultValue={l?.email} />
        <TextField name="phone" label="Phone / WhatsApp" defaultValue={l?.phone} />
      </FormGrid>
      <FormGrid cols={3}>
        <SelectField
          name="service_id"
          label="Interested in"
          options={services.map((s) => ({ value: s.id, label: `${s.category} — ${s.name}` }))}
          defaultValue={l?.service_id}
          placeholder="—"
          className="sm:col-span-2"
        />
        <TextField name="source" label="Source" defaultValue={l?.source} list="lead-sources" />
      </FormGrid>
      <Suggestions id="lead-sources" values={LEAD_SOURCES} />
      <FormGrid cols={3}>
        <MoneyField name="estimated_value" label="Deal value" defaultValue={l?.estimated_value} />
        <SelectField name="stage" label="Stage" options={LEAD_STAGES} defaultValue={l?.stage ?? "new"} />
        <NumberField name="probability" label="Win chance %" min={0} max={100} defaultValue={l?.probability} />
      </FormGrid>
      <FormGrid>
        <SelectField name="owner_id" label="Owner" options={members.map((m) => ({ value: m.id, label: m.full_name }))} defaultValue={l?.owner_id} placeholder="Me" />
        <DateField name="next_follow_up" label="Next follow-up" defaultValue={l?.next_follow_up} />
      </FormGrid>
      <AreaField name="notes" label="Notes" defaultValue={l?.notes} />
      {l?.stage === "lost" && <TextField name="lost_reason" label="Why we lost it" defaultValue={l?.lost_reason} />}
    </>
  );
}
