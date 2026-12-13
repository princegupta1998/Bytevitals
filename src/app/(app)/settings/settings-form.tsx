"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui";
import type { ActionResult } from "@/lib/types";

/** Inline (non-dialog) form wrapper that submits to a server action and toasts. */
export function InlineForm({ action, children, submitLabel = "Save changes" }: { action: (fd: FormData) => Promise<ActionResult<unknown>>; children: React.ReactNode; submitLabel?: string }) {
  const [pending, start] = React.useTransition();
  const router = useRouter();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await action(fd);
          if (!res.ok) return void toast.error(res.error);
          toast.success(res.message ?? "Saved");
          router.refresh();
        });
      }}
      className="space-y-6"
    >
      {children}
      <div className="sticky bottom-4 flex justify-end">
        <Button type="submit" disabled={pending} className="shadow-lg">
          {pending && <Loader2 className="h-4 w-4 animate-spin" />} {submitLabel}
        </Button>
      </div>
    </form>
  );
}
