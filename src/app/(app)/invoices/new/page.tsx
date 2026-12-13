import type { Metadata } from "next";
import { saveInvoice } from "@/actions/invoices";
import { InvoiceEditor } from "@/components/invoice-editor";
import { PageHeader } from "@/components/ui";
import { getClientOptions, getProjectOptions, getServiceOptions, getSettings } from "@/lib/data";
import { requireMember } from "@/lib/supabase/server";
import { addDays, todayISO } from "@/lib/utils";

export const metadata: Metadata = { title: "New invoice" };

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ client?: string; project?: string }> }) {
  await requireMember("finance.manage");
  const sp = await searchParams;
  const [settings, clients, projects, services] = await Promise.all([getSettings(), getClientOptions(), getProjectOptions(), getServiceOptions()]);
  const today = todayISO();
  return (
    <>
      <PageHeader back={{ href: "/invoices", label: "Invoices" }} title="New invoice" description={`Will be numbered ${settings.invoice_prefix}${settings.next_invoice_number}`} />
      <InvoiceEditor
        isNew
        action={saveInvoice.bind(null, null)}
        clients={clients}
        projects={projects}
        services={services}
        currency={settings.currency}
        termsDays={settings.payment_terms_days}
        defaults={{
          client_id: sp.client ?? "",
          project_id: sp.project ?? "",
          issue_date: today,
          due_date: addDays(today, settings.payment_terms_days),
          discount: 0,
          tax_rate: settings.tax_rate,
          notes: settings.invoice_notes ?? "",
          terms: `Payment due within ${settings.payment_terms_days} days.`,
          status: "draft",
          items: [],
        }}
      />
    </>
  );
}
