import { Sidebar } from "@/components/sidebar";
import { getSettings } from "@/lib/data";
import { sidebarCounts } from "@/lib/rpc";
import { requireMember } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, member } = await requireMember();
  // Settings + all three sidebar badges in two parallel round trips.
  const [settings, counts] = await Promise.all([getSettings(), sidebarCounts(supabase)]);

  return (
    <div className="min-h-screen">
      <Sidebar
        name={member.full_name}
        email={member.email}
        role={member.role}
        companyName={settings.name}
        badges={{ myOpenTasks: counts.my_open_tasks, pendingExpenses: counts.pending_expenses, overdueInvoices: counts.overdue_invoices }}
      />
      <main className="lg:pl-60 print:pl-0">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8 print:max-w-none print:p-0">{children}</div>
      </main>
    </div>
  );
}
