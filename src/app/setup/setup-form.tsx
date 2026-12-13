"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { setupCompany } from "@/actions/auth";
import { Button, Field, Input } from "@/components/ui";
import { BRAND } from "@/lib/brand";

export function SetupForm({ defaultName }: { defaultName: string }) {
  const [state, action, pending] = useActionState(setupCompany, undefined);
  return (
    <form action={action} className="space-y-4">
      <Field label="Your full name" htmlFor="full_name">
        <Input id="full_name" name="full_name" defaultValue={defaultName} required autoFocus />
      </Field>
      <Field label="Company name" htmlFor="company">
        <Input id="company" name="company" defaultValue={BRAND.name} required />
      </Field>
      {state?.error && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending && <Loader2 className="h-4 w-4 animate-spin" />}
        Create company & continue
      </Button>
    </form>
  );
}
