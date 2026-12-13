import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { deleteTimeEntry, logTime } from "@/actions/time";
import { ColumnChart } from "@/components/charts-lazy";
import { ConfirmAction } from "@/components/client-bits";
import { FilterForm } from "@/components/filter-form";
import { TimeFields } from "@/components/forms/time-form";
import { FormDialog } from "@/components/form-dialog";
import { Badge, Button, Card, CardHeader, EmptyState, Input, LinkTabs, PageHeader, PersonChip, Progress, Select, StatCard } from "@/components/ui";
import { getMemberOptions, getProjectOptions } from "@/lib/data";
import { timeSummary } from "@/lib/rpc";
import { can } from "@/lib/permissions";
import { requireMember } from "@/lib/supabase/server";
import type { TimeEntry } from "@/lib/types";
import { addDays, byId, formatDate, formatMinutes, monthStart, todayISO } from "@/lib/utils";

export const metadata: Metadata = { title: "Timesheets" };

/** Mon–Fri working days between two dates (inclusive). */
function workingDays(from: string, to: string) {
  let n = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const day = new Date(`${d}T00:00:00Z`).getUTCDay();
    if (day !== 0 && day !== 6) n++;
  }
  return n;
}

export default async function TimePage({ searchParams }: { searchParams: Promise<{ scope?: string; member?: string; project?: string; from?: string; to?: string }> }) {
  const { supabase, member } = await requireMember();
  const sp = await searchParams;
  const viewAll = can(member.role, "time.viewAll");
  const scope = viewAll && sp.scope === "team" ? "team" : "me";
  const [members, projects] = await Promise.all([getMemberOptions(), getProjectOptions()]);
  const today = todayISO();
  const mStart = monthStart(today);
  const from = sp.from ?? addDays(today, -29);
  const to = sp.to ?? today;
  const memberFilter = scope === "me" ? member.id : (sp.member ?? null);
  const projectFilter = sp.project ?? null;
  const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // week starts Monday
  const weekStart = addDays(today, -dow);
  const statsFrom = [mStart, weekStart, addDays(today, -13)].sort()[0];
  const LIMIT = 300;

  let q = supabase.from("time_entries").select("*").gte("work_date", from).lte("work_date", to).order("work_date", { ascending: false }).order("created_at", { ascending: false }).limit(LIMIT);
  if (memberFilter) q = q.eq("member_id", memberFilter);
  if (projectFilter) q = q.eq("project_id", projectFilter);

  const [{ data }, recent, month, monthAll, range] = await Promise.all([
    q,
    timeSummary(supabase, statsFrom, today, { member: memberFilter, project: projectFilter }),
    timeSummary(supabase, mStart, today, { member: memberFilter, project: projectFilter }),
    scope === "team" ? timeSummary(supabase, mStart, today) : Promise.resolve(null),
    timeSummary(supabase, from, to, { member: memberFilter, project: projectFilter }),
  ]);
  const inRange = (data ?? []) as TimeEntry[];
  const memberMap = byId(members);
  const projectMap = byId(projects);

  const minutesBetween = (a: string, b: string) => [...recent.byDay.entries()].filter(([d]) => d >= a && d <= b).reduce((acc, [, m]) => acc + m, 0);
  const todayMin = recent.byDay.get(today) ?? 0;
  const weekMin = minutesBetween(weekStart, today);
  const monthMin = month.minutes;
  const billablePct = monthMin ? (month.billable / monthMin) * 100 : 0;

  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const chart = days.map((d) => ({
    label: new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)),
    value: Math.round(((recent.byDay.get(d) ?? 0) / 60) * 10) / 10,
  }));

  const capacity = workingDays(mStart, today) * 8 * 60;
  const teamRows = members
    .map((m) => ({ m, total: monthAll?.byMember.get(m.id)?.minutes ?? 0, billable: monthAll?.byMember.get(m.id)?.billable ?? 0 }))
    .sort((a, b) => b.total - a.total);

  return (
    <>
      <PageHeader
        title="Timesheets"
        description="Log hours against projects. Hours feed project profitability and team utilisation."
        actions={
          <FormDialog
            title="Log time"
            action={logTime}
            trigger={
              <Button>
                <Plus className="h-4 w-4" /> Log time
              </Button>
            }
          >
            <TimeFields projects={projects.filter((p) => !["completed", "cancelled"].includes(p.status))} members={members} canLogForOthers={can(member.role, "projects.manage")} />
          </FormDialog>
        }
      />

      {viewAll && (
        <LinkTabs
          active={scope}
          tabs={[
            { key: "me", label: "My time", href: "/time" },
            { key: "team", label: "Whole team", href: "/time?scope=team" },
          ]}
        />
      )}

      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Today" value={formatMinutes(todayMin)} />
        <StatCard label="This week" value={formatMinutes(weekMin)} />
        <StatCard label="This month" value={formatMinutes(monthMin)} hint={scope === "me" ? `of ~${capacity / 60}h capacity` : undefined} />
        <StatCard label="Billable share" value={`${billablePct.toFixed(0)}%`} hint="this month" />
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card className={scope === "team" ? "lg:col-span-2" : "lg:col-span-3"}>
          <CardHeader title="Hours per day" description="Last 14 days" />
          <div className="px-3 py-4">
            <ColumnChart data={chart} format="hours" name="Hours" />
          </div>
        </Card>
        {scope === "team" && (
          <Card>
            <CardHeader title="Utilisation this month" description={`vs ${capacity / 60}h capacity each`} />
            <ul className="divide-y divide-zinc-100">
              {teamRows.map(({ m, total, billable }) => {
                const pct = capacity ? (total / capacity) * 100 : 0;
                return (
                  <li key={m.id} className="px-5 py-2.5">
                    <div className="mb-1 flex items-center justify-between text-sm">
                      <Link href={`/team/${m.id}`} className="text-zinc-800 hover:text-indigo-600">
                        {m.full_name}
                      </Link>
                      <span className="tabular-nums text-zinc-600">
                        {formatMinutes(total)} <span className="text-xs text-zinc-400">· {formatMinutes(billable)} billable</span>
                      </span>
                    </div>
                    <Progress value={pct} tone={pct > 100 ? "red" : pct >= 70 ? "green" : "amber"} />
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </div>

      <FilterForm className="mb-4 flex flex-wrap items-center gap-2">
        <input type="hidden" name="scope" value={scope} />
        <Input type="date" name="from" defaultValue={from} className="w-40" aria-label="From" />
        <span className="text-zinc-400">→</span>
        <Input type="date" name="to" defaultValue={to} className="w-40" aria-label="To" />
        <Select name="project" defaultValue={sp.project ?? ""} className="w-48">
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        {scope === "team" && (
          <Select name="member" defaultValue={sp.member ?? ""} className="w-44">
            <option value="">Everyone</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name}
              </option>
            ))}
          </Select>
        )}
        <span className="ml-auto text-sm text-zinc-600">
          Total: <strong className="tabular-nums">{formatMinutes(range.minutes)}</strong>
          {range.count > LIMIT && <span className="ml-1 text-xs text-zinc-400">(latest {LIMIT} entries listed)</span>}
        </span>
      </FilterForm>

      {inRange.length === 0 ? (
        <EmptyState title="No time logged in this range" description="Use “Log time” to record hours on a project." />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                {scope === "team" && <th>Member</th>}
                <th>Project</th>
                <th>Note</th>
                <th>Type</th>
                <th className="num">Time</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {inRange.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap text-zinc-600">{formatDate(e.work_date)}</td>
                  {scope === "team" && (
                    <td>
                      <PersonChip name={memberMap.get(e.member_id)?.full_name} />
                    </td>
                  )}
                  <td>
                    {e.project_id ? (
                      <Link href={`/projects/${e.project_id}`} className="text-zinc-800 hover:text-indigo-600">
                        {projectMap.get(e.project_id)?.name ?? "—"}
                      </Link>
                    ) : (
                      <span className="text-zinc-400">Internal</span>
                    )}
                  </td>
                  <td className="max-w-sm truncate text-zinc-600">{e.note ?? "—"}</td>
                  <td>{e.billable ? <Badge tone="green">Billable</Badge> : <Badge>Non-billable</Badge>}</td>
                  <td className="num font-medium">{formatMinutes(e.minutes)}</td>
                  <td className="text-right">
                    {(e.member_id === member.id || can(member.role, "team.manage")) && (
                      <ConfirmAction title="Delete entry" description="Delete this time entry?" action={deleteTimeEntry.bind(null, e.id)} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
