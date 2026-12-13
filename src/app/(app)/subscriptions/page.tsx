import type { Metadata } from "next";
import { ExternalLink, Pencil, Plus, ReceiptText } from "lucide-react";
import { createSubscription, deleteSubscription, logRenewal, updateSubscription } from "@/actions/subscriptions";
import { BarList } from "@/components/bar-list";
import { ActionButton, ConfirmAction } from "@/components/client-bits";
import { AreaField, DateField, FormGrid, MoneyField, NumberField, SelectField, TextField } from "@/components/fields";
import { FormDialog } from "@/components/form-dialog";
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader, PersonChip, StatCard } from "@/components/ui";
import { BILLING_CYCLE_LABEL, BILLING_CYCLES, CYCLE_MONTHS, SUBSCRIPTION_CATEGORIES, SUBSCRIPTION_STATUS_LABEL, SUBSCRIPTION_STATUS_TONE, SUBSCRIPTION_STATUSES } from "@/lib/constants";
import { getMemberOptions, getSettings } from "@/lib/data";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/supabase/server";
import type { MemberLite, Subscription } from "@/lib/types";
import { addDays, byId, cn, formatDate, groupSum, money, relativeDays, todayISO } from "@/lib/utils";

export const metadata: Metadata = { title: "Subscriptions" };

function Fields({ s, members }: { s?: Subscription; members: MemberLite[] }) {
  return (
    <>
      <FormGrid>
        <TextField name="name" label="Tool" required defaultValue={s?.name} placeholder="Figma, Adobe CC, ChatGPT…" />
        <TextField name="vendor" label="Vendor" defaultValue={s?.vendor} />
        <SelectField name="category" label="Category" options={SUBSCRIPTION_CATEGORIES} defaultValue={s?.category ?? "Productivity"} />
        <SelectField name="status" label="Status" options={SUBSCRIPTION_STATUSES} defaultValue={s?.status ?? "active"} />
      </FormGrid>
      <FormGrid cols={3}>
        <MoneyField name="cost" label="Cost per cycle" required defaultValue={s?.cost} />
        <SelectField name="billing_cycle" label="Billed" options={BILLING_CYCLES.map((c) => ({ value: c.value, label: c.label }))} defaultValue={s?.billing_cycle ?? "monthly"} />
        <DateField name="next_renewal" label="Next renewal" defaultValue={s?.next_renewal} />
      </FormGrid>
      <FormGrid cols={3}>
        <NumberField name="seats" label="Seats" min={0} defaultValue={s?.seats ?? 1} />
        <SelectField name="owner_id" label="Owner" options={members.map((m) => ({ value: m.id, label: m.full_name }))} defaultValue={s?.owner_id} placeholder="—" />
        <TextField name="url" label="Login URL" defaultValue={s?.url} />
      </FormGrid>
      <AreaField name="notes" label="Notes" rows={2} defaultValue={s?.notes} />
    </>
  );
}

export default async function SubscriptionsPage() {
  const { supabase, member } = await requireMember("subscriptions.view");
  const [{ currency }, members, { data }] = await Promise.all([
    getSettings(),
    getMemberOptions(),
    supabase.from("subscriptions").select("*").order("status").order("next_renewal", { nullsFirst: false }),
  ]);
  const subs = (data ?? []) as Subscription[];
  const active = subs.filter((s) => s.status === "active");
  const monthly = (s: Subscription) => s.cost / (CYCLE_MONTHS[s.billing_cycle] ?? 1);
  const burn = active.reduce((a, s) => a + monthly(s), 0);
  const today = todayISO();
  const soon = active.filter((s) => s.next_renewal && s.next_renewal <= addDays(today, 30));
  const byCat = [...groupSum(active, (s) => s.category, monthly).entries()].sort((a, b) => b[1] - a[1]);
  const memberMap = byId(members);
  const finance = can(member.role, "finance.manage");

  return (
    <>
      <PageHeader
        title="Software & subscriptions"
        description="Every tool the company pays for — know your monthly burn and never get surprised by a renewal."
        actions={
          <FormDialog
            title="Add subscription"
            wide
            action={createSubscription}
            trigger={
              <Button>
                <Plus className="h-4 w-4" /> Add subscription
              </Button>
            }
          >
            <Fields members={members} />
          </FormDialog>
        }
      />

      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <div className="grid grid-cols-2 gap-4 lg:col-span-2">
          <StatCard label="Monthly burn" value={money(burn, currency)} hint={`${active.length} active tools`} />
          <StatCard label="Yearly cost" value={money(burn * 12, currency)} />
          <StatCard label="Renewing in 30 days" value={soon.length} hint={money(soon.reduce((a, s) => a + s.cost, 0), currency)} />
          <StatCard label="Seats paid for" value={active.reduce((a, s) => a + s.seats, 0)} />
        </div>
        <Card>
          <CardHeader title="Monthly cost by category" />
          <div className="px-5 py-4">
            <BarList items={byCat.map(([label, value]) => ({ label, value }))} currency={currency} color="#6a4ce2" />
          </div>
        </Card>
      </div>

      {subs.length === 0 ? (
        <EmptyState title="No subscriptions tracked" description="Add Figma, Adobe, Elementor, hosting, AI tools and the rest to see what you spend every month." />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Tool</th>
                <th>Category</th>
                <th>Status</th>
                <th>Owner</th>
                <th className="num">Cost</th>
                <th className="num">Per month</th>
                <th>Next renewal</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {subs.map((s) => {
                const due = s.status === "active" && s.next_renewal && s.next_renewal <= addDays(today, 7);
                return (
                  <tr key={s.id} className={s.status !== "active" ? "opacity-60" : undefined}>
                    <td>
                      <p className="flex items-center gap-1.5 font-medium text-zinc-900">
                        {s.name}
                        {s.url && (
                          <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-zinc-400 hover:text-indigo-600">
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {s.vendor ?? ""} {s.seats > 1 && `· ${s.seats} seats`}
                      </p>
                    </td>
                    <td className="text-zinc-600">{s.category}</td>
                    <td>
                      <Badge tone={SUBSCRIPTION_STATUS_TONE[s.status]}>{SUBSCRIPTION_STATUS_LABEL[s.status]}</Badge>
                    </td>
                    <td>
                      <PersonChip name={s.owner_id ? memberMap.get(s.owner_id)?.full_name : null} />
                    </td>
                    <td className="num">
                      {money(s.cost, currency)}
                      <span className="block text-[11px] text-zinc-500">{BILLING_CYCLE_LABEL[s.billing_cycle]}</span>
                    </td>
                    <td className="num">{money(monthly(s), currency)}</td>
                    <td className={cn("whitespace-nowrap", due ? "font-medium text-amber-700" : "text-zinc-600")}>
                      {formatDate(s.next_renewal)}
                      {s.next_renewal && s.status === "active" && <span className="block text-[11px] font-normal">{relativeDays(s.next_renewal)}</span>}
                    </td>
                    <td>
                      <div className="flex justify-end">
                        {finance && s.status === "active" && (
                          <ActionButton variant="ghost" size="icon" title="Log renewal as expense" action={logRenewal.bind(null, s.id)}>
                            <ReceiptText className="h-3.5 w-3.5 text-zinc-500" />
                          </ActionButton>
                        )}
                        <FormDialog
                          title="Edit subscription"
                          wide
                          action={updateSubscription.bind(null, s.id)}
                          trigger={
                            <Button variant="ghost" size="icon" aria-label="Edit">
                              <Pencil className="h-3.5 w-3.5 text-zinc-500" />
                            </Button>
                          }
                        >
                          <Fields s={s} members={members} />
                        </FormDialog>
                        <ConfirmAction title="Delete subscription" description={`Delete “${s.name}”?`} action={deleteSubscription.bind(null, s.id)} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
