"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Boxes,
  Briefcase,
  CalendarClock,
  CreditCard,
  FileText,
  FolderKanban,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Receipt,
  Repeat,
  Settings,
  Tag,
  Target,
  UsersRound,
  Wallet,
  X,
} from "lucide-react";
import { signOut } from "@/actions/auth";
import { BrandMark } from "@/components/brand-mark";
import { Avatar } from "@/components/ui";
import { BRAND } from "@/lib/brand";
import { ROLE_LABEL, type Role } from "@/lib/constants";
import { can, type Capability } from "@/lib/permissions";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; cap?: Capability; badgeKey?: keyof Badges };
type Badges = { pendingExpenses?: number; overdueInvoices?: number; myOpenTasks?: number };

const GROUPS: { title: string; items: NavItem[] }[] = [
  { title: "", items: [{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard }] },
  {
    title: "Sales",
    items: [
      { href: "/leads", label: "Leads & pipeline", icon: Target },
      { href: "/clients", label: "Clients", icon: Briefcase },
    ],
  },
  {
    title: "Delivery",
    items: [
      { href: "/projects", label: "Projects", icon: FolderKanban },
      { href: "/tasks", label: "Tasks", icon: ListChecks, badgeKey: "myOpenTasks" },
      { href: "/time", label: "Timesheets", icon: CalendarClock },
    ],
  },
  {
    title: "Offerings",
    items: [
      { href: "/services", label: "Services & pricing", icon: Tag },
      { href: "/products", label: "Products & tools", icon: Boxes },
    ],
  },
  {
    title: "Finance",
    items: [
      { href: "/invoices", label: "Invoices", icon: FileText, cap: "invoices.view", badgeKey: "overdueInvoices" },
      { href: "/payments", label: "Payments", icon: Wallet, cap: "finance.view" },
      { href: "/expenses", label: "Expenses", icon: Receipt, badgeKey: "pendingExpenses" },
      { href: "/subscriptions", label: "Subscriptions", icon: Repeat, cap: "subscriptions.view" },
      { href: "/payroll", label: "Payroll", icon: CreditCard, cap: "payroll.manage" },
      { href: "/reports", label: "Reports & export", icon: BarChart3, cap: "reports.view" },
    ],
  },
  {
    title: "Company",
    items: [
      { href: "/team", label: "Team", icon: UsersRound },
      { href: "/vault", label: "Credential vault", icon: KeyRound },
      { href: "/activity", label: "Activity log", icon: Activity },
      { href: "/settings", label: "Settings", icon: Settings, cap: "settings.manage" },
    ],
  },
];

export function Sidebar({
  name,
  email,
  role,
  companyName,
  badges = {},
}: {
  name: string;
  email: string;
  role: Role;
  companyName: string;
  badges?: Badges;
}) {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => setOpen(false), [pathname]);

  const nav = (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
      {GROUPS.map((g) => {
        const items = g.items.filter((i) => !i.cap || can(role, i.cap));
        if (!items.length) return null;
        return (
          <div key={g.title || "main"}>
            {g.title && <p className="mb-1 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{g.title}</p>}
            <div className="space-y-0.5">
              {items.map(({ href, label, icon: Icon, badgeKey }) => {
                const active = pathname === href || pathname.startsWith(`${href}/`);
                const badge = badgeKey ? badges[badgeKey] : undefined;
                return (
                  <Link
                    key={href}
                    href={href}
                    className={cn(
                      "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors",
                      active ? "bg-white/10 text-white" : "text-zinc-400 hover:bg-white/5 hover:text-zinc-100",
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="flex-1 truncate">{label}</span>
                    {!!badge && (
                      <span className="rounded-full bg-indigo-500 px-1.5 py-px text-[10px] font-semibold text-white tabular-nums">{badge}</span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );

  const brand = (
    <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5 px-5 py-5">
      <BrandMark name={companyName} />
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold tracking-tight text-white">{companyName}</span>
        <span className="block text-[11px] text-zinc-500">{companyName === BRAND.name ? BRAND.panelLabel : `${BRAND.product} · ${BRAND.panelLabel}`}</span>
      </span>
    </Link>
  );

  const footer = (
    <div className="border-t border-white/10 p-3">
      <Link href="/team/me" className="flex items-center gap-2.5 rounded-md px-2 py-2 hover:bg-white/5">
        <Avatar name={name} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-zinc-100">{name}</span>
          <span className="block truncate text-[11px] text-zinc-500" title={email}>
            {ROLE_LABEL[role]}
          </span>
        </span>
      </Link>
      <form action={signOut}>
        <button className="mt-1 flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-zinc-400 hover:bg-white/5 hover:text-zinc-100">
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </form>
    </div>
  );

  return (
    <>
      {/* Mobile top bar */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-zinc-800 bg-zinc-950 px-4 py-2 lg:hidden print:hidden">
        <Link href="/dashboard" className="flex items-center gap-2">
          <BrandMark name={companyName} size="sm" />
          <span className="text-sm font-semibold text-white">{companyName}</span>
        </Link>
        <button aria-label="Open menu" className="rounded-md p-2 text-zinc-300 hover:bg-white/10" onClick={() => setOpen(true)}>
          <Menu className="h-5 w-5" />
        </button>
      </div>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden print:hidden">
          <div className="absolute inset-0 bg-zinc-950/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-64 flex-col bg-zinc-950 shadow-xl">
            <div className="flex items-center justify-between pr-3">
              {brand}
              <button aria-label="Close menu" className="rounded-md p-2 text-zinc-300 hover:bg-white/10" onClick={() => setOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            {nav}
            {footer}
          </aside>
        </div>
      )}

      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col bg-zinc-950 lg:flex print:hidden">
        {brand}
        {nav}
        {footer}
      </aside>
    </>
  );
}

