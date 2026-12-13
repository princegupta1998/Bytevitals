import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { createClientRecord, setClientStatus } from "@/actions/clients";
import { InlineSelect } from "@/components/client-bits";
import { FilterForm } from "@/components/filter-form";
import { ClientFields } from "@/components/forms/client-form";
import { FormDialog } from "@/components/form-dialog";
import { Button, EmptyState, Input, PageHeader, PersonChip, Select, StatCard } from "@/components/ui";
import { CLIENT_STATUSES } from "@/lib/constants";
import { getMemberOptions, getSettings } from "@/lib/data";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/supabase/server";
import type { Client } from "@/lib/types";
import { byId, escapeFilter, groupSum, hostname, money } from "@/lib/utils";

export const metadata: Metadata = { title: "Clients" };

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const { supabase, member } = await requireMember();
  const sp = await searchParams;
  const [{ currency }, members] = await Promise.all([getSettings(), getMemberOptions()]);
  const manage = can(member.role, "crm.manage");
  const finance = can(member.role, "invoices.view");

  let q = supabase.from("clients").select("*").order("name");
  if (sp.status) q = q.eq("status", sp.status);
  if (sp.q) {
    const t = escapeFilter(sp.q);
    q = q.or(`name.ilike.%${t}%,contact_name.ilike.%${t}%,email.ilike.%${t}%,city.ilike.%${t}%`);
  }
  const [{ data: clientRows }, { data: projects }, invoicesRes] = await Promise.all([
    q,
    supabase.from("projects").select("client_id, status"),
    finance ? supabase.from("invoice_summary").select("client_id, total, amount_paid, balance, payment_status").neq("status", "void") : Promise.resolve({ data: [] }),
  ]);
  const clients = (clientRows ?? []) as Client[];
  const memberMap = byId(members);
  const activeProjects = groupSum(projects ?? [], (p) => p.client_id ?? "", (p) => (["active", "planning", "review", "on_hold"].includes(p.status) ? 1 : 0));
  const invoices = (invoicesRes.data ?? []) as { client_id: string; amount_paid: number; balance: number; payment_status: string }[];
  const paid = groupSum(invoices, (i) => i.client_id, (i) => i.amount_paid);
  const due = groupSum(invoices.filter((i) => i.payment_status !== "draft"), (i) => i.client_id, (i) => i.balance);

  const statusCount = (s: string) => clients.filter((c) => c.status === s).length;

  return (
    <>
      <PageHeader
        title="Clients"
        description="Every client, their projects, what they've paid and what they owe."
        actions={
          manage && (
            <FormDialog
              title="New client"
              wide
              action={createClientRecord}
              trigger={
                <Button>
                  <Plus className="h-4 w-4" /> New client
                </Button>
              }
            >
              <ClientFields members={members} />
            </FormDialog>
          )
        }
      />

      {!sp.q && !sp.status && (
        <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Active clients" value={statusCount("active")} />
          <StatCard label="Onboarding" value={statusCount("onboarding")} />
          <StatCard label="Paused / churned" value={statusCount("paused") + statusCount("churned")} />
          {finance && <StatCard label="Total outstanding" value={money([...due.values()].reduce((a, b) => a + b, 0), currency)} href="/invoices?status=unpaid" />}
        </div>
      )}

      <FilterForm className="mb-4 flex flex-wrap gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-zinc-400" />
          <Input name="q" defaultValue={sp.q} placeholder="Search name, contact, email, city…" className="pl-8" />
        </div>
        <Select name="status" defaultValue={sp.status ?? ""} className="w-44">
          <option value="">All statuses</option>
          {CLIENT_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
      </FilterForm>

      {clients.length === 0 ? (
        <EmptyState title="No clients found" description={sp.q || sp.status ? "Try a different search or filter." : "Add your first client to start tracking projects and invoices."} />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Client</th>
                <th>Contact</th>
                <th>Industry</th>
                <th>Status</th>
                <th>Account manager</th>
                <th className="num">Active projects</th>
                {finance && <th className="num">Lifetime paid</th>}
                {finance && <th className="num">Outstanding</th>}
              </tr>
            </thead>
            <tbody>
              {clients.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/clients/${c.id}`} className="font-medium text-zinc-900 hover:text-indigo-600">
                      {c.name}
                    </Link>
                    {c.website && <p className="text-xs text-zinc-500">{hostname(c.website)}</p>}
                  </td>
                  <td>
                    <p className="text-zinc-700">{c.contact_name ?? "—"}</p>
                    {c.email && <p className="text-xs text-zinc-500">{c.email}</p>}
                  </td>
                  <td className="text-zinc-600">{c.industry ?? "—"}</td>
                  <td>
                    <InlineSelect value={c.status} options={CLIENT_STATUSES} onChange={setClientStatus.bind(null, c.id)} disabled={!manage} />
                  </td>
                  <td>
                    <PersonChip name={c.account_manager_id ? memberMap.get(c.account_manager_id)?.full_name : null} />
                  </td>
                  <td className="num">{activeProjects.get(c.id) ?? 0}</td>
                  {finance && <td className="num">{money(paid.get(c.id) ?? 0, currency)}</td>}
                  {finance && <td className={`num ${(due.get(c.id) ?? 0) > 0 ? "font-medium text-amber-700" : ""}`}>{money(due.get(c.id) ?? 0, currency)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
