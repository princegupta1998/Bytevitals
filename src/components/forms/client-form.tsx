import { AreaField, FormGrid, SelectField, Suggestions, TextField } from "@/components/fields";
import { CLIENT_STATUSES, INDUSTRIES, LEAD_SOURCES } from "@/lib/constants";
import type { Client, MemberLite } from "@/lib/types";

export function ClientFields({ c, members }: { c?: Client; members: MemberLite[] }) {
  return (
    <>
      <FormGrid>
        <TextField name="name" label="Company / brand" required defaultValue={c?.name} />
        <TextField name="contact_name" label="Contact person" defaultValue={c?.contact_name} />
        <TextField name="email" label="Email" type="email" defaultValue={c?.email} />
        <TextField name="phone" label="Phone / WhatsApp" defaultValue={c?.phone} />
        <TextField name="website" label="Website" defaultValue={c?.website} placeholder="example.com" />
        <TextField name="industry" label="Industry" defaultValue={c?.industry} list="industries" />
      </FormGrid>
      <Suggestions id="industries" values={INDUSTRIES} />
      <FormGrid cols={3}>
        <SelectField name="status" label="Status" options={CLIENT_STATUSES} defaultValue={c?.status ?? "active"} />
        <TextField name="source" label="Source" defaultValue={c?.source} list="lead-sources" />
        <SelectField
          name="account_manager_id"
          label="Account manager"
          options={members.map((m) => ({ value: m.id, label: m.full_name }))}
          defaultValue={c?.account_manager_id}
          placeholder="—"
        />
      </FormGrid>
      <Suggestions id="lead-sources" values={LEAD_SOURCES} />
      <FormGrid cols={3}>
        <TextField name="city" label="City" defaultValue={c?.city} />
        <TextField name="country" label="Country" defaultValue={c?.country ?? "India"} />
        <TextField name="gstin" label="GSTIN" defaultValue={c?.gstin} />
      </FormGrid>
      <AreaField name="address" label="Billing address" rows={2} defaultValue={c?.address} />
      <TextField name="tags" label="Tags" hint="Comma separated" defaultValue={c?.tags.join(", ")} />
      <AreaField name="notes" label="Notes" defaultValue={c?.notes} />
    </>
  );
}
