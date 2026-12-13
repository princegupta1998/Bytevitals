import type { Metadata } from "next";
import { CalendarClock, Pencil, Plus } from "lucide-react";
import { convertLead, createLead, deleteLead, setLeadStage, updateLead } from "@/actions/leads";
import { ConfirmAction, InlineSelect } from "@/components/client-bits";
import { LeadFields } from "@/components/forms/lead-form";
import { FormDialog } from "@/components/form-dialog";
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, LinkTabs, PageHeader, PersonChip, StatCard } from "@/components/ui";
import { LEAD_STAGE_LABEL, LEAD_STAGE_TONE, LEAD_STAGES } from "@/lib/constants";
import { getClientOptions, getMemberOptions, getServiceOptions, getSettings } from "@/lib/data";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/supabase/server";
import type { Lead } from "@/lib/types";
import { byId, cn, formatDate, money, monthKey, relativeDays, todayISO, TZ } from "@/lib/utils";
import { ConvertLeadDialog } from "./convert-dialog";

export const metadata: Metadata = { title: "Leads & pipeline" };

const OPEN = ["new", "contacted", "qualified", "proposal", "negotiation"] as const;

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { supabase, member } = await requireMember();
  const { view = "board" } = await searchParams;
  const manage = can(member.role, "crm.manage");
  const [{ currency }, members, services, clients, { data }] = await Promise.all([
    getSettings(),
    getMemberOptions(),
    getServiceOptions(),
    getClientOptions(),
    supabase.from("leads").select("*").order("updated_at", { ascending: false }).limit(2000),
  ]);
  const leads = (data ?? []) as Lead[];
  const memberMap = byId(members);
  const serviceMap = byId(services);
  const today = todayISO();
  const thisMonth = monthKey(today);

  const open = leads.filter((l) => (OPEN as readonly string[]).includes(l.stage));
  const won = leads.filter((l) => l.stage === "won");
  const lost = leads.filter((l) => l.stage === "lost");
  const wonThisMonth = won.filter((l) => monthKey(new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(l.closed_at ?? l.updated_at))) === thisMonth);
  const pipeline = open.reduce((a, l) => a + l.estimated_value, 0);
  const weighted = open.reduce((a, l) => a + (l.estimated_value * l.probability) / 100, 0);
  const winRate = won.length + lost.length ? (won.length / (won.length + lost.length)) * 100 : null;
  const dueFollowUps = open.filter((l) => l.next_follow_up && l.next_follow_up <= today).length;

  const editDialog = (l: Lead) => (
    <FormDialog
      title="Edit lead"
      wide
      action={updateLead.bind(null, l.id)}
      trigger={
        <Button variant="ghost" size="icon" aria-label="Edit lead">
          <Pencil className="h-3.5 w-3.5 text-zinc-500" />
        </Button>
      }
    >
      <LeadFields l={l} members={members} services={services} />
    </FormDialog>
  );

  return (
    <>
      <PageHeader
        title="Leads & pipeline"
        description="Track every enquiry from first message to signed deal."
        actions={
          manage && (
            <FormDialog
              title="New lead"
              wide
              action={createLead}
              trigger={
                <Button>
                  <Plus className="h-4 w-4" /> New lead
                </Button>
              }
            >
              <LeadFields members={members} services={services} />
            </FormDialog>
          )
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Open pipeline" value={money(pipeline, currency)} hint={`${open.length} open deals`} />
        <StatCard label="Weighted forecast" value={money(weighted, currency)} hint="value × win chance" />
        <StatCard label="Won this month" value={money(wonThisMonth.reduce((a, l) => a + l.estimated_value, 0), currency)} hint={`${wonThisMonth.length} deals`} />
        <StatCard label="Win rate" value={winRate == null ? "—" : `${winRate.toFixed(0)}%`} hint={dueFollowUps ? `${dueFollowUps} follow-ups due` : "all follow-ups on track"} />
      </div>

      <LinkTabs
        active={view}
        tabs={[
          { key: "board", href: "/leads", label: "Board", count: open.length },
          { key: "won", href: "/leads?view=won", label: "Won", count: won.length },
          { key: "lost", href: "/leads?view=lost", label: "Lost", count: lost.length },
        ]}
      />

      {view === "board" ? (
        leads.length === 0 ? (
          <EmptyState title="No leads yet" description="Add enquiries from your website, Instagram, referrals or Upwork and move them across the board." />
        ) : (
          <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
            {OPEN.map((stage) => {
              const items = open.filter((l) => l.stage === stage);
              const total = items.reduce((a, l) => a + l.estimated_value, 0);
              return (
                <div key={stage} className="w-72 shrink-0">
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="flex items-center gap-2 text-sm font-semibold text-zinc-800">
                      {LEAD_STAGE_LABEL[stage]} <span className="rounded-full bg-zinc-200 px-1.5 text-xs text-zinc-600">{items.length}</span>
                    </span>
                    <span className="text-xs tabular-nums text-zinc-500">{money(total, currency)}</span>
                  </div>
                  <div className="space-y-2 rounded-xl bg-zinc-100/70 p-2">
                    {items.length === 0 && <p className="py-6 text-center text-xs text-zinc-400">Empty</p>}
                    {items.map((l) => {
                      const overdue = l.next_follow_up && l.next_follow_up < today;
                      const owner = l.owner_id ? memberMap.get(l.owner_id)?.full_name : null;
                      return (
                        <Card key={l.id} className="p-3">
                          <p className="text-sm font-medium leading-snug text-zinc-900">{l.title}</p>
                          <p className="mt-0.5 text-xs text-zinc-500">{[l.company, l.contact_name].filter(Boolean).join(" · ") || "—"}</p>
                          {l.service_id && serviceMap.get(l.service_id) && (
                            <p className="mt-1 truncate text-xs text-indigo-600">{serviceMap.get(l.service_id)!.category}</p>
                          )}
                          <div className="mt-2 flex items-center justify-between">
                            <span className="text-sm font-semibold tabular-nums">{money(l.estimated_value, currency)}</span>
                            <span className="text-xs text-zinc-500">{l.probability}%</span>
                          </div>
                          {l.next_follow_up && (
                            <p className={cn("mt-1.5 flex items-center gap-1 text-xs", overdue ? "font-medium text-red-600" : "text-zinc-500")}>
                              <CalendarClock className="h-3 w-3" /> Follow up {relativeDays(l.next_follow_up)}
                            </p>
                          )}
                          <div className="mt-2 flex items-center justify-between border-t border-zinc-100 pt-2">
                            <div className="flex items-center gap-1.5">
                              {owner && <Avatar name={owner} size="xs" />}
                              {manage && (
                                <InlineSelect value={l.stage} options={LEAD_STAGES} onChange={setLeadStage.bind(null, l.id)} label="Move stage" />
                              )}
                            </div>
                            {manage && (
                              <div className="flex items-center">
                                <ConvertLeadDialog lead={l} clients={clients} action={convertLead.bind(null, l.id)} />
                                {editDialog(l)}
                                <ConfirmAction title="Delete lead" description={`Delete “${l.title}”? This can't be undone.`} action={deleteLead.bind(null, l.id)} />
                              </div>
                            )}
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <Card>
          <CardHeader
            title={view === "won" ? "Won deals" : "Lost deals"}
            description={money((view === "won" ? won : lost).reduce((a, l) => a + l.estimated_value, 0), currency)}
          />
          {(view === "won" ? won : lost).length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-zinc-500">Nothing here yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-zinc-500">
                    <th className="px-5 py-2 font-medium">Deal</th>
                    <th className="px-3 py-2 font-medium">Owner</th>
                    <th className="px-3 py-2 font-medium">Closed</th>
                    <th className="px-3 py-2 font-medium">{view === "lost" ? "Reason" : "Stage"}</th>
                    <th className="px-3 py-2 text-right font-medium">Value</th>
                    <th />
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {(view === "won" ? won : lost).map((l) => (
                    <tr key={l.id}>
                      <td className="px-5 py-2.5">
                        <p className="font-medium text-zinc-900">{l.title}</p>
                        <p className="text-xs text-zinc-500">{l.company ?? l.contact_name}</p>
                      </td>
                      <td className="px-3 py-2.5">
                        <PersonChip name={l.owner_id ? memberMap.get(l.owner_id)?.full_name : null} />
                      </td>
                      <td className="px-3 py-2.5 text-zinc-500">{formatDate(l.closed_at ?? l.updated_at)}</td>
                      <td className="px-3 py-2.5 text-zinc-600">
                        {view === "lost" ? l.lost_reason ?? "—" : <Badge tone={LEAD_STAGE_TONE[l.stage]}>{LEAD_STAGE_LABEL[l.stage]}</Badge>}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{money(l.estimated_value, currency)}</td>
                      <td className="px-3 py-2.5 text-right">
                        {manage && (
                          <div className="flex justify-end">
                            {editDialog(l)}
                            <ConfirmAction title="Delete lead" description={`Delete “${l.title}”?`} action={deleteLead.bind(null, l.id)} />
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </>
  );
}
