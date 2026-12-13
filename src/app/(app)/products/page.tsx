import type { Metadata } from "next";
import { Code2, ExternalLink, Pencil, Plus, Users } from "lucide-react";
import { createProduct, deleteProduct, setProductStatus, updateProduct } from "@/actions/products";
import { ConfirmAction, InlineSelect } from "@/components/client-bits";
import { ProductFields } from "@/components/forms/product-form";
import { FormDialog } from "@/components/form-dialog";
import { Badge, Button, Card, EmptyState, PageHeader, PersonChip, StatCard } from "@/components/ui";
import { PRICING_MODEL_LABEL, PRODUCT_STATUSES } from "@/lib/constants";
import { getMemberOptions, getSettings } from "@/lib/data";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/supabase/server";
import type { Product } from "@/lib/types";
import { addMonths, byId, formatDate, groupSum, hostname, money, monthStart, num, todayISO } from "@/lib/utils";

export const metadata: Metadata = { title: "Products & tools" };

const ORDER = ["live", "beta", "building", "idea", "paused", "sunset"];

export default async function ProductsPage() {
  const { supabase, member } = await requireMember();
  const manage = can(member.role, "products.manage");
  const finance = can(member.role, "finance.view");
  const [{ currency }, members, { data }] = await Promise.all([getSettings(), getMemberOptions(), supabase.from("products").select("*").order("name")]);
  const products = ((data ?? []) as Product[]).sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const memberMap = byId(members);

  const yearAgo = addMonths(monthStart(todayISO()), -11);
  const { data: pay } = finance
    ? await supabase.from("payments").select("product_id, amount").eq("source", "product").gte("received_on", yearAgo)
    : { data: [] as { product_id: string; amount: number }[] };
  const revenue = groupSum(pay ?? [], (p) => p.product_id ?? "", (p) => p.amount);

  const live = products.filter((p) => ["live", "beta"].includes(p.status));
  const mrr = live.reduce((a, p) => a + p.mrr, 0);

  return (
    <>
      <PageHeader
        title="Products & tools"
        description="AI tools, SaaS, apps and templates the company builds and sells — your own revenue engine beyond client work."
        actions={
          manage && (
            <FormDialog
              title="New product"
              wide
              action={createProduct}
              trigger={
                <Button>
                  <Plus className="h-4 w-4" /> New product
                </Button>
              }
            >
              <ProductFields members={members} />
            </FormDialog>
          )
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Live & beta" value={live.length} hint={`${products.filter((p) => ["building", "idea"].includes(p.status)).length} in the works`} />
        <StatCard label="Product MRR" value={money(mrr, currency)} hint={`${money(mrr * 12, currency)} ARR`} />
        <StatCard label="Active users" value={num(live.reduce((a, p) => a + p.active_users, 0))} />
        {finance && <StatCard label="Product revenue (12 mo)" value={money([...revenue.values()].reduce((a, b) => a + b, 0), currency)} href="/payments?source=product" />}
      </div>

      {products.length === 0 ? (
        <EmptyState title="No products yet" description="List the AI tools, plugins and SaaS products your team has built — track stage, users and MRR." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {products.map((p) => (
            <Card key={p.id} className="flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-indigo-600">{p.type}</p>
                  <h3 className="mt-0.5 font-semibold text-zinc-900">{p.name}</h3>
                  {p.tagline && <p className="mt-1 text-sm text-zinc-500">{p.tagline}</p>}
                </div>
                <InlineSelect value={p.status} options={PRODUCT_STATUSES} onChange={setProductStatus.bind(null, p.id)} disabled={!manage} label="Stage" />
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-zinc-50 p-3 text-center">
                <div>
                  <p className="text-[11px] text-zinc-500">MRR</p>
                  <p className="text-sm font-semibold tabular-nums">{money(p.mrr, currency)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-500">Users</p>
                  <p className="flex items-center justify-center gap-1 text-sm font-semibold tabular-nums">
                    <Users className="h-3 w-3 text-zinc-400" />
                    {num(p.active_users)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-500">{finance ? "12-mo revenue" : "Price"}</p>
                  <p className="text-sm font-semibold tabular-nums">{finance ? money(revenue.get(p.id) ?? 0, currency) : money(p.price, currency)}</p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1">
                <Badge tone="blue">{PRICING_MODEL_LABEL[p.pricing_model]}</Badge>
                {p.price > 0 && <Badge>{money(p.price, currency)}</Badge>}
                {p.tech_stack.map((t) => (
                  <Badge key={t}>{t}</Badge>
                ))}
              </div>

              <div className="mt-3 space-y-1 text-xs text-zinc-500">
                {p.url && (
                  <a href={p.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:text-indigo-600">
                    <ExternalLink className="h-3 w-3" /> {hostname(p.url)}
                  </a>
                )}
                {p.repo_url && (
                  <a href={p.repo_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:text-indigo-600">
                    <Code2 className="h-3 w-3" /> {hostname(p.repo_url)}
                  </a>
                )}
                {p.launched_on && <p>Launched {formatDate(p.launched_on)}</p>}
              </div>
              {p.description && <p className="mt-3 line-clamp-3 whitespace-pre-wrap text-xs text-zinc-600">{p.description}</p>}

              <div className="min-h-4 flex-1" />
              <div className="flex items-center justify-between border-t border-zinc-100 pt-3">
                <PersonChip name={p.owner_id ? memberMap.get(p.owner_id)?.full_name : null} />
                {manage && (
                  <div className="flex">
                    <FormDialog
                      title="Edit product"
                      wide
                      action={updateProduct.bind(null, p.id)}
                      trigger={
                        <Button variant="ghost" size="icon" aria-label="Edit">
                          <Pencil className="h-3.5 w-3.5 text-zinc-500" />
                        </Button>
                      }
                    >
                      <ProductFields p={p} members={members} />
                    </FormDialog>
                    <ConfirmAction title="Delete product" description={`Delete “${p.name}”? Recorded revenue stays (unlinked).`} action={deleteProduct.bind(null, p.id)} />
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
