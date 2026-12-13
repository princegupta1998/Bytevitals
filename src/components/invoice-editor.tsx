"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Button, Card, Field, Input, Select, Textarea } from "@/components/ui";
import type { ActionResult } from "@/lib/types";
import { addDays, money, round2 } from "@/lib/utils";

type ServiceOpt = { id: string; name: string; category: string; price: number; unit: string | null };
type Line = { key: number; service_id: string; description: string; quantity: string; unit_price: string };

export type InvoiceEditorDefaults = {
  client_id: string;
  project_id: string;
  issue_date: string;
  due_date: string;
  discount: number;
  tax_rate: number;
  notes: string;
  terms: string;
  status: "draft" | "sent";
  items: { service_id: string | null; description: string; quantity: number; unit_price: number }[];
};

let seq = 0;
const blank = (): Line => ({ key: ++seq, service_id: "", description: "", quantity: "1", unit_price: "" });

export function InvoiceEditor({
  defaults,
  clients,
  projects,
  services,
  currency,
  termsDays,
  action,
  isNew,
}: {
  defaults: InvoiceEditorDefaults;
  clients: { id: string; name: string }[];
  projects: { id: string; name: string; client_id: string | null }[];
  services: ServiceOpt[];
  currency: string;
  termsDays: number;
  action: (fd: FormData) => Promise<ActionResult<string>>;
  isNew: boolean;
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [clientId, setClientId] = React.useState(defaults.client_id);
  const [projectId, setProjectId] = React.useState(defaults.project_id);
  const [issue, setIssue] = React.useState(defaults.issue_date);
  const [due, setDue] = React.useState(defaults.due_date);
  const [discount, setDiscount] = React.useState(String(defaults.discount || ""));
  const [taxRate, setTaxRate] = React.useState(String(defaults.tax_rate));
  const [lines, setLines] = React.useState<Line[]>(() =>
    defaults.items.length
      ? defaults.items.map((i) => ({ key: ++seq, service_id: i.service_id ?? "", description: i.description, quantity: String(i.quantity), unit_price: String(i.unit_price) }))
      : [blank()],
  );

  const n = (v: string) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const subtotal = round2(lines.reduce((a, l) => a + n(l.quantity) * n(l.unit_price), 0));
  const taxable = Math.max(0, subtotal - n(discount));
  const tax = round2((taxable * n(taxRate)) / 100);
  const total = round2(taxable + tax);
  const clientProjects = projects.filter((p) => !clientId || p.client_id === clientId);

  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  function pickService(key: number, id: string) {
    const s = services.find((x) => x.id === id);
    update(key, s ? { service_id: id, description: s.name, unit_price: String(s.price) } : { service_id: "" });
  }

  function submit(status: "draft" | "sent") {
    const fd = new FormData();
    fd.set("client_id", clientId);
    fd.set("project_id", projectId);
    fd.set("issue_date", issue);
    fd.set("due_date", due);
    fd.set("discount", discount || "0");
    fd.set("tax_rate", taxRate || "0");
    fd.set("notes", (document.getElementById("inv-notes") as HTMLTextAreaElement).value);
    fd.set("terms", (document.getElementById("inv-terms") as HTMLTextAreaElement).value);
    fd.set("status", status);
    fd.set(
      "items",
      JSON.stringify(
        lines
          .filter((l) => l.description.trim() || n(l.unit_price) > 0)
          .map((l) => ({ service_id: l.service_id || null, description: l.description, quantity: n(l.quantity), unit_price: n(l.unit_price) })),
      ),
    );
    start(async () => {
      const res = await action(fd);
      if (!res.ok) return void toast.error(res.error);
      toast.success(res.message ?? "Saved");
      router.push(`/invoices/${res.data}`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <Card className="p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Client *" htmlFor="client">
            <Select
              id="client"
              value={clientId}
              onChange={(e) => {
                setClientId(e.target.value);
                if (!projects.some((p) => p.id === projectId && p.client_id === e.target.value)) setProjectId("");
              }}
            >
              <option value="">Choose a client…</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Project" htmlFor="project">
            <Select id="project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">—</option>
              {clientProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Issue date" htmlFor="issue">
            <Input
              id="issue"
              type="date"
              value={issue}
              onChange={(e) => {
                setIssue(e.target.value);
                if (e.target.value) setDue(addDays(e.target.value, termsDays));
              }}
            />
          </Field>
          <Field label="Due date" htmlFor="due" hint={`Default: ${termsDays} days`}>
            <Input id="due" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </Field>
        </div>
      </Card>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-left text-xs uppercase tracking-wide text-zinc-500">
                <th className="w-56 px-4 py-2 font-medium">Service</th>
                <th className="px-2 py-2 font-medium">Description</th>
                <th className="w-20 px-2 py-2 text-right font-medium">Qty</th>
                <th className="w-32 px-2 py-2 text-right font-medium">Rate</th>
                <th className="w-32 px-2 py-2 text-right font-medium">Amount</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.key} className="border-b border-zinc-100 align-top">
                  <td className="px-4 py-2">
                    <Select value={l.service_id} onChange={(e) => pickService(l.key, e.target.value)} aria-label="Service">
                      <option value="">Custom item</option>
                      {services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.category} — {s.name}
                        </option>
                      ))}
                    </Select>
                  </td>
                  <td className="px-2 py-2">
                    <Input value={l.description} onChange={(e) => update(l.key, { description: e.target.value })} placeholder="What you're billing for" aria-label="Description" />
                  </td>
                  <td className="px-2 py-2">
                    <Input type="number" step="0.01" min="0" className="text-right" value={l.quantity} onChange={(e) => update(l.key, { quantity: e.target.value })} aria-label="Quantity" />
                  </td>
                  <td className="px-2 py-2">
                    <Input type="number" step="0.01" min="0" className="text-right" value={l.unit_price} onChange={(e) => update(l.key, { unit_price: e.target.value })} aria-label="Rate" />
                  </td>
                  <td className="px-2 py-2 pt-4 text-right tabular-nums">{money(n(l.quantity) * n(l.unit_price), currency, { decimals: true })}</td>
                  <td className="py-2 pr-2 pt-2.5">
                    <Button variant="ghost" size="icon" aria-label="Remove line" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>
                      <Trash2 className="h-3.5 w-3.5 text-zinc-400" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-col gap-6 p-4 sm:flex-row sm:justify-between">
          <Button variant="outline" size="sm" onClick={() => setLines((ls) => [...ls, blank()])} className="self-start">
            <Plus className="h-3.5 w-3.5" /> Add line
          </Button>
          <dl className="w-full max-w-xs space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-zinc-500">Subtotal</dt>
              <dd className="tabular-nums">{money(subtotal, currency, { decimals: true })}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-zinc-500">Discount</dt>
              <dd className="w-32">
                <Input type="number" step="0.01" min="0" className="h-8 text-right" value={discount} onChange={(e) => setDiscount(e.target.value)} aria-label="Discount" placeholder="0" />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-zinc-500">Tax (GST) %</dt>
              <dd className="w-32">
                <Input type="number" step="0.01" min="0" max="100" className="h-8 text-right" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} aria-label="Tax rate" />
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-zinc-500">Tax amount</dt>
              <dd className="tabular-nums">{money(tax, currency, { decimals: true })}</dd>
            </div>
            <div className="flex justify-between border-t border-zinc-200 pt-2 text-base font-semibold">
              <dt>Total</dt>
              <dd className="tabular-nums">{money(total, currency, { decimals: true })}</dd>
            </div>
          </dl>
        </div>
      </Card>

      <Card className="grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Notes (shown on invoice)" htmlFor="inv-notes">
          <Textarea id="inv-notes" defaultValue={defaults.notes} rows={3} />
        </Field>
        <Field label="Payment terms" htmlFor="inv-terms">
          <Textarea id="inv-terms" defaultValue={defaults.terms} rows={3} />
        </Field>
      </Card>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={() => router.back()} disabled={pending}>
          Cancel
        </Button>
        <Button variant="outline" onClick={() => submit("draft")} disabled={pending}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" />} Save as draft
        </Button>
        <Button onClick={() => submit("sent")} disabled={pending}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" />} {isNew || defaults.status === "draft" ? "Save & mark sent" : "Save changes"}
        </Button>
      </div>
    </div>
  );
}
