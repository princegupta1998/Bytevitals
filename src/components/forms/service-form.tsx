import { AreaField, CheckField, FormGrid, MoneyField, NumberField, SelectField, TextField } from "@/components/fields";
import { BILLING_TYPES, SERVICE_CATEGORIES } from "@/lib/constants";
import type { Service } from "@/lib/types";

export function ServiceFields({ s }: { s?: Service }) {
  return (
    <>
      <FormGrid>
        <SelectField name="category" label="Category" required options={SERVICE_CATEGORIES} defaultValue={s?.category} placeholder="Choose…" />
        <TextField name="name" label="Package / service name" required defaultValue={s?.name} placeholder="e.g. Shopify Starter Store" />
      </FormGrid>
      <AreaField name="description" label="Short description" defaultValue={s?.description} rows={2} />
      <FormGrid cols={3}>
        <SelectField name="billing_type" label="Billing" options={BILLING_TYPES} defaultValue={s?.billing_type ?? "one_time"} />
        <MoneyField name="price" label="Price (excl. tax)" required defaultValue={s?.price} />
        <TextField name="unit" label="Unit" defaultValue={s?.unit} placeholder="per image / per month" />
      </FormGrid>
      <FormGrid cols={3}>
        <MoneyField name="cost_estimate" label="Internal cost" hint="For margin — staff only" defaultValue={s?.cost_estimate} />
        <NumberField name="delivery_days" label="Delivery (days)" min={0} defaultValue={s?.delivery_days} />
        <NumberField name="sort_order" label="Sort order" defaultValue={s?.sort_order ?? 0} />
      </FormGrid>
      <AreaField name="features" label="What's included" hint="One per line" rows={4} defaultValue={s?.features.join("\n")} />
      <input type="hidden" name="is_active_present" value="1" />
      <CheckField name="is_active" label="Active — offered to clients and available on invoices" defaultChecked={s?.is_active ?? true} />
    </>
  );
}
