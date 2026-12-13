import { AreaField, DateField, FormGrid, MoneyField, NumberField, SelectField, Suggestions, TextField } from "@/components/fields";
import { PRICING_MODELS, PRODUCT_STATUSES, PRODUCT_TYPES } from "@/lib/constants";
import type { MemberLite, Product } from "@/lib/types";

export function ProductFields({ p, members }: { p?: Product; members: MemberLite[] }) {
  return (
    <>
      <FormGrid cols={3}>
        <TextField name="name" label="Product name" required defaultValue={p?.name} className="sm:col-span-2" />
        <TextField name="type" label="Type" defaultValue={p?.type ?? "AI Tool"} list="product-types" />
      </FormGrid>
      <Suggestions id="product-types" values={PRODUCT_TYPES} />
      <TextField name="tagline" label="One-line pitch" defaultValue={p?.tagline} placeholder="What does it do, for whom?" />
      <FormGrid cols={3}>
        <SelectField name="status" label="Stage" options={PRODUCT_STATUSES} defaultValue={p?.status ?? "idea"} />
        <SelectField name="owner_id" label="Owner" options={members.map((m) => ({ value: m.id, label: m.full_name }))} defaultValue={p?.owner_id} placeholder="—" />
        <DateField name="launched_on" label="Launched" defaultValue={p?.launched_on} />
      </FormGrid>
      <FormGrid>
        <TextField name="url" label="Live URL" defaultValue={p?.url} />
        <TextField name="repo_url" label="Repository" defaultValue={p?.repo_url} />
      </FormGrid>
      <FormGrid>
        <SelectField name="pricing_model" label="Pricing model" options={PRICING_MODELS} defaultValue={p?.pricing_model ?? "subscription"} />
        <MoneyField name="price" label="Price" hint="Per month for subscriptions" defaultValue={p?.price} />
        <NumberField name="active_users" label="Active users / customers" min={0} defaultValue={p?.active_users ?? 0} />
        <MoneyField name="mrr" label="Current MRR" hint="Monthly recurring revenue" defaultValue={p?.mrr} />
      </FormGrid>
      <TextField name="tech_stack" label="Tech stack" hint="Comma separated" defaultValue={p?.tech_stack.join(", ")} placeholder="Next.js, Supabase, OpenAI" />
      <AreaField name="description" label="Notes / roadmap" defaultValue={p?.description} />
    </>
  );
}
