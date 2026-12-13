"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Trophy } from "lucide-react";
import { Modal } from "@/components/form-dialog";
import { Button, Field, Input, Select } from "@/components/ui";
import type { ActionResult } from "@/lib/types";

export function ConvertLeadDialog({
  lead,
  clients,
  action,
}: {
  lead: { title: string; company: string | null; contact_name: string | null };
  clients: { id: string; name: string }[];
  action: (fd: FormData) => Promise<ActionResult<string>>;
}) {
  const [open, setOpen] = React.useState(false);
  const [existing, setExisting] = React.useState("");
  const [pending, start] = React.useTransition();
  const router = useRouter();
  const match = clients.find((c) => c.name.toLowerCase() === (lead.company ?? "").toLowerCase());

  return (
    <Modal
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setExisting(match?.id ?? "");
      }}
      title="Mark as won"
      description="Turn this lead into a client (and a project) in one step."
      trigger={
        <Button variant="ghost" size="icon" title="Mark won & convert" aria-label="Mark won">
          <Trophy className="h-3.5 w-3.5 text-emerald-600" />
        </Button>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          start(async () => {
            const res = await action(fd);
            if (!res.ok) return void toast.error(res.error);
            toast.success(res.message ?? "Converted");
            setOpen(false);
            if (res.data) router.push(res.data);
            else router.refresh();
          });
        }}
      >
        <div className="space-y-4 px-5 py-5">
          <Field label="Client" htmlFor="existing_client_id">
            <Select id="existing_client_id" name="existing_client_id" value={existing} onChange={(e) => setExisting(e.target.value)}>
              <option value="">➕ Create a new client</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          {!existing && (
            <Field label="New client name" htmlFor="client_name">
              <Input id="client_name" name="client_name" defaultValue={lead.company ?? lead.contact_name ?? ""} required />
            </Field>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="create_project" defaultChecked className="h-4 w-4 accent-indigo-600" /> Also create a project
          </label>
          <Field label="Project name" htmlFor="project_name">
            <Input id="project_name" name="project_name" defaultValue={lead.title} />
          </Field>
        </div>
        <div className="flex justify-end gap-2 border-t border-zinc-100 bg-zinc-50/80 px-5 py-3">
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending && <Loader2 className="h-4 w-4 animate-spin" />} Won — convert
          </Button>
        </div>
      </form>
    </Modal>
  );
}
