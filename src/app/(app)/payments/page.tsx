import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { deletePayment, recordIncome } from "@/actions/payments";
import { ConfirmAction } from "@/components/client-bits";
import { DateField, FormGrid, MoneyField, SelectField, TextField } from "@/components/fields";
import { FilterForm } from "@/components/filter-form";
import { FormDialog } from "@/components/form-dialog";
import { Badge, Button, EmptyState, Input, PageHeader, Select, StatCard } from "@/components/ui";
import { PAYMENT_METHOD_LABEL, PAYMENT_METHODS, PAYMENT_SOURCE_LABEL, PAYMENT_SOURCES } from "@/lib/constants";
import { getClientOptions, getSettings } from "@/lib/data";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/supabase/server";
import type { Payment } from "@/lib/types";
import { addMonths, byId, formatDate, money, monthStart, pctChange, sum, todayISO } from "@/lib/utils";

export const metadata: Metadata = { title: "Payments" };

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ source?: string; method?: string; from?: string; to?: string; client?: string }> }) {
  const { supabase, member } = await requireMember("finance.view");
  const sp = await searchParams;
  const today = todayISO();
  const thisMonth = monthStart(today);
  const lastMonth = addMonths(thisMonth, -1);
  const from = sp.from ?? addMonths(thisMonth, -2);
  const to = sp.to ?? today;

  const [settings, clients, { data: products }, { data: recent }, { data: invoices }] = await Promise.all([
    getSettings(),
    getClientOptions(),
    supabase.from("products").select("id, name").order("name"),
    supabase.from("payments").select("amount, received_on").gte("received_on", lastMonth),
    supabase.from("invoices").select("id, number"),
  ]);
  const fyStartMonth = settings.fy_start_month;
  const [y, mo] = today.split("-").map(Number);
  const fyStart = `${mo >= fyStartMonth ? y : y - 1}-${String(fyStartMonth).padStart(2, "0")}-01`;
  const { data: fyRows } = await supabase.from("payments").select("amount").gte("received_on", fyStart);

  let q = supabase.from("payments").select("*").gte("received_on", from).lte("received_on", to).order("received_on", { ascending: false });
  if (sp.source) q = q.eq("source", sp.source);
  if (sp.method) q = q.eq("method", sp.method);
  if (sp.client) q = q.eq("client_id", sp.client);
  const { data } = await q;
  const rows = (data ?? []) as Payment[];

  const cur = settings.currency;
  const thisM = sum((recent ?? []).filter((p) => p.received_on >= thisMonth), (p) => p.amount);
  const lastM = sum((recent ?? []).filter((p) => p.received_on < thisMonth), (p) => p.amount);
  const clientMap = byId(clients);
  const productMap = byId(products ?? []);
  const invoiceMap = byId(invoices ?? []);
  const manage = can(member.role, "finance.manage");

  return (
    <>
      <PageHeader
        title="Payments received"
        description="All money in — client invoice payments, product sales and other income. Revenue on the dashboard is counted from here."
        actions={
          manage && (
            <FormDialog
              title="Record other income"
              description="Invoice payments are recorded from the invoice itself."
              action={recordIncome}
              trigger={
                <Button>
                  <Plus className="h-4 w-4" /> Record income
                </Button>
              }
            >
              <FormGrid>
                <SelectField name="source" label="Type" options={PAYMENT_SOURCES.filter((s) => s.value !== "invoice")} defaultValue="product" />
                <SelectField name="product_id" label="Product" options={(products ?? []).map((p) => ({ value: p.id, label: p.name }))} placeholder="—" />
                <MoneyField name="amount" label="Amount" required />
                <DateField name="received_on" label="Received on" defaultValue={today} />
                <SelectField name="method" label="Method" options={PAYMENT_METHODS} defaultValue="bank_transfer" />
                <SelectField name="client_id" label="From client (optional)" options={clients.map((c) => ({ value: c.id, label: c.name }))} placeholder="—" />
              </FormGrid>
              <TextField name="reference" label="Reference" placeholder="Stripe payout ID, UTR…" />
              <TextField name="notes" label="Notes" />
            </FormDialog>
          )
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="This month" value={money(thisM, cur)} change={pctChange(thisM, lastM)} />
        <StatCard label="Last month" value={money(lastM, cur)} />
        <StatCard label="Financial year to date" value={money(sum(fyRows ?? [], (p) => p.amount), cur)} hint={`since ${formatDate(fyStart)}`} />
        <StatCard label="In selected range" value={money(sum(rows, (p) => p.amount), cur)} hint={`${rows.length} payments`} />
      </div>

      <FilterForm className="mb-4 flex flex-wrap items-center gap-2">
        <Input type="date" name="from" defaultValue={from} className="w-40" aria-label="From" />
        <span className="text-zinc-400">→</span>
        <Input type="date" name="to" defaultValue={to} className="w-40" aria-label="To" />
        <Select name="source" defaultValue={sp.source ?? ""} className="w-40">
          <option value="">All sources</option>
          {PAYMENT_SOURCES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
        <Select name="method" defaultValue={sp.method ?? ""} className="w-40">
          <option value="">Any method</option>
          {PAYMENT_METHODS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
        <Select name="client" defaultValue={sp.client ?? ""} className="w-44">
          <option value="">All clients</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </FilterForm>

      {rows.length === 0 ? (
        <EmptyState title="No payments in this range" description="Payments appear here when you record them on an invoice, or as product / other income." />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Source</th>
                <th>From</th>
                <th>Method</th>
                <th>Reference</th>
                <th className="num">Amount</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td className="whitespace-nowrap text-zinc-600">{formatDate(p.received_on)}</td>
                  <td>
                    <Badge tone={p.source === "invoice" ? "blue" : p.source === "product" ? "violet" : "zinc"}>{PAYMENT_SOURCE_LABEL[p.source]}</Badge>
                  </td>
                  <td>
                    {p.invoice_id ? (
                      <Link href={`/invoices/${p.invoice_id}`} className="text-zinc-800 hover:text-indigo-600">
                        {invoiceMap.get(p.invoice_id)?.number} · {p.client_id ? clientMap.get(p.client_id)?.name : ""}
                      </Link>
                    ) : p.product_id ? (
                      <span className="text-zinc-800">{productMap.get(p.product_id)?.name ?? "Product"}</span>
                    ) : (
                      <span className="text-zinc-600">{(p.client_id && clientMap.get(p.client_id)?.name) || p.notes || "—"}</span>
                    )}
                  </td>
                  <td className="text-zinc-600">{PAYMENT_METHOD_LABEL[p.method as keyof typeof PAYMENT_METHOD_LABEL] ?? p.method}</td>
                  <td className="max-w-48 truncate text-zinc-500">{p.reference ?? "—"}</td>
                  <td className="num font-medium">{money(p.amount, cur, { decimals: true })}</td>
                  <td className="text-right">
                    {manage && <ConfirmAction title="Delete payment" description="Delete this payment record?" action={deletePayment.bind(null, p.id)} />}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={5}>{rows.length} payments</td>
                <td className="num">{money(sum(rows, (p) => p.amount), cur, { decimals: true })}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </>
  );
}
