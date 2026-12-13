import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Pencil, Plus } from "lucide-react";
import { deleteClientRecord, updateClientRecord } from "@/actions/clients";
import { createProject } from "@/actions/projects";
import { ConfirmAction } from "@/components/client-bits";
import { ClientFields } from "@/components/forms/client-form";
import { ProjectFields } from "@/components/forms/project-form";
import { FormDialog } from "@/components/form-dialog";
import { Badge, Button, buttonClass, Card, CardHeader, DL, PageHeader, PersonChip, Progress, StatCard } from "@/components/ui";
import {
  CLIENT_STATUS_LABEL,
  CLIENT_STATUS_TONE,
  INVOICE_STATUS_LABEL,
  INVOICE_STATUS_TONE,
  PROJECT_STATUS_LABEL,
  PROJECT_STATUS_TONE,
} from "@/lib/constants";
import { getClientOptions, getMemberOptions, getServiceOptions, getSettings } from "@/lib/data";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/supabase/server";
import type { Client, InvoiceSummary, Project } from "@/lib/types";
import { byId, formatDate, hostname, money, sum } from "@/lib/utils";

export const metadata: Metadata = { title: "Client" };

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, member } = await requireMember();
  const finance = can(member.role, "invoices.view");
  const manage = can(member.role, "crm.manage");

  const { data: client } = await supabase.from("clients").select("*").eq("id", id).maybeSingle<Client>();
  if (!client) notFound();

  const [{ currency }, members, clients, services, { data: projectRows }, invoiceRes, { count: credCount }] = await Promise.all([
    getSettings(),
    getMemberOptions(),
    getClientOptions(),
    getServiceOptions(),
    supabase.from("projects").select("*").eq("client_id", id).order("created_at", { ascending: false }),
    finance
      ? supabase.from("invoice_summary").select("*").eq("client_id", id).order("issue_date", { ascending: false })
      : Promise.resolve({ data: [] }),
    supabase.from("credentials").select("id", { count: "exact", head: true }).eq("client_id", id),
  ]);
  const projects = (projectRows ?? []) as Project[];
  const invoices = (invoiceRes.data ?? []) as InvoiceSummary[];
  const memberMap = byId(members);
  const billed = invoices.filter((i) => !["void", "draft"].includes(i.payment_status));

  return (
    <>
      <PageHeader
        back={{ href: "/clients", label: "Clients" }}
        title={
          <span className="flex items-center gap-3">
            {client.name} <Badge tone={CLIENT_STATUS_TONE[client.status]}>{CLIENT_STATUS_LABEL[client.status]}</Badge>
          </span>
        }
        description={[client.industry, client.city].filter(Boolean).join(" · ") || undefined}
        actions={
          <>
            {finance && can(member.role, "finance.manage") && (
              <Link href={`/invoices/new?client=${client.id}`} className={buttonClass("outline")}>
                New invoice
              </Link>
            )}
            {manage && (
              <>
                <FormDialog
                  title="New project"
                  wide
                  action={createProject}
                  trigger={
                    <Button variant="outline">
                      <Plus className="h-4 w-4" /> Project
                    </Button>
                  }
                >
                  <ProjectFields clients={clients} services={services} members={members} defaultClientId={client.id} />
                </FormDialog>
                <FormDialog
                  title="Edit client"
                  wide
                  action={updateClientRecord.bind(null, client.id)}
                  trigger={
                    <Button variant="outline">
                      <Pencil className="h-4 w-4" /> Edit
                    </Button>
                  }
                >
                  <ClientFields c={client} members={members} />
                </FormDialog>
                <ConfirmAction
                  title="Delete client"
                  description={`Delete “${client.name}”? Projects stay (unlinked). Clients with invoices can't be deleted — mark them churned instead.`}
                  action={deleteClientRecord.bind(null, client.id)}
                  redirectTo="/clients"
                />
              </>
            )}
          </>
        }
      />

      {finance && (
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard label="Total billed" value={money(sum(billed, (i) => i.total), currency)} />
          <StatCard label="Paid" value={money(sum(billed, (i) => i.amount_paid), currency)} />
          <StatCard label="Outstanding" value={money(sum(billed, (i) => i.balance), currency)} hint={`${billed.filter((i) => i.payment_status === "overdue").length} overdue`} />
          <StatCard label="Projects" value={projects.length} hint={`${projects.filter((p) => p.status === "active").length} in progress`} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Projects" description={`${projects.length} total`} />
            {projects.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-zinc-500">No projects for this client yet.</p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {projects.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <Link href={`/projects/${p.id}`} className="font-medium text-zinc-900 hover:text-indigo-600">
                        {p.name}
                      </Link>
                      <p className="text-xs text-zinc-500">
                        {p.due_date ? `Due ${formatDate(p.due_date)}` : "No deadline"}
                        {finance && ` · ${money(p.budget, currency)}${p.billing_type === "retainer" ? "/mo" : ""}`}
                      </p>
                    </div>
                    <div className="w-28">
                      <Progress value={p.progress} />
                      <p className="mt-0.5 text-right text-[11px] text-zinc-500">{p.progress}%</p>
                    </div>
                    <Badge tone={PROJECT_STATUS_TONE[p.status]}>{PROJECT_STATUS_LABEL[p.status]}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {finance && (
            <Card>
              <CardHeader title="Invoices" description={`${invoices.length} total`} />
              {invoices.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-zinc-500">No invoices yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <tbody className="divide-y divide-zinc-100">
                      {invoices.map((i) => (
                        <tr key={i.id}>
                          <td className="px-5 py-2.5">
                            <Link href={`/invoices/${i.id}`} className="font-medium text-zinc-900 hover:text-indigo-600">
                              {i.number}
                            </Link>
                          </td>
                          <td className="px-3 py-2.5 text-zinc-500">{formatDate(i.issue_date)}</td>
                          <td className="px-3 py-2.5">
                            <Badge tone={INVOICE_STATUS_TONE[i.payment_status]}>{INVOICE_STATUS_LABEL[i.payment_status]}</Badge>
                          </td>
                          <td className="px-5 py-2.5 text-right tabular-nums">{money(i.total, currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Details" />
            <div className="px-5 py-4">
              <DL
                items={[
                  { label: "Contact", value: client.contact_name },
                  { label: "Email", value: client.email && <a className="text-indigo-600 hover:underline" href={`mailto:${client.email}`}>{client.email}</a> },
                  { label: "Phone", value: client.phone },
                  {
                    label: "Website",
                    value: client.website && (
                      <a href={client.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-indigo-600 hover:underline">
                        {hostname(client.website)} <ExternalLink className="h-3 w-3" />
                      </a>
                    ),
                  },
                  { label: "GSTIN", value: client.gstin },
                  { label: "Source", value: client.source },
                  { label: "Account manager", value: <PersonChip name={client.account_manager_id ? memberMap.get(client.account_manager_id)?.full_name : null} /> },
                  { label: "Client since", value: formatDate(client.created_at) },
                ]}
              />
              {client.address && <p className="mt-4 whitespace-pre-wrap text-sm text-zinc-600">{client.address}</p>}
              {client.tags.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-1">
                  {client.tags.map((t) => (
                    <Badge key={t}>{t}</Badge>
                  ))}
                </div>
              )}
            </div>
          </Card>
          {client.notes && (
            <Card>
              <CardHeader title="Notes" />
              <p className="whitespace-pre-wrap px-5 py-4 text-sm text-zinc-600">{client.notes}</p>
            </Card>
          )}
          <Link href={`/vault?client=${client.id}`} className="block">
            <Card className="px-5 py-4 text-sm transition hover:border-indigo-200">
              <p className="font-medium text-zinc-900">Credential vault</p>
              <p className="text-xs text-zinc-500">{credCount ?? 0} saved logins for this client →</p>
            </Card>
          </Link>
        </div>
      </div>
    </>
  );
}
