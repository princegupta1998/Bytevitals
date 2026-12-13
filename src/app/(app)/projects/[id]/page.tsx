import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock, Pencil, Plus, UserPlus, X } from "lucide-react";
import { addProjectMember, deleteProject, removeProjectMember, setProjectStatus, updateProject } from "@/actions/projects";
import { createTask, deleteTask, setTaskStatus, updateTask } from "@/actions/tasks";
import { deleteTimeEntry, logTime } from "@/actions/time";
import { ActionButton, ConfirmAction, InlineSelect } from "@/components/client-bits";
import { SelectField } from "@/components/fields";
import { ProjectFields } from "@/components/forms/project-form";
import { TaskFields } from "@/components/forms/task-form";
import { TimeFields } from "@/components/forms/time-form";
import { FormDialog } from "@/components/form-dialog";
import { Avatar, Badge, Button, buttonClass, Card, CardHeader, PageHeader, PersonChip, Progress, StatCard } from "@/components/ui";
import {
  COUNTED_EXPENSE_STATUSES,
  INVOICE_STATUS_LABEL,
  INVOICE_STATUS_TONE,
  PRIORITY_LABEL,
  PRIORITY_TONE,
  PROJECT_BILLING_LABEL,
  PROJECT_STATUSES,
  TASK_STATUSES,
} from "@/lib/constants";
import { getClientOptions, getMemberOptions, getProjectOptions, getServiceOptions, getSettings } from "@/lib/data";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/supabase/server";
import type { Expense, InvoiceSummary, Project, Task, TimeEntry } from "@/lib/types";
import { byId, cn, formatDate, formatMinutes, money, sum, todayISO } from "@/lib/utils";

export const metadata: Metadata = { title: "Project" };

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, member } = await requireMember();
  const manage = can(member.role, "projects.manage");
  const invoicesView = can(member.role, "invoices.view");
  const finance = can(member.role, "finance.view");
  const salaries = can(member.role, "salary.view");

  const { data: project } = await supabase.from("projects").select("*").eq("id", id).maybeSingle<Project>();
  if (!project) notFound();

  const [{ currency }, members, clients, services, projects, tasksRes, teamRes, timeRes, invRes, expRes, compRes] = await Promise.all([
    getSettings(),
    getMemberOptions(),
    getClientOptions(),
    getServiceOptions(),
    getProjectOptions(),
    supabase.from("tasks").select("*").eq("project_id", id).order("status").order("due_date", { nullsFirst: false }),
    supabase.from("project_members").select("member_id").eq("project_id", id),
    supabase.from("time_entries").select("*").eq("project_id", id).order("work_date", { ascending: false }),
    invoicesView ? supabase.from("invoice_summary").select("*").eq("project_id", id).order("issue_date", { ascending: false }) : Promise.resolve({ data: [] }),
    finance ? supabase.from("expenses").select("*").eq("project_id", id).order("spent_on", { ascending: false }) : Promise.resolve({ data: [] }),
    salaries ? supabase.from("member_compensation").select("member_id, hourly_cost") : Promise.resolve({ data: [] }),
  ]);
  const tasks = (tasksRes.data ?? []) as Task[];
  const teamIds = (teamRes.data ?? []).map((t) => t.member_id as string);
  const time = (timeRes.data ?? []) as TimeEntry[];
  const invoices = (invRes.data ?? []) as InvoiceSummary[];
  const expenses = (expRes.data ?? []) as Expense[];
  const rate = new Map((compRes.data ?? []).map((c) => [c.member_id as string, Number(c.hourly_cost)]));
  const memberMap = byId(members);
  const client = project.client_id ? clients.find((c) => c.id === project.client_id) : null;
  const today = todayISO();

  const totalMinutes = sum(time, (t) => t.minutes);
  const billed = invoices.filter((i) => !["void", "draft"].includes(i.payment_status));
  const received = sum(billed, (i) => i.amount_paid);
  const invoicedExTax = sum(billed, (i) => i.subtotal - i.discount);
  const spent = sum(expenses.filter((e) => COUNTED_EXPENSE_STATUSES.includes(e.status)), (e) => e.amount);
  const labour = sum(time, (t) => (t.minutes / 60) * (rate.get(t.member_id) ?? 0));
  const profit = invoicedExTax - spent - labour;
  const doneTasks = tasks.filter((t) => t.status === "done").length;
  const notInTeam = members.filter((m) => !teamIds.includes(m.id));

  return (
    <>
      <PageHeader
        back={{ href: "/projects", label: "Projects" }}
        title={project.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {client ? (
              <Link href={`/clients/${client.id}`} className="text-indigo-600 hover:underline">
                {client.name}
              </Link>
            ) : (
              "Internal project"
            )}
            <span>·</span>
            <span>{PROJECT_BILLING_LABEL[project.billing_type]}</span>
            <Badge tone={PRIORITY_TONE[project.priority]}>{PRIORITY_LABEL[project.priority]}</Badge>
            <InlineSelect value={project.status} options={PROJECT_STATUSES} onChange={setProjectStatus.bind(null, project.id)} disabled={!manage} />
          </span>
        }
        actions={
          <>
            <FormDialog
              title="Log time"
              action={logTime}
              trigger={
                <Button variant="outline">
                  <Clock className="h-4 w-4" /> Log time
                </Button>
              }
            >
              <TimeFields
                projects={projects}
                tasks={tasks.filter((t) => t.status !== "done")}
                members={members}
                canLogForOthers={manage}
                defaultProjectId={project.id}
              />
            </FormDialog>
            {can(member.role, "finance.manage") && client && (
              <Link href={`/invoices/new?client=${client.id}&project=${project.id}`} className={buttonClass("outline")}>
                New invoice
              </Link>
            )}
            {manage && (
              <>
                <FormDialog
                  title="Edit project"
                  wide
                  action={updateProject.bind(null, project.id)}
                  trigger={
                    <Button variant="outline">
                      <Pencil className="h-4 w-4" /> Edit
                    </Button>
                  }
                >
                  <ProjectFields p={project} clients={clients} services={services} members={members} />
                </FormDialog>
                <ConfirmAction
                  title="Delete project"
                  description={`Delete “${project.name}” with all its tasks? Invoices and time entries stay but are unlinked.`}
                  action={deleteProject.bind(null, project.id)}
                  redirectTo="/projects"
                />
              </>
            )}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Progress"
          value={`${project.progress}%`}
          hint={`${doneTasks}/${tasks.length} tasks done${project.due_date ? ` · due ${formatDate(project.due_date)}` : ""}`}
        />
        <StatCard label="Hours logged" value={formatMinutes(totalMinutes)} hint={`${formatMinutes(sum(time.filter((t) => t.billable), (t) => t.minutes))} billable`} />
        {invoicesView && (
          <StatCard
            label={project.billing_type === "retainer" ? "Monthly fee" : "Contract value"}
            value={money(project.budget, currency)}
            hint={`${money(received, currency)} received`}
          />
        )}
        {finance && (
          <StatCard
            label="Estimated profit"
            value={<span className={profit < 0 ? "text-red-600" : ""}>{money(profit, currency)}</span>}
            hint={salaries ? `billed − expenses − labour (${money(labour, currency)})` : "billed − expenses"}
          />
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader
              title="Tasks"
              description={`${tasks.length - doneTasks} open`}
              action={
                <FormDialog
                  title="New task"
                  wide
                  action={createTask}
                  trigger={
                    <Button size="sm">
                      <Plus className="h-3.5 w-3.5" /> Task
                    </Button>
                  }
                >
                  <TaskFields projects={projects} members={members} defaultProjectId={project.id} />
                </FormDialog>
              }
            />
            {tasks.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-zinc-500">No tasks yet — break the project down into steps.</p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {tasks.map((t) => {
                  const overdue = t.due_date && t.due_date < today && t.status !== "done";
                  return (
                    <li key={t.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5">
                      <InlineSelect value={t.status} options={TASK_STATUSES} onChange={setTaskStatus.bind(null, t.id)} />
                      <div className="min-w-0 flex-1">
                        <p className={cn("text-sm", t.status === "done" ? "text-zinc-400 line-through" : "text-zinc-900")}>{t.title}</p>
                        <p className={cn("text-xs", overdue ? "font-medium text-red-600" : "text-zinc-500")}>
                          {t.due_date ? `Due ${formatDate(t.due_date)}` : "No due date"}
                          {t.estimated_minutes ? ` · est. ${formatMinutes(t.estimated_minutes)}` : ""}
                        </p>
                      </div>
                      {t.priority !== "medium" && <Badge tone={PRIORITY_TONE[t.priority]}>{PRIORITY_LABEL[t.priority]}</Badge>}
                      <PersonChip name={t.assignee_id ? memberMap.get(t.assignee_id)?.full_name : null} />
                      <div className="flex">
                        <FormDialog
                          title="Edit task"
                          wide
                          action={updateTask.bind(null, t.id)}
                          trigger={
                            <Button variant="ghost" size="icon" aria-label="Edit task">
                              <Pencil className="h-3.5 w-3.5 text-zinc-500" />
                            </Button>
                          }
                        >
                          <TaskFields t={t} projects={projects} members={members} />
                        </FormDialog>
                        <ConfirmAction title="Delete task" description={`Delete “${t.title}”?`} action={deleteTask.bind(null, t.id)} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Time log" description={`${time.length} entries · ${formatMinutes(totalMinutes)}`} />
            {time.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-zinc-500">No time logged yet.</p>
            ) : (
              <ul className="max-h-96 divide-y divide-zinc-100 overflow-y-auto">
                {time.slice(0, 50).map((e) => (
                  <li key={e.id} className="flex items-center gap-3 px-5 py-2 text-sm">
                    <Avatar name={memberMap.get(e.member_id)?.full_name} size="xs" />
                    <span className="w-24 shrink-0 text-xs text-zinc-500">{formatDate(e.work_date)}</span>
                    <span className="min-w-0 flex-1 truncate text-zinc-700">{e.note ?? <span className="text-zinc-400">No note</span>}</span>
                    {!e.billable && <Badge>Non-billable</Badge>}
                    <span className="font-medium tabular-nums">{formatMinutes(e.minutes)}</span>
                    {(e.member_id === member.id || can(member.role, "team.manage")) && (
                      <ConfirmAction title="Delete entry" description="Delete this time entry?" action={deleteTimeEntry.bind(null, e.id)} />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {invoicesView && (
            <Card>
              <CardHeader title="Invoices" description={`${money(sum(billed, (i) => i.total), currency)} billed · ${money(sum(billed, (i) => i.balance), currency)} due`} />
              {invoices.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-zinc-500">Nothing invoiced for this project yet.</p>
              ) : (
                <ul className="divide-y divide-zinc-100">
                  {invoices.map((i) => (
                    <li key={i.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                      <Link href={`/invoices/${i.id}`} className="font-medium text-zinc-900 hover:text-indigo-600">
                        {i.number}
                      </Link>
                      <span className="flex-1 text-xs text-zinc-500">{formatDate(i.issue_date)}</span>
                      <Badge tone={INVOICE_STATUS_TONE[i.payment_status]}>{INVOICE_STATUS_LABEL[i.payment_status]}</Badge>
                      <span className="w-28 text-right tabular-nums">{money(i.total, currency)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Team"
              description={`${teamIds.length} people`}
              action={
                manage &&
                notInTeam.length > 0 && (
                  <FormDialog
                    title="Add to project"
                    submitLabel="Add"
                    action={addProjectMember.bind(null, project.id)}
                    trigger={
                      <Button variant="ghost" size="icon" aria-label="Add member">
                        <UserPlus className="h-4 w-4 text-zinc-500" />
                      </Button>
                    }
                  >
                    <SelectField name="member_id" label="Team member" required options={notInTeam.map((m) => ({ value: m.id, label: m.full_name }))} />
                  </FormDialog>
                )
              }
            />
            <ul className="divide-y divide-zinc-100">
              {teamIds.length === 0 && <li className="px-5 py-6 text-center text-sm text-zinc-500">No one assigned yet.</li>}
              {teamIds.map((mid) => (
                <li key={mid} className="flex items-center gap-2.5 px-5 py-2.5 text-sm">
                  <Avatar name={memberMap.get(mid)?.full_name} />
                  <span className="flex-1 text-zinc-800">
                    {memberMap.get(mid)?.full_name ?? "Former member"}
                    {project.manager_id === mid && <span className="ml-1.5 text-xs text-indigo-600">PM</span>}
                  </span>
                  <span className="text-xs tabular-nums text-zinc-500">{formatMinutes(sum(time.filter((t) => t.member_id === mid), (t) => t.minutes))}</span>
                  {manage && project.manager_id !== mid && (
                    <ActionButton variant="ghost" size="icon" title="Remove" action={removeProjectMember.bind(null, project.id, mid)}>
                      <X className="h-3.5 w-3.5 text-zinc-400" />
                    </ActionButton>
                  )}
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardHeader title="Overview" />
            <div className="space-y-3 px-5 py-4 text-sm">
              <div>
                <Progress value={project.progress} />
              </div>
              <Row label="Start" value={formatDate(project.start_date)} />
              <Row label="Deadline" value={project.billing_type === "retainer" ? "Ongoing" : formatDate(project.due_date)} />
              {project.completed_at && <Row label="Completed" value={formatDate(project.completed_at)} />}
              {project.service_id && <Row label="Service" value={services.find((s) => s.id === project.service_id)?.name ?? "—"} />}
              {finance && <Row label="Project expenses" value={money(spent, currency)} />}
              {project.tags.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {project.tags.map((t) => (
                    <Badge key={t}>{t}</Badge>
                  ))}
                </div>
              )}
              {project.description && <p className="whitespace-pre-wrap border-t border-zinc-100 pt-3 text-zinc-600">{project.description}</p>}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-zinc-500">{label}</span>
      <span className="text-right text-zinc-900">{value}</span>
    </div>
  );
}
