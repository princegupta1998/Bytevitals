import type { Metadata } from "next";
import { Check, ExternalLink, Pencil, Plus, Repeat, X } from "lucide-react";
import { createExpense, deleteExpense, reviewExpense, updateExpense } from "@/actions/expenses";
import { BarList } from "@/components/bar-list";
import { ActionButton, ConfirmAction } from "@/components/client-bits";
import { FilterForm } from "@/components/filter-form";
import { ExpenseFields } from "@/components/forms/expense-form";
import { FormDialog } from "@/components/form-dialog";
import { Badge, Button, Card, CardHeader, EmptyState, Input, LinkTabs, PageHeader, PersonChip, Progress, Select, StatCard } from "@/components/ui";
import { COUNTED_EXPENSE_STATUSES, EXPENSE_CATEGORIES, EXPENSE_STATUS_LABEL, EXPENSE_STATUS_TONE } from "@/lib/constants";
import { getMemberOptions, getProjectOptions, getSettings } from "@/lib/data";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/supabase/server";
import type { Expense } from "@/lib/types";
import { addMonths, byId, formatDate, groupSum, money, monthStart, pctChange, sum, todayISO } from "@/lib/utils";

export const metadata: Metadata = { title: "Expenses" };

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ tab?: string; category?: string; from?: string; to?: string }> }) {
  const { supabase, member } = await requireMember();
  const sp = await searchParams;
  const finance = can(member.role, "expenses.approve");
  const tab = finance ? (sp.tab ?? "all") : "mine";
  const [settings, members, projects] = await Promise.all([getSettings(), getMemberOptions(), getProjectOptions()]);
  const cur = settings.currency;
  const today = todayISO();
  const thisMonth = monthStart(today);
  const lastMonth = addMonths(thisMonth, -1);
  const from = sp.from ?? (tab === "pending" ? "2000-01-01" : addMonths(thisMonth, -2));
  const to = sp.to ?? today;

  let q = supabase.from("expenses").select("*").order("spent_on", { ascending: false }).order("created_at", { ascending: false });
  if (tab === "mine") q = q.eq("submitted_by", member.id);
  if (tab === "pending") q = q.eq("status", "pending");
  else q = q.gte("spent_on", from).lte("spent_on", to);
  if (sp.category) q = q.eq("category", sp.category);

  const [{ data }, recentRes, pendingRes] = await Promise.all([
    q.limit(500),
    finance ? supabase.from("expenses").select("amount, spent_on, category, is_recurring").in("status", COUNTED_EXPENSE_STATUSES).gte("spent_on", lastMonth) : Promise.resolve({ data: [] }),
    finance ? supabase.from("expenses").select("amount").eq("status", "pending") : Promise.resolve({ data: [] }),
  ]);
  const rows = (data ?? []) as Expense[];
  const recent = (recentRes.data ?? []) as Pick<Expense, "amount" | "spent_on" | "category" | "is_recurring">[];
  const pending = pendingRes.data ?? [];
  const memberMap = byId(members);
  const projectMap = byId(projects);

  const thisM = recent.filter((e) => e.spent_on >= thisMonth);
  const spendThis = sum(thisM, (e) => e.amount);
  const spendLast = sum(recent.filter((e) => e.spent_on < thisMonth), (e) => e.amount);
  const budget = settings.monthly_expense_budget;
  const byCat = [...groupSum(thisM, (e) => e.category, (e) => e.amount).entries()].sort((a, b) => b[1] - a[1]);

  const tabs = finance
    ? [
        { key: "all", label: "All expenses", href: "/expenses" },
        { key: "pending", label: "Needs approval", href: "/expenses?tab=pending", count: pending.length },
        { key: "mine", label: "Submitted by me", href: "/expenses?tab=mine" },
      ]
    : [{ key: "mine", label: "My expense claims", href: "/expenses" }];

  return (
    <>
      <PageHeader
        title="Expenses"
        description={finance ? "Every rupee out — approve team claims, track spend by category and stay within budget." : "Submit expense claims for approval and track their status."}
        actions={
          <FormDialog
            title={finance ? "Add expense" : "Submit expense claim"}
            wide
            action={createExpense}
            trigger={
              <Button>
                <Plus className="h-4 w-4" /> {finance ? "Add expense" : "Submit claim"}
              </Button>
            }
          >
            <ExpenseFields projects={projects} canApprove={finance} />
          </FormDialog>
        }
      />

      {finance && (
        <div className="mb-6 grid gap-6 lg:grid-cols-3">
          <div className="grid grid-cols-2 gap-4 lg:col-span-2">
            <StatCard label="Spent this month" value={money(spendThis, cur)} change={pctChange(spendThis, spendLast)} invertChange />
            <StatCard
              label="Monthly budget"
              value={budget ? `${Math.round((spendThis / budget) * 100)}%` : "Not set"}
              hint={
                budget ? (
                  <span className="block w-full">
                    <Progress value={(spendThis / budget) * 100} tone={spendThis > budget ? "red" : spendThis > budget * 0.85 ? "amber" : "green"} className="mt-1" />
                    <span className="mt-1 block">
                      {money(spendThis, cur)} of {money(budget, cur)}
                    </span>
                  </span>
                ) : (
                  "Set it in Settings"
                )
              }
            />
            <StatCard label="Awaiting approval" value={money(sum(pending, (p) => p.amount), cur)} hint={`${pending.length} claims`} href="/expenses?tab=pending" />
            <StatCard label="Recurring this month" value={money(sum(thisM.filter((e) => e.is_recurring), (e) => e.amount), cur)} hint="rent, salaries, tools…" />
          </div>
          <Card>
            <CardHeader title="This month by category" />
            <div className="px-5 py-4">
              <BarList items={byCat.slice(0, 7).map(([label, value]) => ({ label, value }))} currency={cur} color="#f47230" emptyText="No spend recorded this month" />
            </div>
          </Card>
        </div>
      )}

      <LinkTabs active={tab} tabs={tabs} />

      <FilterForm className="mb-4 flex flex-wrap items-center gap-2">
        {tab !== "all" && <input type="hidden" name="tab" value={tab} />}
        {tab !== "pending" && (
          <>
            <Input type="date" name="from" defaultValue={from} className="w-40" aria-label="From" />
            <span className="text-zinc-400">→</span>
            <Input type="date" name="to" defaultValue={to} className="w-40" aria-label="To" />
          </>
        )}
        <Select name="category" defaultValue={sp.category ?? ""} className="w-52">
          <option value="">All categories</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
      </FilterForm>

      {rows.length === 0 ? (
        <EmptyState title={tab === "pending" ? "Nothing waiting for approval" : "No expenses here"} description="Add costs as they happen — ads, tools, freelancers, travel — to see true profit." />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Expense</th>
                <th>Category</th>
                <th>Project</th>
                <th>Submitted by</th>
                <th>Status</th>
                <th className="num">Amount</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => {
                const canEdit = finance || (e.submitted_by === member.id && e.status === "pending");
                return (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap text-zinc-600">{formatDate(e.spent_on)}</td>
                    <td className="max-w-xs">
                      <p className="flex items-center gap-1.5 font-medium text-zinc-900">
                        {e.description}
                        {e.is_recurring && <Repeat className="h-3 w-3 shrink-0 text-zinc-400" aria-label="Recurring" />}
                        {e.receipt_url && (
                          <a href={e.receipt_url} target="_blank" rel="noopener noreferrer" title="Receipt" className="text-indigo-600">
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </p>
                      {e.vendor && <p className="text-xs text-zinc-500">{e.vendor}</p>}
                    </td>
                    <td className="text-zinc-600">{e.category}</td>
                    <td className="text-zinc-600">{e.project_id ? projectMap.get(e.project_id)?.name : "—"}</td>
                    <td>
                      <PersonChip name={e.submitted_by ? memberMap.get(e.submitted_by)?.full_name : null} />
                    </td>
                    <td>
                      <Badge tone={EXPENSE_STATUS_TONE[e.status]}>{EXPENSE_STATUS_LABEL[e.status]}</Badge>
                    </td>
                    <td className="num font-medium">{money(e.amount, cur, { decimals: true })}</td>
                    <td>
                      <div className="flex justify-end">
                        {finance && e.status === "pending" && (
                          <>
                            <ActionButton variant="ghost" size="icon" title="Approve" action={reviewExpense.bind(null, e.id, "approved")}>
                              <Check className="h-4 w-4 text-emerald-600" />
                            </ActionButton>
                            <ActionButton variant="ghost" size="icon" title="Reject" action={reviewExpense.bind(null, e.id, "rejected")}>
                              <X className="h-4 w-4 text-red-600" />
                            </ActionButton>
                          </>
                        )}
                        {finance && e.status === "approved" && e.payment_method?.toLowerCase().includes("personal") && (
                          <ActionButton variant="ghost" size="sm" title="Mark reimbursed" action={reviewExpense.bind(null, e.id, "reimbursed")}>
                            Reimbursed
                          </ActionButton>
                        )}
                        {canEdit && (
                          <>
                            <FormDialog
                              title="Edit expense"
                              wide
                              action={updateExpense.bind(null, e.id)}
                              trigger={
                                <Button variant="ghost" size="icon" aria-label="Edit">
                                  <Pencil className="h-3.5 w-3.5 text-zinc-500" />
                                </Button>
                              }
                            >
                              <ExpenseFields e={e} projects={projects} />
                            </FormDialog>
                            <ConfirmAction title="Delete expense" description={`Delete “${e.description}”?`} action={deleteExpense.bind(null, e.id)} />
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={6}>{rows.length} expenses</td>
                <td className="num">{money(sum(rows.filter((r) => r.status !== "rejected"), (r) => r.amount), cur, { decimals: true })}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </>
  );
}
