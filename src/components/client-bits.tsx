"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Copy, Eye, EyeOff, Loader2, Printer, Trash2 } from "lucide-react";
import { Button, type Tone } from "@/components/ui";
import { Modal } from "@/components/form-dialog";
import type { ActionResult } from "@/lib/types";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------
 * Copy to clipboard
 * ------------------------------------------------------------------ */
export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = React.useState(false);
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        toast.success("Copied to clipboard");
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
    </Button>
  );
}

/* ------------------------------------------------------------------
 * Password field: decrypts on demand (each reveal is audit-logged),
 * auto-hides after 30 seconds.
 * ------------------------------------------------------------------ */
export function SecretReveal({ reveal }: { reveal: () => Promise<ActionResult<string>> }) {
  const [secret, setSecret] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  function load(then?: (s: string) => void) {
    startTransition(async () => {
      const res = await reveal();
      if (!res.ok || res.data === undefined) return void toast.error(res.ok ? "Could not decrypt" : res.error);
      setSecret(res.data);
      then?.(res.data);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setSecret(null), 30_000);
    });
  }

  const copy = (s: string) => navigator.clipboard.writeText(s).then(() => toast.success("Password copied"));

  return (
    <div className="flex items-center gap-1">
      <code className="min-w-0 truncate rounded bg-zinc-100 px-2 py-1 font-mono text-xs text-zinc-800">{secret ?? "••••••••••"}</code>
      <Button
        variant="ghost"
        size="icon"
        aria-label={secret ? "Hide" : "Reveal"}
        title={secret ? "Hide" : "Reveal (logged)"}
        disabled={pending}
        onClick={() => (secret ? setSecret(null) : load())}
      >
        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : secret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Copy password"
        title="Copy password (logged)"
        disabled={pending}
        onClick={() => (secret ? copy(secret) : load(copy))}
      >
        <Copy className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

/* ------------------------------------------------------------------
 * Confirm dialog around any no-argument server action
 * ------------------------------------------------------------------ */
export function ConfirmAction({
  action,
  title,
  description,
  confirmLabel = "Delete",
  redirectTo,
  trigger,
  variant = "danger",
}: {
  action: () => Promise<ActionResult<unknown>>;
  title: string;
  description: string;
  confirmLabel?: string;
  redirectTo?: string;
  trigger?: React.ReactNode;
  variant?: "danger" | "primary";
}) {
  const [open, setOpen] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  const router = useRouter();

  return (
    <Modal
      open={open}
      onOpenChange={setOpen}
      title={title}
      trigger={
        trigger ?? (
          <Button variant="ghost" size="icon" aria-label={title} title={title}>
            <Trash2 className="h-3.5 w-3.5 text-zinc-500" />
          </Button>
        )
      }
    >
      <p className="px-5 py-5 text-sm text-zinc-600">{description}</p>
      <div className="flex justify-end gap-2 border-t border-zinc-100 bg-zinc-50/80 px-5 py-3">
        <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
          Cancel
        </Button>
        <Button
          variant={variant}
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const res = await action();
              if (!res.ok) return void toast.error(res.error);
              toast.success(res.message ?? "Done");
              setOpen(false);
              if (redirectTo) router.push(redirectTo);
              else router.refresh();
            })
          }
        >
          {pending && <Loader2 className="h-4 w-4 animate-spin" />}
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------
 * One-click button for a no-argument action (approve, mark paid…)
 * ------------------------------------------------------------------ */
export function ActionButton({
  action,
  children,
  variant = "outline",
  size = "sm",
  title,
  className,
}: {
  action: () => Promise<ActionResult<unknown>>;
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "outline";
  size?: "sm" | "md" | "icon";
  title?: string;
  className?: string;
}) {
  const [pending, startTransition] = React.useTransition();
  const router = useRouter();
  return (
    <Button
      variant={variant}
      size={size}
      title={title}
      aria-label={title}
      className={className}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const res = await action();
          if (!res.ok) return void toast.error(res.error);
          toast.success(res.message ?? "Done");
          router.refresh();
        })
      }
    >
      {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
      {children}
    </Button>
  );
}

/* ------------------------------------------------------------------
 * Pill-shaped inline select that saves on change (status, stage…)
 * ------------------------------------------------------------------ */
const PILL_TONE: Record<Tone, string> = {
  zinc: "bg-zinc-100 text-zinc-700",
  blue: "bg-blue-50 text-blue-700",
  violet: "bg-violet-50 text-violet-700",
  red: "bg-red-50 text-red-700",
  green: "bg-emerald-50 text-emerald-700",
  amber: "bg-amber-50 text-amber-800",
};

export function InlineSelect({
  value,
  options,
  onChange,
  label = "Change status",
  disabled,
}: {
  value: string;
  options: readonly { value: string; label: string; tone?: Tone }[];
  onChange: (value: string) => Promise<ActionResult<unknown>>;
  label?: string;
  disabled?: boolean;
}) {
  const [current, setCurrent] = React.useState(value);
  const [pending, startTransition] = React.useTransition();
  const router = useRouter();

  React.useEffect(() => setCurrent(value), [value]);
  const tone = options.find((o) => o.value === current)?.tone ?? "zinc";

  return (
    <select
      aria-label={label}
      value={current}
      disabled={pending || disabled}
      className={cn(
        "cursor-pointer rounded-full border-0 py-0.5 pl-2 pr-6 text-xs font-medium outline-none ring-1 ring-inset ring-black/5 focus:ring-2 focus:ring-indigo-500/40 disabled:cursor-default",
        PILL_TONE[tone],
        pending && "opacity-60",
      )}
      onChange={(e) => {
        const next = e.target.value;
        const prev = current;
        setCurrent(next);
        startTransition(async () => {
          const res = await onChange(next);
          if (!res.ok) {
            setCurrent(prev);
            toast.error(res.error);
          } else {
            toast.success(res.message ?? `Updated to ${options.find((o) => o.value === next)?.label ?? next}`);
            router.refresh();
          }
        });
      }}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/* ------------------------------------------------------------------
 * Print / Save as PDF
 * ------------------------------------------------------------------ */
export function PrintButton({ label = "Print / PDF" }: { label?: string }) {
  return (
    <Button variant="outline" onClick={() => window.print()}>
      <Printer className="h-4 w-4" /> {label}
    </Button>
  );
}
