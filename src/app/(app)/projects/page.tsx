import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { createProject, setProjectStatus } from "@/actions/projects";
import { InlineSelect } from "@/components/client-bits";
import { FilterForm } from "@/components/filter-form";
import { ProjectFields } from "@/components/forms/project-form";
import { FormDialog } from "@/components/form-dialog";
import { Avatar, Badge, Button, EmptyState, Input, PageHeader, PersonChip, Progress, Select, StatCard } from "@/components/ui";
import { PRIORITY_LABEL, PRIORITY_TONE, PROJECT_STATUSES } from "@/lib/constants";
import { getClientOptions, getMemberOptions, getServiceOptions, getSettings } from "@/lib/data";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/supabase/server";
import type { Project } from "@/lib/types";
import { addDays, byId, cn, escapeFilter, formatDate, formatMinutes, groupSum, money, todayISO } from "@/lib/utils";

export const metadata: Metadata = { title: "Projects" };

const OPEN_STATUSES = ["planning", "active", "on_hold", "review"];

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; manager?: string; client?: string; mine?: string }>;
}) {
  const { supabase, member } = await requireMember();
  const sp = await searchParams;
  const manage = can(member.role, "projects.manage");
  const finance = can(member.role, "invoices.view");
  const [{ currency }, members, clients, services] = await Promise.all([getSettings(), getMemberOptions(), getClientOptions(), getServiceOptions()]);

  let q = supabase.from("projects").select("*").order("due_date", { ascending: true, nullsFirst: false });
  const status = sp.status ?? "open";
  if (status === "open") q = q.in("status", OPEN_STATUSES);
  else if (status !== "all") q = q.eq("status", status);
  if (sp.manager) q = q.eq("manager_id", sp.manager);
  if (sp.client) q = q.eq("client_id", sp.client);
  if (sp.q) q = q.ilike("name", `%${escapeFilter(sp.q)}%`);

  const [{ data: rows }, { data: team }, { data: time }, { data: all }] = await Promise.all([
    q,
    supabase.from("project_members").select("project_id, member_id"),
    supabase.from("time_entries").select("project_id, minutes"),
    supabase.from("projects").select("status, due_date"),
  ]);
  let projects = (rows ?? []) as Project[];
  const teamByProject = new Map<string, string[]>();
  for (const t of team ?? []) teamByProject.set(t.project_id, [...(teamByProject.get(t.project_id) ?? []), t.member_id]);
  if (sp.mine) projects = projects.filter((p) => p.manager_id === member.id || teamByProject.get(p.id)?.includes(member.id));

  const minutes = groupSum(time ?? [], (t) => t.project_id ?? "", (t) => t.minutes);
  const memberMap = byId(members);
  const clientMap = byId(clients);
  const today = todayISO();
  const week = addDays(today, 7);
  const openAll = (all ?? []).filter((p) => OPEN_STATUSES.includes(p.status));

  return (
    <>
      <PageHeader
        title="Projects"
        description="Everything the team is delivering — status, deadlines, people and hours."
        actions={
          manage && (
            <FormDialog
              title="New project"
              wide
              action={createProject}
              trigger={
                <Button>
                  <Plus className="h-4 w-4" /> New project
                </Button>
              }
            >
              <ProjectFields clients={clients} services={services} members={members} />
            </FormDialog>
          )
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="In progress" value={openAll.filter((p) => p.status === "active").length} href="/projects?status=active" />
        <StatCard label="Due in 7 days" value={openAll.filter((p) => p.due_date && p.due_date >= today && p.due_date <= week).length} />
        <StatCard label="Overdue" value={openAll.filter((p) => p.due_date && p.due_date < today).length} />
        <StatCard label="Waiting on client" value={openAll.filter((p) => p.status === "review").length} href="/projects?status=review" />
      </div>

      <FilterForm className="mb-4 flex flex-wrap gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-zinc-400" />
          <Input name="q" defaultValue={sp.q} placeholder="Search projects…" className="pl-8" />
        </div>
        <Select name="status" defaultValue={status} className="w-40">
          <option value="open">Open</option>
          <option value="all">All</option>
          {PROJECT_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
        <Select name="client" defaultValue={sp.client ?? ""} className="w-44">
          <option value="">All clients</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Select name="manager" defaultValue={sp.manager ?? ""} className="w-44">
          <option value="">Any manager</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.full_name}
            </option>
          ))}
        </Select>
        <Select name="mine" defaultValue={sp.mine ?? ""} className="w-36">
          <option value="">Everyone&apos;s</option>
          <option value="1">My projects</option>
        </Select>
      </FilterForm>

      {projects.length === 0 ? (
        <EmptyState title="No projects found" description="Create a project for each client engagement — or convert a won lead." />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Project</th>
                <th>Status</th>
                <th>Priority</th>
                <th>Manager</th>
                <th>Team</th>
                <th>Deadline</th>
                <th className="w-32">Progress</th>
                <th className="num">Hours</th>
                {finance && <th className="num">Value</th>}
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => {
                const overdue = p.due_date && p.due_date < today && OPEN_STATUSES.includes(p.status);
                const ids = teamByProject.get(p.id) ?? [];
                return (
                  <tr key={p.id}>
                    <td>
                      <Link href={`/projects/${p.id}`} className="font-medium text-zinc-900 hover:text-indigo-600">
                        {p.name}
                      </Link>
                      <p className="text-xs text-zinc-500">{p.client_id ? clientMap.get(p.client_id)?.name : "Internal"}</p>
                    </td>
                    <td>
                      <InlineSelect value={p.status} options={PROJECT_STATUSES} onChange={setProjectStatus.bind(null, p.id)} disabled={!manage} />
                    </td>
                    <td>
                      <Badge tone={PRIORITY_TONE[p.priority]}>{PRIORITY_LABEL[p.priority]}</Badge>
                    </td>
                    <td>
                      <PersonChip name={p.manager_id ? memberMap.get(p.manager_id)?.full_name : null} />
                    </td>
                    <td>
                      <div className="flex -space-x-1.5">
                        {ids.slice(0, 4).map((id) => (
                          <Avatar key={id} name={memberMap.get(id)?.full_name} size="xs" className="ring-2 ring-white" />
                        ))}
                        {ids.length > 4 && <span className="pl-2 text-xs text-zinc-500">+{ids.length - 4}</span>}
                        {!ids.length && <span className="text-zinc-400">—</span>}
                      </div>
                    </td>
                    <td className={cn("whitespace-nowrap", overdue ? "font-medium text-red-600" : "text-zinc-600")}>
                      {p.billing_type === "retainer" ? "Ongoing" : formatDate(p.due_date)}
                    </td>
                    <td>
                      <Progress value={p.progress} tone={p.status === "completed" ? "green" : "indigo"} />
                      <p className="mt-0.5 text-[11px] text-zinc-500">{p.progress}%</p>
                    </td>
                    <td className="num text-zinc-600">{formatMinutes(minutes.get(p.id) ?? 0)}</td>
                    {finance && (
                      <td className="num">
                        {money(p.budget, currency)}
                        {p.billing_type === "retainer" && <span className="text-xs text-zinc-500">/mo</span>}
                      </td>
                    )}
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
