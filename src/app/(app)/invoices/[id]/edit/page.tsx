import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { saveInvoice } from "@/actions/invoices";
import { InvoiceEditor } from "@/components/invoice-editor";
import { PageHeader } from "@/components/ui";
import { getClientOptions, getProjectOptions, getServiceOptions, getSettings } from "@/lib/data";
import { requireMember } from "@/lib/supabase/server";
import type { Invoice, InvoiceItem } from "@/lib/types";

export const metadata: Metadata = { title: "Edit invoice" };

export default async function EditInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireMember("finance.manage");
  const [{ data: inv }, { data: items }, settings, clients, projects, services] = await Promise.all([
    supabase.from("invoices").select("*").eq("id", id).maybeSingle<Invoice>(),
    supabase.from("invoice_items").select("*").eq("invoice_id", id).order("sort_order"),
    getSettings(),
    getClientOptions(),
    getProjectOptions(),
    getServiceOptions(),
  ]);
  if (!inv || inv.status === "void") notFound();
  return (
    <>
      <PageHeader back={{ href: `/invoices/${id}`, label: inv.number }} title={`Edit ${inv.number}`} />
      <InvoiceEditor
        isNew={false}
        action={saveInvoice.bind(null, id)}
        clients={clients}
        projects={projects}
        services={services}
        currency={inv.currency}
        termsDays={settings.payment_terms_days}
        defaults={{
          client_id: inv.client_id,
          project_id: inv.project_id ?? "",
          issue_date: inv.issue_date,
          due_date: inv.due_date,
          discount: Number(inv.discount),
          tax_rate: Number(inv.tax_rate),
          notes: inv.notes ?? "",
          terms: inv.terms ?? "",
          status: inv.status === "sent" ? "sent" : "draft",
          items: ((items ?? []) as InvoiceItem[]).map((i) => ({ service_id: i.service_id, description: i.description, quantity: Number(i.quantity), unit_price: Number(i.unit_price) })),
        }}
      />
    </>
  );
}
