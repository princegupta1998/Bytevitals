import Link from "next/link";
import { money } from "@/lib/utils";

/** Ranked horizontal bars rendered in plain HTML — labels and values always visible. */
export function BarList({
  items,
  currency = "INR",
  format = "money",
  color = "#257de0",
  emptyText = "Nothing to show yet",
}: {
  items: { label: string; value: number; href?: string; sub?: string }[];
  currency?: string;
  format?: "money" | "number" | "hours";
  color?: string;
  emptyText?: string;
}) {
  const max = Math.max(...items.map((i) => i.value), 0);
  if (!items.length || !max) return <p className="py-6 text-center text-sm text-zinc-500">{emptyText}</p>;
  const fmt = (n: number) =>
    format === "money" ? money(n, currency) : format === "hours" ? `${(n / 60).toFixed(1)}h` : new Intl.NumberFormat("en-IN").format(n);
  return (
    <ul className="space-y-2.5">
      {items.map((i, idx) => {
        const label = i.href ? (
          <Link href={i.href} className="truncate hover:text-indigo-600 hover:underline">
            {i.label}
          </Link>
        ) : (
          <span className="truncate">{i.label}</span>
        );
        return (
          <li key={`${i.href ?? i.label}-${idx}`} className="text-sm">
            <div className="mb-1 flex items-baseline justify-between gap-3">
              <span className="flex min-w-0 items-baseline gap-1.5 text-zinc-700">
                {label}
                {i.sub && <span className="shrink-0 text-xs text-zinc-400">{i.sub}</span>}
              </span>
              <span className="shrink-0 font-medium tabular-nums text-zinc-900">{fmt(i.value)}</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-zinc-100">
              <div className="h-full rounded-full" style={{ width: `${Math.max(2, (i.value / max) * 100)}%`, background: color }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
