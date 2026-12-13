import type { Metadata } from "next";
import Link from "next/link";
import { FilterForm } from "@/components/filter-form";
import { Avatar, Badge, Card, EmptyState, Input, PageHeader, Select } from "@/components/ui";
import { getMemberOptions } from "@/lib/data";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/supabase/server";
import type { ActivityEntry } from "@/lib/types";
import { byId, formatDate, TZ } from "@/lib/utils";

export const metadata: Metadata = { title: "Activity log" };

const ENTITIES = ["client", "lead", "project", "task", "time_entry", "service", "product", "invoice", "payment", "expense", "subscription", "payroll", "member", "credential", "share", "settings", "export"];
const HREF: Record<string, string> = { client: "/clients/", project: "/projects/", invoice: "/invoices/", member: "/team/" };
const TONE: Record<string, "red" | "green" | "amber" | "blue" | "zinc" | "violet"> = {
  created: "green",
  deleted: "red",
  revealed: "amber",
  shared: "violet",
  revoked: "amber",
  paid: "green",
  approved: "green",
  rejected: "red",
  won: "green",
  deactivated: "red",
};

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ entity?: string; actor?: string; from?: string; to?: string; page?: string }> }) {
  const { supabase, member } = await requireMember();
  const sp = await searchParams;
  const all = can(member.role, "activity.viewAll");
  const members = await getMemberOptions();
  const page = Math.max(1, Number(sp.page) || 1);
  const size = 100;

  let q = supabase.from("activity_log").select("*", { count: "exact" }).order("created_at", { ascending: false }).range((page - 1) * size, page * size - 1);
  if (sp.entity) q = q.eq("entity_type", sp.entity);
  if (sp.actor) q = q.eq("actor_id", sp.actor);
  if (sp.from) q = q.gte("created_at", `${sp.from}T00:00:00+05:30`);
  if (sp.to) q = q.lte("created_at", `${sp.to}T23:59:59+05:30`);
  const { data, count } = await q;
  const rows = (data ?? []) as ActivityEntry[];
  const memberMap = byId(members);
  const day = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(iso));
  const time = (iso: string) => new Intl.DateTimeFormat("en-IN", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  const groups = new Map<string, ActivityEntry[]>();
  for (const r of rows) groups.set(day(r.created_at), [...(groups.get(day(r.created_at)) ?? []), r]);
  const qs = (p: number) => {
    const u = new URLSearchParams(Object.entries(sp).filter(([k, v]) => k !== "page" && v) as [string, string][]);
    u.set("page", String(p));
    return `/activity?${u}`;
  };

  return (
    <>
      <PageHeader
        title="Activity log"
        description={all ? "An append-only audit trail of everything that happens in the company panel." : "Your own actions. Founders and admins see the whole company's log."}
      />
      <FilterForm className="mb-5 flex flex-wrap items-center gap-2">
        <Select name="entity" defaultValue={sp.entity ?? ""} className="w-44">
          <option value="">Everything</option>
          {ENTITIES.map((e) => (
            <option key={e} value={e}>
              {e.replace("_", " ")}
            </option>
          ))}
        </Select>
        {all && (
          <Select name="actor" defaultValue={sp.actor ?? ""} className="w-44">
            <option value="">Anyone</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name}
              </option>
            ))}
          </Select>
        )}
        <Input type="date" name="from" defaultValue={sp.from} className="w-40" aria-label="From" />
        <span className="text-zinc-400">→</span>
        <Input type="date" name="to" defaultValue={sp.to} className="w-40" aria-label="To" />
      </FilterForm>

      {rows.length === 0 ? (
        <EmptyState title="No activity" />
      ) : (
        <div className="space-y-6">
          {[...groups.entries()].map(([d, items]) => (
            <section key={d}>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">{formatDate(d)}</h2>
              <Card>
                <ul className="divide-y divide-zinc-100">
                  {items.map((r) => {
                    const actor = r.actor_id ? memberMap.get(r.actor_id)?.full_name : null;
                    const href = r.entity_id && HREF[r.entity_type] ? `${HREF[r.entity_type]}${r.entity_id}` : null;
                    return (
                      <li key={r.id} className="flex items-start gap-3 px-4 py-2.5 text-sm">
                        <Avatar name={actor ?? "System"} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="text-zinc-800">
                            <span className="font-medium">{actor ?? "Former member"}</span>{" "}
                            {href ? (
                              <Link href={href} className="hover:text-indigo-600 hover:underline">
                                {r.summary}
                              </Link>
                            ) : (
                              r.summary
                            )}
                          </p>
                          <p className="mt-0.5 flex items-center gap-2 text-xs text-zinc-500">
                            {time(r.created_at)} <Badge tone={TONE[r.action] ?? "zinc"}>{r.entity_type.replace("_", " ")} · {r.action.replace("_", " ")}</Badge>
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </section>
          ))}
          <div className="flex items-center justify-between text-sm text-zinc-500">
            <span>
              Showing {(page - 1) * size + 1}–{(page - 1) * size + rows.length} of {count ?? rows.length}
            </span>
            <div className="flex gap-3">
              {page > 1 && <Link href={qs(page - 1)} className="font-medium text-indigo-600 hover:underline">← Newer</Link>}
              {(count ?? 0) > page * size && <Link href={qs(page + 1)} className="font-medium text-indigo-600 hover:underline">Older →</Link>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
