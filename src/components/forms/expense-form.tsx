import { AreaField, CheckField, DateField, FormGrid, MoneyField, SelectField, Suggestions, TextField } from "@/components/fields";
import { EXPENSE_CATEGORIES } from "@/lib/constants";
import type { Expense } from "@/lib/types";
import { todayISO } from "@/lib/utils";

const METHODS = ["Card", "UPI", "Bank transfer", "Cash", "Company account", "Personal (reimburse)"];

export function ExpenseFields({ e, projects, canApprove }: { e?: Expense; projects: { id: string; name: string }[]; canApprove?: boolean }) {
  return (
    <>
      <FormGrid>
        <SelectField name="category" label="Category" required options={EXPENSE_CATEGORIES} defaultValue={e?.category} placeholder="Choose…" />
        <MoneyField name="amount" label="Amount" required defaultValue={e?.amount} />
      </FormGrid>
      <TextField name="description" label="What was it for?" required defaultValue={e?.description} placeholder="e.g. Meta ads — December campaign" />
      <FormGrid>
        <TextField name="vendor" label="Vendor / paid to" defaultValue={e?.vendor} />
        <DateField name="spent_on" label="Date" defaultValue={e?.spent_on ?? todayISO()} />
        <TextField name="payment_method" label="Paid via" defaultValue={e?.payment_method} list="expense-methods" />
        <SelectField name="project_id" label="Project (if any)" options={projects.map((p) => ({ value: p.id, label: p.name }))} defaultValue={e?.project_id} placeholder="General / overhead" />
      </FormGrid>
      <Suggestions id="expense-methods" values={METHODS} />
      <TextField name="receipt_url" label="Receipt link" hint="Google Drive / Dropbox link to the bill" defaultValue={e?.receipt_url} />
      <FormGrid>
        <CheckField name="is_recurring" label="Recurring cost" defaultChecked={e?.is_recurring} />
        <CheckField name="is_billable" label="Billable to client" defaultChecked={e?.is_billable} />
      </FormGrid>
      <AreaField name="notes" label="Notes" rows={2} defaultValue={e?.notes} />
      {canApprove && !e && (
        <SelectField
          name="status"
          label="Status"
          options={[
            { value: "approved", label: "Approved — company spend" },
            { value: "pending", label: "Pending — needs approval" },
          ]}
          defaultValue="approved"
        />
      )}
    </>
  );
}
