import type { Metadata } from "next";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { addMember } from "@/actions/team";
import { BarList } from "@/components/bar-list";
import { MemberFields } from "@/components/forms/member-form";
import { FormDialog } from "@/components/form-dialog";
import { Avatar, Badge, Button, Card, CardHeader, LinkTabs, PageHeader, StatCard } from "@/components/ui";
import { EMPLOYMENT_LABEL, ROLE_LABEL, ROLE_TONE } from "@/lib/constants";
import { getSettings } from "@/lib/data";
import { timeSummary } from "@/lib/rpc";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/supabase/server";
import type { Member } from "@/lib/types";
import { formatDate, formatMinutes, groupSum, money, monthStart, todayISO } from "@/lib/utils";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { supabase, member } = await requireMember();
  const { show } = await searchParams;
  const owner = can(member.role, "team.manage");
  const salaries = can(member.role, "salary.view");
  const [{ currency }, { data }, { data: tasks }, timeRes, compRes] = await Promise.all([
    getSettings(),
    supabase.from("members").select("*").order("full_name"),
    supabase.from("tasks").select("assignee_id").neq("status", "done").not("assignee_id", "is", null).limit(5000),
    can(member.role, "time.viewAll") ? timeSummary(supabase, monthStart(todayISO()), todayISO()) : Promise.resolve(null),
    salaries ? supabase.from("member_compensation").select("member_id, monthly_salary") : Promise.resolve({ data: [] }),
  ]);
  const everyone = (data ?? []) as Member[];
  const active = everyone.filter((m) => m.status === "active");
  const list = show === "inactive" ? everyone.filter((m) => m.status === "inactive") : active;
  const openTasks = groupSum(tasks ?? [], (t) => t.assignee_id ?? "", () => 1);
  const hours = new Map([...(timeRes?.byMember ?? new Map<string, { minutes: number }>()).entries()].map(([k, v]) => [k, v.minutes]));
  const salary = new Map((compRes.data ?? []).map((c) => [c.member_id as string, Number(c.monthly_salary)]));
  const byDept = [...groupSum(active, (m) => m.department ?? "Unassigned", () => 1).entries()].sort((a, b) => b[1] - a[1]);
  const payroll = active.reduce((a, m) => a + (salary.get(m.id) ?? 0), 0);

  return (
    <>
      <PageHeader
        title="Team"
        description="Founders, co-founders and everyone else — roles decide what each person can see and do."
        actions={
          owner && (
            <FormDialog
              title="Add team member"
              description="Creates their login and gives them access based on the role you pick."
              wide
              submitLabel="Add member"
              action={addMember}
              trigger={
                <Button>
                  <UserPlus className="h-4 w-4" /> Add member
                </Button>
              }
            >
              <MemberFields actorRole={member.role} isNew />
            </FormDialog>
          )
        }
      />

      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <div className="grid grid-cols-2 gap-4 lg:col-span-2">
          <StatCard label="Active members" value={active.length} hint={`${everyone.length - active.length} inactive`} />
          <StatCard label="Leadership" value={active.filter((m) => ["founder", "co_founder"].includes(m.role)).length} hint="founders & co-founders" />
          <StatCard label="Full-time" value={active.filter((m) => m.employment_type === "full_time").length} hint={`${active.filter((m) => m.employment_type !== "full_time").length} part-time / contract / interns`} />
          {salaries ? <StatCard label="Monthly salary bill" value={money(payroll, currency)} href="/payroll" /> : <StatCard label="Open tasks" value={tasks?.length ?? 0} />}
        </div>
        <Card>
          <CardHeader title="By department" />
          <div className="px-5 py-4">
            <BarList items={byDept.map(([label, value]) => ({ label, value }))} format="number" color="#00b894" />
          </div>
        </Card>
      </div>

      {owner && (
        <LinkTabs
          active={show === "inactive" ? "inactive" : "active"}
          tabs={[
            { key: "active", label: "Active", href: "/team", count: active.length },
            { key: "inactive", label: "Inactive", href: "/team?show=inactive", count: everyone.length - active.length },
          ]}
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((m) => (
          <Link key={m.id} href={`/team/${m.id}`}>
            <Card className="flex h-full gap-4 p-4 transition hover:border-indigo-200 hover:shadow-sm">
              <Avatar name={m.full_name} size="md" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate font-semibold text-zinc-900">{m.full_name}</p>
                  {m.id === member.id && <span className="text-xs text-zinc-400">(you)</span>}
                </div>
                <p className="truncate text-sm text-zinc-500">{m.designation ?? m.department ?? "—"}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge tone={ROLE_TONE[m.role]}>{ROLE_LABEL[m.role]}</Badge>
                  {m.employment_type !== "full_time" && <Badge>{EMPLOYMENT_LABEL[m.employment_type as keyof typeof EMPLOYMENT_LABEL]}</Badge>}
                  {m.status === "inactive" && <Badge tone="red">Inactive</Badge>}
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500">
                  <span>{openTasks.get(m.id) ?? 0} open tasks</span>
                  {hours.size > 0 && <span>{formatMinutes(hours.get(m.id) ?? 0)} this month</span>}
                  {salaries && salary.get(m.id) ? <span>{money(salary.get(m.id), currency)}/mo</span> : null}
                  {m.joined_on && <span>since {formatDate(m.joined_on)}</span>}
                </div>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
