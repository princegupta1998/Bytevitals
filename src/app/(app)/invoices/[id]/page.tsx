import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Ban, Pencil, Send, Undo2, Wallet } from "lucide-react";
import { deleteInvoice, duplicateInvoice, recordInvoicePayment, setInvoiceStatus } from "@/actions/invoices";
import { deletePayment } from "@/actions/payments";
import { ActionButton, ConfirmAction, PrintButton } from "@/components/client-bits";
import { DateField, FormGrid, MoneyField, SelectField, TextField } from "@/components/fields";
import { BrandMark } from "@/components/brand-mark";
import { FormDialog } from "@/components/form-dialog";
import { Badge, Button, buttonClass, Card, CardHeader, PageHeader } from "@/components/ui";
import { INVOICE_STATUS_LABEL, INVOICE_STATUS_TONE, PAYMENT_METHOD_LABEL, PAYMENT_METHODS } from "@/lib/constants";
import { getSettings } from "@/lib/data";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/supabase/server";
import type { Client, InvoiceItem, InvoiceSummary, Payment } from "@/lib/types";
import { formatDate, money, todayISO } from "@/lib/utils";
import { DuplicateButton } from "./duplicate-button";

export const metadata: Metadata = { title: "Invoice" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, member } = await requireMember("invoices.view");
  const manage = can(member.role, "finance.manage");

  const { data: inv } = await supabase.from("invoice_summary").select("*").eq("id", id).maybeSingle<InvoiceSummary>();
  if (!inv) notFound();
  const [settings, { data: items }, { data: client }, { data: payRows }, { data: project }] = await Promise.all([
    getSettings(),
    supabase.from("invoice_items").select("*").eq("invoice_id", id).order("sort_order"),
    supabase.from("clients").select("*").eq("id", inv.client_id).maybeSingle<Client>(),
    can(member.role, "finance.view") ? supabase.from("payments").select("*").eq("invoice_id", id).order("received_on") : Promise.resolve({ data: [] }),
    inv.project_id ? supabase.from("projects").select("id, name").eq("id", inv.project_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const lines = (items ?? []) as InvoiceItem[];
  const payments = (payRows ?? []) as Payment[];
  const cur = inv.currency;
  const m = (n: number) => money(n, cur, { decimals: true });
  const halfTax = settings.gstin && client?.gstin?.slice(0, 2) === settings.gstin.slice(0, 2); // same state → CGST + SGST

  return (
    <>
      <div className="no-print">
        <PageHeader
          back={{ href: "/invoices", label: "Invoices" }}
          title={
            <span className="flex items-center gap-3">
              {inv.number} <Badge tone={INVOICE_STATUS_TONE[inv.payment_status]}>{INVOICE_STATUS_LABEL[inv.payment_status]}</Badge>
            </span>
          }
          description={
            project ? (
              <Link href={`/projects/${project.id}`} className="text-indigo-600 hover:underline">
                {project.name}
              </Link>
            ) : undefined
          }
          actions={
            <>
              <PrintButton />
              {manage && inv.status !== "void" && (
                <>
                  {inv.status === "draft" && (
                    <ActionButton variant="outline" size="md" action={setInvoiceStatus.bind(null, inv.id, "sent")}>
                      <Send className="h-4 w-4" /> Mark sent
                    </ActionButton>
                  )}
                  {inv.balance > 0 && inv.status !== "draft" && (
                    <FormDialog
                      title={`Record payment — ${inv.number}`}
                      submitLabel="Record payment"
                      action={recordInvoicePayment.bind(null, inv.id)}
                      trigger={
                        <Button>
                          <Wallet className="h-4 w-4" /> Record payment
                        </Button>
                      }
                    >
                      <FormGrid>
                        <MoneyField name="amount" label="Amount received" required defaultValue={inv.balance} hint={`Balance due: ${m(inv.balance)}`} />
                        <DateField name="received_on" label="Received on" defaultValue={todayISO()} />
                        <SelectField name="method" label="Method" options={PAYMENT_METHODS} defaultValue="bank_transfer" />
                        <TextField name="reference" label="Reference / UTR" />
                      </FormGrid>
                      <TextField name="notes" label="Notes" />
                    </FormDialog>
                  )}
                  <Link href={`/invoices/${inv.id}/edit`} className={buttonClass("outline")}>
                    <Pencil className="h-4 w-4" /> Edit
                  </Link>
                </>
              )}
            </>
          }
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3 print:block">
        {/* ---------- The document ---------- */}
        <Card className="overflow-hidden lg:col-span-2 print:border-0 print:shadow-none">
          <div className="p-8 sm:p-10 print:p-0">
            <div className="flex flex-col justify-between gap-6 sm:flex-row">
              <div>
                <BrandMark name={settings.name} size="lg" className="mb-3" />
                <p className="text-lg font-semibold text-zinc-900">{settings.legal_name || settings.name}</p>
                {settings.address && <p className="max-w-xs whitespace-pre-line text-sm text-zinc-500">{settings.address}</p>}
                <p className="mt-1 text-sm text-zinc-500">{[settings.email, settings.phone, settings.website?.replace(/^https?:\/\//, "")].filter(Boolean).join(" · ")}</p>
                {settings.gstin && <p className="text-sm text-zinc-500">GSTIN: {settings.gstin}</p>}
              </div>
              <div className="sm:text-right">
                <p className="text-2xl font-semibold tracking-tight text-zinc-900">{inv.tax_rate > 0 ? "TAX INVOICE" : "INVOICE"}</p>
                <p className="mt-1 font-mono text-sm text-zinc-700">{inv.number}</p>
                <dl className="mt-3 space-y-0.5 text-sm">
                  <div className="flex gap-3 sm:justify-end">
                    <dt className="text-zinc-500">Issued</dt>
                    <dd>{formatDate(inv.issue_date)}</dd>
                  </div>
                  <div className="flex gap-3 sm:justify-end">
                    <dt className="text-zinc-500">Due</dt>
                    <dd className="font-medium">{formatDate(inv.due_date)}</dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="mt-8">
              <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">Bill to</p>
              <p className="mt-1 font-semibold text-zinc-900">{client?.name}</p>
              {client?.contact_name && <p className="text-sm text-zinc-600">Attn: {client.contact_name}</p>}
              {client?.address && <p className="max-w-xs whitespace-pre-line text-sm text-zinc-600">{client.address}</p>}
              {client?.email && <p className="text-sm text-zinc-600">{client.email}</p>}
              {client?.gstin && <p className="text-sm text-zinc-600">GSTIN: {client.gstin}</p>}
            </div>

            <table className="mt-8 w-full text-sm">
              <thead>
                <tr className="border-b-2 border-zinc-900 text-left text-xs uppercase tracking-wide text-zinc-500">
                  <th className="py-2 font-medium">Description</th>
                  <th className="w-16 py-2 text-right font-medium">Qty</th>
                  <th className="w-28 py-2 text-right font-medium">Rate</th>
                  <th className="w-32 py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.id} className="border-b border-zinc-100">
                    <td className="py-3 pr-4 text-zinc-800">{l.description}</td>
                    <td className="py-3 text-right tabular-nums">{Number(l.quantity)}</td>
                    <td className="py-3 text-right tabular-nums">{m(l.unit_price)}</td>
                    <td className="py-3 text-right tabular-nums">{m(l.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-6 flex justify-end">
              <dl className="w-full max-w-xs space-y-1.5 text-sm">
                <Row label="Subtotal" value={m(inv.subtotal)} />
                {inv.discount > 0 && <Row label="Discount" value={`− ${m(inv.discount)}`} />}
                {inv.tax_rate > 0 &&
                  (halfTax ? (
                    <>
                      <Row label={`CGST ${inv.tax_rate / 2}%`} value={m(inv.tax_amount / 2)} />
                      <Row label={`SGST ${inv.tax_rate / 2}%`} value={m(inv.tax_amount / 2)} />
                    </>
                  ) : (
                    <Row label={`${settings.gstin ? "IGST" : "Tax"} ${inv.tax_rate}%`} value={m(inv.tax_amount)} />
                  ))}
                <div className="flex justify-between border-t-2 border-zinc-900 pt-2 text-base font-semibold">
                  <dt>Total</dt>
                  <dd className="tabular-nums">{m(inv.total)}</dd>
                </div>
                {inv.amount_paid > 0 && <Row label="Paid" value={`− ${m(inv.amount_paid)}`} />}
                {inv.amount_paid > 0 && (
                  <div className="flex justify-between rounded-md bg-zinc-100 px-2 py-1.5 font-semibold">
                    <dt>Balance due</dt>
                    <dd className="tabular-nums">{m(inv.balance)}</dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="mt-10 grid gap-6 text-sm sm:grid-cols-2">
              {settings.bank_details && (
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">Payment details</p>
                  <p className="mt-1 whitespace-pre-line text-zinc-700">{settings.bank_details}</p>
                </div>
              )}
              {(inv.notes || inv.terms) && (
                <div>
                  {inv.notes && <p className="whitespace-pre-line text-zinc-700">{inv.notes}</p>}
                  {inv.terms && <p className="mt-2 whitespace-pre-line text-xs text-zinc-500">{inv.terms}</p>}
                </div>
              )}
            </div>
          </div>
        </Card>

        {/* ---------- Side panel ---------- */}
        <div className="no-print space-y-6">
          <Card>
            <CardHeader title="Payments" description={`${m(inv.amount_paid)} of ${m(inv.total)}`} />
            {payments.length === 0 ? (
              <p className="px-5 py-6 text-center text-sm text-zinc-500">No payments yet.</p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {payments.map((p) => (
                  <li key={p.id} className="flex items-center gap-2 px-5 py-2.5 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium tabular-nums">{m(p.amount)}</p>
                      <p className="text-xs text-zinc-500">
                        {formatDate(p.received_on)} · {PAYMENT_METHOD_LABEL[p.method as keyof typeof PAYMENT_METHOD_LABEL] ?? p.method}
                        {p.reference && ` · ${p.reference}`}
                      </p>
                    </div>
                    {manage && <ConfirmAction title="Delete payment" description="Delete this payment record? The invoice balance goes back up." action={deletePayment.bind(null, p.id)} />}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {manage && (
            <Card>
              <CardHeader title="More actions" />
              <div className="flex flex-col gap-2 p-4">
                <DuplicateButton action={duplicateInvoice.bind(null, inv.id)} />
                {inv.status === "sent" && inv.amount_paid === 0 && (
                  <ActionButton variant="outline" size="md" action={setInvoiceStatus.bind(null, inv.id, "draft")}>
                    <Undo2 className="h-4 w-4" /> Back to draft
                  </ActionButton>
                )}
                {inv.status !== "void" && (
                  <ConfirmAction
                    title="Void invoice"
                    description="Voiding keeps the record (and its number) but removes it from revenue and receivables. Use this instead of deleting sent invoices."
                    confirmLabel="Void invoice"
                    action={setInvoiceStatus.bind(null, inv.id, "void")}
                    trigger={
                      <Button variant="outline">
                        <Ban className="h-4 w-4" /> Void invoice
                      </Button>
                    }
                  />
                )}
                {payments.length === 0 && (
                  <ConfirmAction
                    title="Delete invoice"
                    description={`Delete ${inv.number} permanently? Its number won't be reused.`}
                    action={deleteInvoice.bind(null, inv.id)}
                    redirectTo="/invoices"
                    trigger={<Button variant="ghost" className="text-red-600 hover:bg-red-50">Delete invoice</Button>}
                  />
                )}
              </div>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

