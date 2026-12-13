import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { KeyRound, Pencil, UserCheck, UserX, Wallet } from "lucide-react";
import { changeOwnPassword, resetMemberPassword, setCompensation, setMemberStatus, updateMember } from "@/actions/team";
import { ColumnChart } from "@/components/charts";
import { ActionButton, ConfirmAction } from "@/components/client-bits";
import { FormGrid, MoneyField, TextField } from "@/components/fields";
import { MemberFields } from "@/components/forms/member-form";
import { FormDialog } from "@/components/form-dialog";
import { Avatar, Badge, Button, Card, CardHeader, DL, PageHeader, StatCard } from "@/components/ui";
import { EMPLOYMENT_LABEL, PROJECT_STATUS_LABEL, PROJECT_STATUS_TONE, ROLE_LABEL, ROLE_TONE, TASK_STATUS_LABEL, TASK_STATUS_TONE } from "@/lib/constants";
import { getSettings } from "@/lib/data";
import { can, canEditMember } from "@/lib/permissions";
import { requireMember } from "@/lib/supabase/server";
import type { Compensation, Member, Project, Task } from "@/lib/types";
import { addMonths, formatDate, formatMinutes, lastMonths, money, monthKey, monthLabel, monthStart, sum, todayISO } from "@/lib/utils";

export const metadata: Metadata = { title: "Team member" };

export default async function MemberPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await params;
  const { supabase, member } = await requireMember();
  if (rawId === "me") redirect(`/team/${member.id}`);
  const id = rawId;

  const { data: m } = await supabase.from("members").select("*").eq("id", id).maybeSingle<Member>();
  if (!m) notFound();
  const self = m.id === member.id;
  const editable = canEditMember(member.role, m.role);
  const salaries = can(member.role, "salary.view");
  const seeTime = self || can(member.role, "time.viewAll");
  const since = addMonths(monthStart(todayISO()), -5);

  const [{ currency }, { data: taskRows }, { data: pm }, { data: managed }, timeRes, compRes] = await Promise.all([
    getSettings(),
    supabase.from("tasks").select("*").eq("assignee_id", id).neq("status", "done").order("due_date", { nullsFirst: false }).limit(20),
    supabase.from("project_members").select("project_id").eq("member_id", id),
    supabase.from("projects").select("id").eq("manager_id", id),
    seeTime ? supabase.from("time_entries").select("work_date, minutes, billable").eq("member_id", id).gte("work_date", since) : Promise.resolve({ data: [] }),
    salaries ? supabase.from("member_compensation").select("*").eq("member_id", id).maybeSingle<Compensation>() : Promise.resolve({ data: null }),
  ]);
  const projectIds = [...new Set([...(pm ?? []).map((r) => r.project_id), ...(managed ?? []).map((r) => r.id)])];
  const { data: projectRows } = projectIds.length
    ? await supabase.from("projects").select("*").in("id", projectIds).in("status", ["planning", "active", "on_hold", "review"])
    : { data: [] };
  const tasks = (taskRows ?? []) as Task[];
  const projects = (projectRows ?? []) as Project[];
  const time = (timeRes.data ?? []) as { work_date: string; minutes: number; billable: boolean }[];
  const comp = compRes.data as Compensation | null;
  const thisMonth = monthKey(todayISO());
  const months = lastMonths(6);
  const chart = months.map((k) => ({ label: monthLabel(k), value: Math.round((sum(time.filter((t) => monthKey(t.work_date) === k), (t) => t.minutes) / 60) * 10) / 10 }));
  const monthMin = sum(time.filter((t) => monthKey(t.work_date) === thisMonth), (t) => t.minutes);

  return (
    <>
      <PageHeader
        back={{ href: "/team", label: "Team" }}
        title={
          <span className="flex items-center gap-3">
            <Avatar name={m.full_name} size="md" />
            <span>
              {m.full_name}
              <span className="block text-sm font-normal text-zinc-500">{m.designation ?? m.department ?? m.email}</span>
            </span>
          </span>
        }
        actions={
          <>
            {self && (
              <FormDialog
                title="Change my password"
                action={changeOwnPassword}
                trigger={
                  <Button variant="outline">
                    <KeyRound className="h-4 w-4" /> Change password
                  </Button>
                }
              >
                <TextField name="password" label="New password" type="password" required />
                <TextField name="confirm" label="Confirm new password" type="password" required />
              </FormDialog>
            )}
            {editable && (
              <>
                <FormDialog
                  title={`Edit ${m.full_name}`}
                  wide
                  action={updateMember.bind(null, m.id)}
                  trigger={
                    <Button variant="outline">
                      <Pencil className="h-4 w-4" /> Edit
                    </Button>
                  }
                >
                  <MemberFields m={m} actorRole={member.role} />
                </FormDialog>
                {!self && (
                  <FormDialog
                    title={`Set a new password for ${m.full_name}`}
                    action={resetMemberPassword.bind(null, m.id)}
                    trigger={
                      <Button variant="outline">
                        <KeyRound className="h-4 w-4" /> Reset password
                      </Button>
                    }
                  >
                    <TextField name="password" label="New password" type="text" required hint="At least 8 characters. Share it with them privately." />
                  </FormDialog>
                )}
                {!self &&
                  (m.status === "active" ? (
                    <ConfirmAction
                      title="Deactivate member"
                      description={`${m.full_name} will lose access immediately. Their history (tasks, time, activity) is kept.`}
                      confirmLabel="Deactivate"
                      action={setMemberStatus.bind(null, m.id, "inactive")}
                      trigger={
                        <Button variant="outline" className="text-red-600">
                          <UserX className="h-4 w-4" /> Deactivate
                        </Button>
                      }
                    />
                  ) : (
                    <ActionButton variant="outline" size="md" action={setMemberStatus.bind(null, m.id, "active")}>
                      <UserCheck className="h-4 w-4" /> Reactivate
                    </ActionButton>
                  ))}
              </>
            )}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Open tasks" value={tasks.length} hint={`${tasks.filter((t) => t.due_date && t.due_date < todayISO()).length} overdue`} />
        <StatCard label="Active projects" value={projects.length} />
        {seeTime && <StatCard label="Hours this month" value={formatMinutes(monthMin)} />}
        {salaries && <StatCard label="Monthly salary" value={comp ? money(comp.monthly_salary, currency) : "Not set"} hint={comp ? `${money(comp.hourly_cost, currency)}/h internal cost` : undefined} />}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {seeTime && (
            <Card>
              <CardHeader title="Hours logged" description="Last 6 months" />
              <div className="px-3 py-4">
                <ColumnChart data={chart} format="hours" name="Hours" height={180} />
              </div>
            </Card>
          )}
          <Card>
            <CardHeader title="Open tasks" />
            {tasks.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-zinc-500">No open tasks.</p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {tasks.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                    <Badge tone={TASK_STATUS_TONE[t.status]}>{TASK_STATUS_LABEL[t.status]}</Badge>
                    <span className="flex-1 truncate">{t.title}</span>
                    <span className="text-xs text-zinc-500">{t.due_date ? formatDate(t.due_date) : ""}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title="Projects" />
            {projects.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-zinc-500">Not on any active project.</p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {projects.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                    <Link href={`/projects/${p.id}`} className="flex-1 truncate font-medium hover:text-indigo-600">
                      {p.name}
                    </Link>
                    {p.manager_id === m.id && <span className="text-xs text-indigo-600">PM</span>}
                    <Badge tone={PROJECT_STATUS_TONE[p.status]}>{PROJECT_STATUS_LABEL[p.status]}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Profile" />
            <div className="px-5 py-4">
              <DL
                items={[
                  { label: "Access role", value: <Badge tone={ROLE_TONE[m.role]}>{ROLE_LABEL[m.role]}</Badge> },
                  { label: "Status", value: m.status === "active" ? <Badge tone="green">Active</Badge> : <Badge tone="red">Inactive</Badge> },
                  { label: "Email", value: m.email },
                  { label: "Phone", value: m.phone },
                  { label: "Department", value: m.department },
                  { label: "Employment", value: EMPLOYMENT_LABEL[m.employment_type as keyof typeof EMPLOYMENT_LABEL] },
                  { label: "Joined", value: formatDate(m.joined_on) },
                ]}
              />
              {m.skills.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-1">
                  {m.skills.map((s) => (
                    <Badge key={s}>{s}</Badge>
                  ))}
                </div>
              )}
            </div>
          </Card>

          {salaries && (
            <Card>
              <CardHeader
                title="Compensation"
                description="Visible to founders, admins and accounts only"
                action={
                  <FormDialog
                    title={`Compensation — ${m.full_name}`}
                    action={setCompensation.bind(null, m.id)}
                    trigger={
                      <Button variant="ghost" size="icon" aria-label="Edit compensation">
                        <Wallet className="h-4 w-4 text-zinc-500" />
                      </Button>
                    }
                  >
                    <FormGrid>
                      <MoneyField name="monthly_salary" label="Monthly salary (CTC / month)" defaultValue={comp?.monthly_salary} />
                      <MoneyField name="hourly_cost" label="Internal hourly cost" hint="Blank = salary ÷ 176h" defaultValue={comp?.hourly_cost} />
                    </FormGrid>
                    <TextField name="notes" label="Notes" defaultValue={comp?.notes} placeholder="Increment due in April" />
                  </FormDialog>
                }
              />
              <div className="px-5 py-4">
                <DL
                  items={[
                    { label: "Monthly", value: comp ? money(comp.monthly_salary, currency) : "Not set" },
                    { label: "Yearly", value: comp ? money(comp.monthly_salary * 12, currency) : "—" },
                    { label: "Hourly cost", value: comp ? money(comp.hourly_cost, currency) : "—" },
                    { label: "Notes", value: comp?.notes },
                  ]}
                />
              </div>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
