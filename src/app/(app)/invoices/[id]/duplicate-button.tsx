"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, Loader2 } from "lucide-react";
import { Button } from "@/components/ui";
import type { ActionResult } from "@/lib/types";

export function DuplicateButton({ action }: { action: () => Promise<ActionResult<string>> }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await action();
          if (!res.ok) return void toast.error(res.error);
          toast.success(res.message ?? "Duplicated");
          router.push(`/invoices/${res.data}/edit`);
        })
      }
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Copy className="h-4 w-4" />} Duplicate as new draft
    </Button>
  );
}
