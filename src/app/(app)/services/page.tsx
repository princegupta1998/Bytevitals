import type { Metadata } from "next";
import { Archive, ArchiveRestore, Check, Clock, Pencil, Plus } from "lucide-react";
import { createService, deleteService, toggleService, updateService } from "@/actions/services";
import { ActionButton, ConfirmAction } from "@/components/client-bits";
import { FilterForm } from "@/components/filter-form";
import { ServiceFields } from "@/components/forms/service-form";
import { FormDialog } from "@/components/form-dialog";
import { Badge, Button, Card, EmptyState, PageHeader, Select } from "@/components/ui";
import { BILLING_LABEL, SERVICE_CATEGORIES } from "@/lib/constants";
import { getSettings } from "@/lib/data";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/supabase/server";
import type { Service } from "@/lib/types";
import { money } from "@/lib/utils";

export const metadata: Metadata = { title: "Services & pricing" };

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ category?: string; show?: string }> }) {
  const { supabase, member } = await requireMember();
  const sp = await searchParams;
  const { currency } = await getSettings();
  const manage = can(member.role, "catalog.manage");

  let q = supabase.from("services").select("*").order("category").order("sort_order").order("name");
  if (sp.category) q = q.eq("category", sp.category);
  if (sp.show !== "all") q = q.eq("is_active", true);
  const { data } = await q;
  const services = (data ?? []) as Service[];

  const groups = new Map<string, Service[]>();
  for (const s of services) groups.set(s.category, [...(groups.get(s.category) ?? []), s]);

  const unitLabel = (s: Service) =>
    s.unit ? s.unit : s.billing_type === "monthly" ? "per month" : s.billing_type === "hourly" ? "per hour" : s.billing_type === "per_unit" ? "per unit" : "one-time";

  return (
    <>
      <PageHeader
        title="Services & pricing"
        description="Your rate card. Every package here can be added to an invoice in one click."
        actions={
          manage && (
            <FormDialog
              title="New service"
              wide
              action={createService}
              trigger={
                <Button>
                  <Plus className="h-4 w-4" /> New service
                </Button>
              }
            >
              <ServiceFields />
            </FormDialog>
          )
        }
      />

      <FilterForm className="mb-5 flex flex-wrap gap-2">
        <Select name="category" defaultValue={sp.category ?? ""} className="w-56">
          <option value="">All categories</option>
          {SERVICE_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
        <Select name="show" defaultValue={sp.show ?? ""} className="w-44">
          <option value="">Active only</option>
          <option value="all">Include archived</option>
        </Select>
      </FilterForm>

      {services.length === 0 ? (
        <EmptyState title="No services yet" description="Add your packages — websites, Shopify stores, SEO retainers, logo design, photoshoots — with prices." />
      ) : (
        <div className="space-y-8">
          {[...groups.entries()].map(([category, items]) => (
            <section key={category}>
              <h2 className="mb-3 text-sm font-semibold text-zinc-900">
                {category} <span className="font-normal text-zinc-400">· {items.length}</span>
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((s) => {
                  const margin = s.price > 0 ? ((s.price - s.cost_estimate) / s.price) * 100 : 0;
                  return (
                    <Card key={s.id} className={`flex flex-col p-5 ${s.is_active ? "" : "opacity-60"}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-semibold text-zinc-900">{s.name}</h3>
                          {s.description && <p className="mt-1 text-xs text-zinc-500">{s.description}</p>}
                        </div>
                        {!s.is_active && <Badge>Archived</Badge>}
                      </div>
                      <div className="mt-4 flex items-baseline gap-1.5">
                        <span className="text-2xl font-semibold tracking-tight tabular-nums">{money(s.price, currency)}</span>
                        <span className="text-xs text-zinc-500">{unitLabel(s)}</span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <Badge tone="blue">{BILLING_LABEL[s.billing_type]}</Badge>
                        {s.delivery_days != null && (
                          <Badge>
                            <Clock className="h-3 w-3" /> {s.delivery_days} days
                          </Badge>
                        )}
                        {manage && s.cost_estimate > 0 && <Badge tone={margin >= 50 ? "green" : margin >= 30 ? "amber" : "red"}>{margin.toFixed(0)}% margin</Badge>}
                      </div>
                      {s.features.length > 0 && (
                        <ul className="mt-4 space-y-1.5 text-sm text-zinc-600">
                          {s.features.map((f) => (
                            <li key={f} className="flex gap-2">
                              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                              {f}
                            </li>
                          ))}
                        </ul>
                      )}
                      <div className="min-h-4 flex-1" />
                      {manage && (
                        <div className="flex items-center justify-end gap-1 border-t border-zinc-100 pt-3">
                          <ActionButton
                            variant="ghost"
                            size="icon"
                            title={s.is_active ? "Archive" : "Restore"}
                            action={toggleService.bind(null, s.id, !s.is_active)}
                          >
                            {s.is_active ? <Archive className="h-3.5 w-3.5 text-zinc-500" /> : <ArchiveRestore className="h-3.5 w-3.5 text-zinc-500" />}
                          </ActionButton>
                          <FormDialog
                            title="Edit service"
                            wide
                            action={updateService.bind(null, s.id)}
                            trigger={
                              <Button variant="ghost" size="icon" aria-label="Edit">
                                <Pencil className="h-3.5 w-3.5 text-zinc-500" />
                              </Button>
                            }
                          >
                            <ServiceFields s={s} />
                          </FormDialog>
                          <ConfirmAction
                            title="Delete service"
                            description={`Delete “${s.name}”? Invoices that used it keep their line items. Consider archiving instead.`}
                            action={deleteService.bind(null, s.id)}
                          />
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
