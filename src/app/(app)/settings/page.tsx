import type { Metadata } from "next";
import { updateSettings } from "@/actions/settings";
import { AreaField, FormGrid, MoneyField, NumberField, SelectField, TextField } from "@/components/fields";
import { Card, CardHeader, PageHeader } from "@/components/ui";
import { getSettings } from "@/lib/data";
import { requireMember } from "@/lib/supabase/server";
import { InlineForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"].map((m, i) => ({
  value: String(i + 1),
  label: m,
}));

export default async function SettingsPage() {
  await requireMember("settings.manage");
  const s = await getSettings();
  return (
    <>
      <PageHeader title="Company settings" description="Your company profile, invoice defaults and monthly targets." />
      <InlineForm action={updateSettings}>
        <Card>
          <CardHeader title="Company profile" description="Shown in the sidebar and on invoices" />
          <div className="space-y-4 p-5">
            <FormGrid>
              <TextField name="name" label="Brand name" required defaultValue={s.name} />
              <TextField name="legal_name" label="Registered / legal name" defaultValue={s.legal_name} />
              <TextField name="tagline" label="Tagline" defaultValue={s.tagline} />
              <TextField name="website" label="Website" defaultValue={s.website} />
              <TextField name="email" label="Billing email" type="email" defaultValue={s.email} />
              <TextField name="phone" label="Phone" defaultValue={s.phone} />
            </FormGrid>
            <AreaField name="address" label="Registered address" rows={2} defaultValue={s.address} />
            <FormGrid>
              <TextField name="gstin" label="GSTIN" defaultValue={s.gstin} hint="Same-state clients get CGST + SGST; others IGST" />
              <TextField name="pan" label="PAN" defaultValue={s.pan} />
            </FormGrid>
          </div>
        </Card>

        <Card>
          <CardHeader title="Invoicing & tax" />
          <div className="space-y-4 p-5">
            <FormGrid cols={3}>
              <TextField name="currency" label="Currency" defaultValue={s.currency} hint="INR, USD, EUR…" />
              <NumberField name="tax_rate" label="Default GST / tax %" step="0.01" min={0} max={100} defaultValue={s.tax_rate} />
              <NumberField name="payment_terms_days" label="Payment terms (days)" min={0} defaultValue={s.payment_terms_days} />
              <TextField name="invoice_prefix" label="Invoice prefix" defaultValue={s.invoice_prefix} />
              <NumberField name="next_invoice_number" label="Next invoice number" min={1} defaultValue={s.next_invoice_number} />
              <SelectField name="fy_start_month" label="Financial year starts" options={MONTHS} defaultValue={String(s.fy_start_month)} />
            </FormGrid>
            <FormGrid>
              <AreaField name="bank_details" label="Bank / UPI details (on invoices)" rows={3} defaultValue={s.bank_details} />
              <AreaField name="invoice_notes" label="Default invoice note" rows={3} defaultValue={s.invoice_notes} />
            </FormGrid>
          </div>
        </Card>

        <Card>
          <CardHeader title="Targets" description="Used for progress bars on the dashboard and expenses page" />
          <div className="p-5">
            <FormGrid>
              <MoneyField name="monthly_revenue_target" label="Monthly revenue target" defaultValue={s.monthly_revenue_target} />
              <MoneyField name="monthly_expense_budget" label="Monthly expense budget" defaultValue={s.monthly_expense_budget} />
            </FormGrid>
          </div>
        </Card>
      </InlineForm>
    </>
  );
}
