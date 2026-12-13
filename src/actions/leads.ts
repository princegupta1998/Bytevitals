"use server";

import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { LEAD_STAGES, STAGE_PROBABILITY, type LeadStage } from "@/lib/constants";
import { date, deleteRow, insertRow, nameOf, num, optionalUuid, run, str, bool, updateRow, uuid } from "./helpers";

const stageEnum = z.enum(LEAD_STAGES.map((s) => s.value) as [LeadStage, ...LeadStage[]]);

const schema = z.object({
  title: z.string().min(1, "What's the opportunity?").max(300),
  contact_name: z.string().max(200).nullable(),
  company: z.string().max(200).nullable(),
  email: z.email("Enter a valid email").nullable(),
  phone: z.string().max(50).nullable(),
  source: z.string().max(100).nullable(),
  service_id: optionalUuid,
  estimated_value: z.number().min(0),
  stage: stageEnum,
  probability: z.number().int().min(0).max(100),
  owner_id: optionalUuid,
  next_follow_up: z.string().nullable(),
  lost_reason: z.string().max(1000).nullable(),
  notes: z.string().max(5000).nullable(),
});

function parse(fd: FormData) {
  const stage = (str(fd, "stage") ?? "new") as LeadStage;
  return schema.parse({
    title: str(fd, "title") ?? "",
    contact_name: str(fd, "contact_name"),
    company: str(fd, "company"),
    email: str(fd, "email"),
    phone: str(fd, "phone"),
    source: str(fd, "source"),
    service_id: str(fd, "service_id"),
    estimated_value: num(fd, "estimated_value") ?? 0,
    stage,
    probability: Math.round(num(fd, "probability") ?? STAGE_PROBABILITY[stage] ?? 10),
    owner_id: str(fd, "owner_id"),
    next_follow_up: date(fd, "next_follow_up"),
    lost_reason: str(fd, "lost_reason"),
    notes: str(fd, "notes"),
  });
}

export async function createLead(fd: FormData) {
  return run("crm.manage", async ({ supabase, member }) => {
    const v = parse(fd);
    await insertRow(supabase, "leads", { ...v, owner_id: v.owner_id ?? member.id }, { entity: "lead", summary: `New lead “${v.title}”` });
    return "Lead added";
  });
}

export async function updateLead(id: string, fd: FormData) {
  return run("crm.manage", async ({ supabase }) => {
    const v = parse(fd);
    await updateRow(supabase, "leads", id, v, { entity: "lead", summary: `Updated lead “${v.title}”` });
    return "Lead updated";
  });
}

export async function setLeadStage(id: string, stage: string) {
  return run("crm.manage", async ({ supabase }) => {
    const s = stageEnum.parse(stage);
    const title = await nameOf(supabase, "leads", id, "title");
    await updateRow(supabase, "leads", id, { stage: s, probability: STAGE_PROBABILITY[s] }, {
      entity: "lead",
      action: "stage_changed",
      summary: `Moved lead “${title}” to ${LEAD_STAGES.find((x) => x.value === s)?.label}`,
    });
  });
}

export async function deleteLead(id: string) {
  return run("crm.manage", async ({ supabase }) => {
    const title = await nameOf(supabase, "leads", id, "title");
    await deleteRow(supabase, "leads", id, { entity: "lead", summary: `Deleted lead “${title}”` });
    return "Lead deleted";
  });
}

/** Won! Creates (or links) the client and, optionally, a project from the lead. */
export async function convertLead(id: string, fd: FormData) {
  return run<string>("crm.manage", async ({ supabase, member }) => {
    uuid.parse(id);
    const { data: lead, error } = await supabase.from("leads").select("*").eq("id", id).single();
    if (error) throw error;

    let clientId = str(fd, "existing_client_id");
    if (!clientId) {
      const name = str(fd, "client_name") ?? lead.company ?? lead.contact_name;
      if (!name) throw new Error("Enter a client name");
      clientId = await insertRow(
        supabase,
        "clients",
        { name, contact_name: lead.contact_name, email: lead.email, phone: lead.phone, source: lead.source, status: "onboarding", account_manager_id: lead.owner_id ?? member.id },
        { entity: "client", summary: `Added client “${name}” (won lead)` },
      );
    }

    let projectId: string | null = null;
    if (bool(fd, "create_project")) {
      projectId = await insertRow(
        supabase,
        "projects",
        {
          name: str(fd, "project_name") ?? lead.title,
          client_id: clientId,
          service_id: lead.service_id,
          budget: lead.estimated_value,
          status: "planning",
          manager_id: lead.owner_id ?? member.id,
        },
        { entity: "project", summary: `Created project “${str(fd, "project_name") ?? lead.title}” from a won lead` },
      );
    }

    const { error: upErr } = await supabase.from("leads").update({ stage: "won", probability: 100, client_id: clientId }).eq("id", id);
    if (upErr) throw upErr;
    await logActivity(supabase, { entity_type: "lead", entity_id: id, action: "won", summary: `Won lead “${lead.title}”` });
    return { ok: true, data: projectId ? `/projects/${projectId}` : `/clients/${clientId}`, message: "Deal won 🎉" };
  });
}
