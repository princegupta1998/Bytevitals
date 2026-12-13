import type { Metadata } from "next";
import Link from "next/link";
import { Pencil, Plus, Search } from "lucide-react";
import { createTask, deleteTask, setTaskStatus, updateTask } from "@/actions/tasks";
import { ConfirmAction, InlineSelect } from "@/components/client-bits";
import { FilterForm } from "@/components/filter-form";
import { TaskFields } from "@/components/forms/task-form";
import { FormDialog } from "@/components/form-dialog";
import { Badge, Button, EmptyState, Input, LinkTabs, PageHeader, PersonChip, Select } from "@/components/ui";
import { PRIORITIES, PRIORITY_LABEL, PRIORITY_TONE, TASK_STATUSES } from "@/lib/constants";
import { getMemberOptions, getProjectOptions } from "@/lib/data";
import { requireMember } from "@/lib/supabase/server";
import type { Task } from "@/lib/types";
import { byId, cn, escapeFilter, formatDate, formatMinutes, relativeDays, todayISO } from "@/lib/utils";

export const metadata: Metadata = { title: "Tasks" };

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string; status?: string; priority?: string; project?: string; assignee?: string; q?: string }>;
}) {
  const { supabase, member } = await requireMember();
  const sp = await searchParams;
  const scope = sp.scope ?? "mine";
  const status = sp.status ?? "open";
  const [members, projects] = await Promise.all([getMemberOptions(), getProjectOptions()]);

  let q = supabase.from("tasks").select("*").order("due_date", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }).limit(300);
  if (scope === "mine") q = q.eq("assignee_id", member.id);
  if (scope === "created") q = q.eq("created_by", member.id);
  if (scope === "unassigned") q = q.is("assignee_id", null);
  if (status === "open") q = q.neq("status", "done");
  else if (status !== "all") q = q.eq("status", status);
  if (sp.priority) q = q.eq("priority", sp.priority);
  if (sp.project) q = q.eq("project_id", sp.project);
  if (sp.assignee && scope === "all") q = q.eq("assignee_id", sp.assignee);
  if (sp.q) q = q.ilike("title", `%${escapeFilter(sp.q)}%`);
  const { data } = await q;
  const tasks = (data ?? []) as Task[];
  const memberMap = byId(members);
  const projectMap = byId(projects);
  const today = todayISO();
  const tab = (key: string, label: string) => ({ key, label, href: `/tasks?scope=${key}` });

  return (
    <>
      <PageHeader
        title="Tasks"
        description="What everyone is working on. Your open tasks also show as a badge in the sidebar."
        actions={
          <FormDialog
            title="New task"
            wide
            action={createTask}
            trigger={
              <Button>
                <Plus className="h-4 w-4" /> New task
              </Button>
            }
          >
            <TaskFields projects={projects} members={members} defaultAssigneeId={member.id} />
          </FormDialog>
        }
      />

      <LinkTabs active={scope} tabs={[tab("mine", "Assigned to me"), tab("created", "Created by me"), tab("all", "All tasks"), tab("unassigned", "Unassigned")]} />

      <FilterForm className="mb-4 flex flex-wrap gap-2">
        <input type="hidden" name="scope" value={scope} />
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-zinc-400" />
          <Input name="q" defaultValue={sp.q} placeholder="Search tasks…" className="pl-8" />
        </div>
        <Select name="status" defaultValue={status} className="w-36">
          <option value="open">Open</option>
          <option value="all">All</option>
          {TASK_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
        <Select name="priority" defaultValue={sp.priority ?? ""} className="w-36">
          <option value="">Any priority</option>
          {PRIORITIES.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </Select>
        <Select name="project" defaultValue={sp.project ?? ""} className="w-48">
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        {scope === "all" && (
          <Select name="assignee" defaultValue={sp.assignee ?? ""} className="w-44">
            <option value="">Anyone</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name}
              </option>
            ))}
          </Select>
        )}
      </FilterForm>

      {tasks.length === 0 ? (
        <EmptyState title="No tasks here" description={scope === "mine" ? "Nothing assigned to you right now. 🎉" : "Try a different filter."} />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Status</th>
                <th>Task</th>
                <th>Project</th>
                <th>Priority</th>
                <th>Assignee</th>
                <th>Due</th>
                <th className="num">Estimate</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => {
                const overdue = t.due_date && t.due_date < today && t.status !== "done";
                return (
                  <tr key={t.id}>
                    <td>
                      <InlineSelect value={t.status} options={TASK_STATUSES} onChange={setTaskStatus.bind(null, t.id)} />
                    </td>
                    <td className="max-w-md">
                      <p className={cn("font-medium", t.status === "done" ? "text-zinc-400 line-through" : "text-zinc-900")}>{t.title}</p>
                      {t.description && <p className="truncate text-xs text-zinc-500">{t.description}</p>}
                    </td>
                    <td>
                      {t.project_id ? (
                        <Link href={`/projects/${t.project_id}`} className="text-zinc-700 hover:text-indigo-600">
                          {projectMap.get(t.project_id)?.name ?? "—"}
                        </Link>
                      ) : (
                        <span className="text-zinc-400">—</span>
                      )}
                    </td>
                    <td>
                      <Badge tone={PRIORITY_TONE[t.priority]}>{PRIORITY_LABEL[t.priority]}</Badge>
                    </td>
                    <td>
                      <PersonChip name={t.assignee_id ? memberMap.get(t.assignee_id)?.full_name : null} />
                    </td>
                    <td className={cn("whitespace-nowrap", overdue ? "font-medium text-red-600" : "text-zinc-600")}>
                      {t.due_date ? formatDate(t.due_date) : "—"}
                      {overdue && <p className="text-[11px] font-normal">{relativeDays(t.due_date)}</p>}
                    </td>
                    <td className="num text-zinc-600">{t.estimated_minutes ? formatMinutes(t.estimated_minutes) : "—"}</td>
                    <td>
                      <div className="flex justify-end">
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
