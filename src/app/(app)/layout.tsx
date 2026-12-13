import { Sidebar } from "@/components/sidebar";
import { getSettings } from "@/lib/data";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/supabase/server";
import { todayISO } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, member } = await requireMember();
  const settings = await getSettings();
  const today = todayISO();

  const [tasks, expenses, overdue] = await Promise.all([
    supabase.from("tasks").select("id", { count: "exact", head: true }).eq("assignee_id", member.id).neq("status", "done"),
    can(member.role, "expenses.approve")
      ? supabase.from("expenses").select("id", { count: "exact", head: true }).eq("status", "pending")
      : Promise.resolve({ count: 0 }),
    can(member.role, "invoices.view")
      ? supabase.from("invoices").select("id", { count: "exact", head: true }).eq("status", "sent").lt("due_date", today)
      : Promise.resolve({ count: 0 }),
  ]);
  // "sent & past due" over-counts invoices that were paid in full; refine with the summary view.
  let overdueCount = overdue.count ?? 0;
  if (overdueCount > 0) {
    const { count } = await supabase.from("invoice_summary").select("id", { count: "exact", head: true }).eq("payment_status", "overdue");
    overdueCount = count ?? 0;
  }

  return (
    <div className="min-h-screen">
      <Sidebar
        name={member.full_name}
        email={member.email}
        role={member.role}
        companyName={settings.name}
        badges={{ myOpenTasks: tasks.count ?? 0, pendingExpenses: expenses.count ?? 0, overdueInvoices: overdueCount }}
      />
      <main className="lg:pl-60 print:pl-0">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8 print:max-w-none print:p-0">{children}</div>
      </main>
    </div>
  );
}
