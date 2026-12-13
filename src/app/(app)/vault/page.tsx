import type { Metadata } from "next";
import { Plus, Search, ShieldCheck } from "lucide-react";
import { createCredential } from "@/actions/credentials";
import { CredentialCard, CredentialFields } from "@/components/credential-card";
import { FilterForm } from "@/components/filter-form";
import { FormDialog } from "@/components/form-dialog";
import { Button, EmptyState, Input, PageHeader, Select, StatCard } from "@/components/ui";
import { CREDENTIAL_KINDS } from "@/lib/constants";
import { getClientOptions, getProjectOptions } from "@/lib/data";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/supabase/server";
import type { Credential, CredentialShare } from "@/lib/types";
import { byId, escapeFilter } from "@/lib/utils";

export const metadata: Metadata = { title: "Credential vault" };

export default async function VaultPage({ searchParams }: { searchParams: Promise<{ q?: string; client?: string; kind?: string }> }) {
  const { supabase, member } = await requireMember();
  const sp = await searchParams;
  const manage = can(member.role, "vault.manage");
  const [clients, projects] = await Promise.all([getClientOptions(), getProjectOptions()]);

  let q = supabase.from("credentials").select("*").order("label");
  if (sp.client === "internal") q = q.is("client_id", null);
  else if (sp.client) q = q.eq("client_id", sp.client);
  if (sp.kind) q = q.eq("kind", sp.kind);
  if (sp.q) {
    const t = escapeFilter(sp.q);
    q = q.or(`label.ilike.%${t}%,username.ilike.%${t}%,login_url.ilike.%${t}%`);
  }
  const [{ data }, { data: shareRows }] = await Promise.all([q, supabase.from("credential_shares").select("*").order("shared_at", { ascending: false })]);
  const creds = (data ?? []) as Credential[];
  const shares = (shareRows ?? []) as CredentialShare[];
  const byCred = new Map<string, CredentialShare[]>();
  for (const s of shares) byCred.set(s.credential_id, [...(byCred.get(s.credential_id) ?? []), s]);
  const clientMap = byId(clients);
  const credMap = byId(creds);
  const activeShares = shares.filter((s) => !s.revoked_at);
  const stale = shares.filter((s) => {
    const c = credMap.get(s.credential_id);
    return s.revoked_at && c && new Date(c.last_rotated_at) < new Date(s.revoked_at);
  });

  // Group by client
  const groups = new Map<string, Credential[]>();
  for (const c of creds) {
    const k = c.client_id ? (clientMap.get(c.client_id)?.name ?? "Unknown client") : "Company / internal";
    groups.set(k, [...(groups.get(k) ?? []), c]);
  }

  return (
    <>
      <PageHeader
        title="Credential vault"
        description="Client and company logins, encrypted. Every reveal and share is recorded in the activity log."
        actions={
          manage && (
            <FormDialog
              title="Save a login"
              wide
              action={createCredential}
              trigger={
                <Button>
                  <Plus className="h-4 w-4" /> Add credential
                </Button>
              }
            >
              <CredentialFields clients={clients} projects={projects} />
            </FormDialog>
          )
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Saved logins" value={creds.length} icon={ShieldCheck} />
        <StatCard label="Active shares" value={activeShares.length} hint="people outside who have access" />
        <StatCard label="Revoked, not rotated" value={stale.length} hint={stale.length ? "change these passwords" : "all clear"} />
        <StatCard label="Clients covered" value={new Set(creds.map((c) => c.client_id).filter(Boolean)).size} />
      </div>

      <FilterForm className="mb-5 flex flex-wrap gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-zinc-400" />
          <Input name="q" defaultValue={sp.q} placeholder="Search label, username, URL…" className="pl-8" />
        </div>
        <Select name="client" defaultValue={sp.client ?? ""} className="w-48">
          <option value="">All clients</option>
          <option value="internal">Company / internal</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Select name="kind" defaultValue={sp.kind ?? ""} className="w-44">
          <option value="">All types</option>
          {CREDENTIAL_KINDS.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </Select>
      </FilterForm>

      {creds.length === 0 ? (
        <EmptyState title="No credentials found" description="Store WP admin, Shopify, hosting, DNS and tool logins here instead of chat threads." />
      ) : (
        <div className="space-y-8">
          {[...groups.entries()].map(([name, items]) => (
            <section key={name}>
              <h2 className="mb-3 text-sm font-semibold text-zinc-900">
                {name} <span className="font-normal text-zinc-400">· {items.length}</span>
              </h2>
              <div className="grid gap-4 xl:grid-cols-2">
                {items.map((c) => (
                  <CredentialCard
                    key={c.id}
                    credential={c}
                    shares={byCred.get(c.id) ?? []}
                    clientName={c.client_id ? clientMap.get(c.client_id)?.name : undefined}
                    manage={manage}
                    clients={clients}
                    projects={projects}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
