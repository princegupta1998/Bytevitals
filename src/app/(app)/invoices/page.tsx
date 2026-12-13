import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { FilterForm } from "@/components/filter-form";
import { Badge, buttonClass, EmptyState, Input, LinkTabs, PageHeader, Select, StatCard } from "@/components/ui";
import { INVOICE_STATUS_LABEL, INVOICE_STATUS_TONE } from "@/lib/constants";
import { getClientOptions, getSettings } from "@/lib/data";
import { financeSummary, invoiceStats } from "@/lib/rpc";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/supabase/server";
import type { InvoiceSummary } from "@/lib/types";
import { byId, cn, likePattern, orLike, formatDate, money, monthKey, relativeDays, sum, todayISO } from "@/lib/utils";

export const metadata: Metadata = { title: "Invoices" };

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ status?: string; client?: string; q?: string }> }) {
  const { supabase, member } = await requireMember("invoices.view");
  const sp = await searchParams;
  const status = sp.status ?? "all";
  const today = todayISO();
  const clients = await getClientOptions();
  const LIMIT = 500;

  let q = supabase.from("invoice_summary").select("*").order("issue_date", { ascending: false }).order("number", { ascending: false }).limit(LIMIT);
  if (status === "unpaid") q = q.in("payment_status", ["sent", "partial", "overdue"]);
  else if (status !== "all") q = q.eq("payment_status", status);
  if (sp.client) q = q.eq("client_id", sp.client);
  if (sp.q) {
    const t = orLike(sp.q);
    const matchingClients = clients.filter((c) => c.name.toLowerCase().includes(sp.q!.trim().toLowerCase())).map((c) => c.id).slice(0, 50);
    q = matchingClients.length ? q.or(`number.ilike.${t},client_id.in.(${matchingClients.join(",")})`) : q.ilike("number", likePattern(sp.q));
  }

  const [{ currency }, { data }, stats, month] = await Promise.all([
    getSettings(),
    q,
    invoiceStats(supabase),
    can(member.role, "finance.view") ? financeSummary(supabase, `${monthKey(today)}-01`, today) : Promise.resolve(null),
  ]);
  const rows = (data ?? []) as InvoiceSummary[];
  const clientMap = byId(clients);

  const tab = (key: string, label: string, count?: number) => ({ key, label, count, href: key === "all" ? "/invoices" : `/invoices?status=${key}` });

  return (
    <>
      <PageHeader
        title="Invoices"
        description="Bill clients, track what's paid and chase what's overdue."
        actions={
          can(member.role, "finance.manage") && (
            <Link href="/invoices/new" className={buttonClass()}>
              <Plus className="h-4 w-4" /> New invoice
            </Link>
          )
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Outstanding" value={money(stats.outstanding, currency)} hint={`${stats.outstanding_count} invoices`} href="/invoices?status=unpaid" />
        <StatCard label="Overdue" value={money(stats.overdue, currency)} hint={`${stats.overdue_count} invoices`} href="/invoices?status=overdue" />
        <StatCard label="Collected this month" value={month ? money(month.bySource.get("invoice") ?? 0, currency) : "—"} />
        <StatCard label="Drafts" value={stats.drafts} href="/invoices?status=draft" />
      </div>

      <LinkTabs
        active={status}
        tabs={[
          tab("all", "All", stats.total_count),
          tab("unpaid", "Unpaid", stats.outstanding_count),
          tab("overdue", "Overdue", stats.overdue_count),
          tab("paid", "Paid"),
          tab("draft", "Drafts"),
          tab("void", "Void"),
        ]}
      />

      <FilterForm className="mb-4 flex flex-wrap gap-2">
        {status !== "all" && <input type="hidden" name="status" value={status} />}
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-zinc-400" />
          <Input name="q" defaultValue={sp.q} placeholder="Invoice # or client…" className="pl-8" />
        </div>
        <Select name="client" defaultValue={sp.client ?? ""} className="w-48">
          <option value="">All clients</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </FilterForm>

      {rows.length === 0 ? (
        <EmptyState title="No invoices here" description="Create an invoice from your services — line items, GST and totals are calculated for you." />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Client</th>
                <th>Issued</th>
                <th>Due</th>
                <th>Status</th>
                <th className="num">Total</th>
                <th className="num">Balance</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => (
                <tr key={i.id}>
                  <td>
                    <Link href={`/invoices/${i.id}`} className="font-medium text-zinc-900 hover:text-indigo-600">
                      {i.number}
                    </Link>
                  </td>
                  <td>
                    <Link href={`/clients/${i.client_id}`} className="text-zinc-700 hover:text-indigo-600">
                      {clientMap.get(i.client_id)?.name ?? "—"}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap text-zinc-600">{formatDate(i.issue_date)}</td>
                  <td className={cn("whitespace-nowrap", i.payment_status === "overdue" ? "font-medium text-red-600" : "text-zinc-600")}>
                    {formatDate(i.due_date)}
                    {i.payment_status === "overdue" && <p className="text-[11px] font-normal">{relativeDays(i.due_date)}</p>}
                    {["sent", "partial"].includes(i.payment_status) && i.due_date >= today && <p className="text-[11px] text-zinc-400">{relativeDays(i.due_date)}</p>}
                  </td>
                  <td>
                    <Badge tone={INVOICE_STATUS_TONE[i.payment_status]}>{INVOICE_STATUS_LABEL[i.payment_status]}</Badge>
                  </td>
                  <td className="num">{money(i.total, currency)}</td>
                  <td className={cn("num", i.balance > 0 && !["draft", "void"].includes(i.payment_status) ? "font-medium" : "text-zinc-400")}>
                    {["void"].includes(i.payment_status) ? "—" : money(i.balance, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={5}>
                  {rows.length} invoices{rows.length === LIMIT && ` (showing the latest ${LIMIT} — narrow with filters or export from Reports)`}
                </td>
                <td className="num">{money(sum(rows.filter((r) => r.payment_status !== "void"), (r) => r.total), currency)}</td>
                <td className="num">{money(sum(rows.filter((r) => !["void", "draft"].includes(r.payment_status)), (r) => r.balance), currency)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </>
  );
}
