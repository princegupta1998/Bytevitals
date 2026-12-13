import { brandInitials } from "@/lib/brand";
import { cn } from "@/lib/utils";

/** ByteVitals logo mark: initials on the brand gradient with a small pulse dot. */
export function BrandMark({ name, size = "md", className }: { name?: string | null; size?: "sm" | "md" | "lg"; className?: string }) {
  const s = { sm: "h-7 w-7 text-[10px] rounded-md", md: "h-8 w-8 text-xs rounded-lg", lg: "h-11 w-11 text-sm rounded-xl" }[size];
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center bg-gradient-to-br from-indigo-500 via-violet-600 to-fuchsia-600 font-bold tracking-tight text-white print:bg-indigo-600",
        s,
        className,
      )}
    >
      {brandInitials(name)}
      <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-white/90 print:hidden" aria-hidden />
    </span>
  );
}
