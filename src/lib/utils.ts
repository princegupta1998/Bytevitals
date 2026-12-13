import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const TZ = process.env.NEXT_PUBLIC_APP_TIMEZONE || process.env.APP_TIMEZONE || "Asia/Kolkata";
const isPlainDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

/* ------------------------------ Dates ------------------------------ */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: TZ,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const plain = isPlainDate(value);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: plain ? "UTC" : TZ,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(plain ? new Date(`${value}T00:00:00Z`) : new Date(value));
}

/** Today's date (YYYY-MM-DD) in the app's time zone. */
export function todayISO(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
}

/** Adds days to a YYYY-MM-DD date string. */
export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Adds months to a YYYY-MM-DD date, clamping the day (31 Jan + 1 month → 28/29 Feb). */
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

export function daysBetween(fromISO: string, toISO: string): number {
  return Math.round((Date.parse(`${toISO}T00:00:00Z`) - Date.parse(`${fromISO}T00:00:00Z`)) / 86_400_000);
}

/** "2026-12" for any YYYY-MM-DD. */
export const monthKey = (iso: string) => iso.slice(0, 7);
export const monthStart = (iso: string) => `${iso.slice(0, 7)}-01`;
export function monthEnd(iso: string): string {
  return addDays(addMonths(monthStart(iso), 1), -1);
}
export function monthLabel(key: string, withYear = false): string {
  return new Intl.DateTimeFormat("en-IN", { month: "short", year: withYear ? "2-digit" : undefined, timeZone: "UTC" }).format(
    new Date(`${key}-01T00:00:00Z`),
  );
}
/** The last `n` month keys ending with the month of `endISO`, oldest first. */
export function lastMonths(n: number, endISO = todayISO()): string[] {
  return Array.from({ length: n }, (_, i) => monthKey(addMonths(monthStart(endISO), i - (n - 1))));
}

export function relativeDays(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = daysBetween(todayISO(), iso.slice(0, 10));
  if (d === 0) return "today";
  if (d === 1) return "tomorrow";
  if (d === -1) return "yesterday";
  return d > 0 ? `in ${d} days` : `${-d} days ago`;
}

/* ------------------------------ Money & numbers ------------------------------ */
export function money(amount: number | null | undefined, currency = "INR", opts?: { decimals?: boolean }): string {
  const n = Number(amount ?? 0);
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: opts?.decimals ? 2 : 0,
    minimumFractionDigits: opts?.decimals ? 2 : 0,
  }).format(n);
}

/** ₹4.5L, ₹1.2Cr / $45K — for chart axes and tight tiles. */
export function moneyCompact(amount: number | null | undefined, currency = "INR"): string {
  const n = Number(amount ?? 0);
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  const symbol = new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 0 })
    .formatToParts(0)
    .find((p) => p.type === "currency")?.value ?? "";
  const fmt = (v: number) => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)).replace(/\.?0+$/, "");
  if (currency === "INR") {
    if (abs >= 1e7) return `${sign}${symbol}${fmt(abs / 1e7)}Cr`;
    if (abs >= 1e5) return `${sign}${symbol}${fmt(abs / 1e5)}L`;
    if (abs >= 1e3) return `${sign}${symbol}${fmt(abs / 1e3)}K`;
    return `${sign}${symbol}${abs.toFixed(0)}`;
  }
  if (abs >= 1e9) return `${sign}${symbol}${fmt(abs / 1e9)}B`;
  if (abs >= 1e6) return `${sign}${symbol}${fmt(abs / 1e6)}M`;
  if (abs >= 1e3) return `${sign}${symbol}${fmt(abs / 1e3)}K`;
  return `${sign}${symbol}${abs.toFixed(0)}`;
}

export const num = (n: number | null | undefined) => new Intl.NumberFormat("en-IN").format(Number(n ?? 0));
export const sum = <T,>(rows: T[] | null | undefined, pick: (r: T) => number | null | undefined) =>
  (rows ?? []).reduce((acc, r) => acc + Number(pick(r) ?? 0), 0);
export const round2 = (n: number) => Math.round(n * 100) / 100;

/** Percentage change, or null if there's no baseline. */
export function pctChange(current: number, previous: number): number | null {
  if (!previous) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

export function groupSum<T>(rows: T[], key: (r: T) => string, value: (r: T) => number): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + Number(value(r) ?? 0));
  return m;
}

/* ------------------------------ Time ------------------------------ */
export function formatMinutes(total: number | null | undefined): string {
  if (!total) return "0h";
  const h = Math.floor(total / 60);
  const m = Math.round(total % 60);
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

/** Parses "1h 30m", "1.5h", "90", "90m", "1:30" → minutes. */
export function parseDuration(input: string): number | null {
  const s = input.trim().toLowerCase();
  if (!s) return null;
  if (/^\d+$/.test(s)) return parseInt(s, 10);
  const colon = s.match(/^(\d+):(\d{1,2})$/);
  if (colon) return parseInt(colon[1], 10) * 60 + parseInt(colon[2], 10);
  const decimalHours = s.match(/^(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?$/);
  if (decimalHours) return Math.round(parseFloat(decimalHours[1]) * 60);
  const parts = s.match(/^(?:(\d+)\s*h(?:ours?|rs?)?)?\s*(?:(\d+)\s*m(?:in(?:utes?|s)?)?)?$/);
  if (parts && (parts[1] || parts[2])) return parseInt(parts[1] || "0", 10) * 60 + parseInt(parts[2] || "0", 10);
  return null;
}

/* ------------------------------ Strings & URLs ------------------------------ */
export function hostname(url: string | null | undefined): string {
  if (!url) return "";
  try {
    return new URL(url.startsWith("http") ? url : `https://${url}`).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function normalizeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const v = url.trim();
  if (!v) return null;
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
}

export function initials(name: string | null | undefined): string {
  if (!name) return "?";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

/** `%text%` for .ilike(): escapes the LIKE wildcards % and _ so they match literally. */
export function likePattern(value: string): string {
  return `%${value.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

/**
 * Same pattern, double-quoted for use inside a PostgREST .or("col.ilike.<value>") string,
 * so commas, brackets and dots in what people type can't break the filter.
 */
export function orLike(value: string): string {
  return `"${likePattern(value).replace(/["\\]/g, (c) => `\\${c}`)}"`;
}

/** Builds a lookup map from rows with an id. */
export function byId<T extends { id: string }>(rows: T[] | null | undefined): Map<string, T> {
  return new Map((rows ?? []).map((r) => [r.id, r]));
}
