"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { money, moneyCompact } from "@/lib/utils";

/**
 * Chart palette — categorical slots in a fixed, colour-blind-validated
 * order. Colour follows the entity (Revenue is always slot 1, Expenses
 * slot 2, Profit slot 3) and never cycles: a 9th category folds into "Other".
 */
export const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
export const OTHER = "#a1a1aa";
const GRID = "#f0f0f1";
const AXIS = "#71717a";

type TooltipRow = { name: string; value: number; color: string };

function TooltipBox({ title, rows, format }: { title?: string; rows: TooltipRow[]; format: (n: number) => string }) {
  return (
    <div className="min-w-40 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs shadow-lg">
      {title && <p className="mb-1.5 font-medium text-zinc-900">{title}</p>}
      <ul className="space-y-1">
        {rows.map((r) => (
          <li key={r.name} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-zinc-600">
              <span className="h-2 w-2 rounded-full" style={{ background: r.color }} />
              {r.name}
            </span>
            <span className="font-medium tabular-nums text-zinc-900">{format(r.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Legend({ items }: { items: { name: string; color: string; kind?: "bar" | "line" }[] }) {
  return (
    <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-600">
      {items.map((i) => (
        <span key={i.name} className="inline-flex items-center gap-1.5">
          {i.kind === "line" ? (
            <span className="h-0.5 w-3.5 rounded" style={{ background: i.color }} />
          ) : (
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />
          )}
          {i.name}
        </span>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------
 * Revenue vs expenses (bars) with profit (line) — one shared money axis.
 * ------------------------------------------------------------------ */
export function MoneyFlowChart({
  data,
  currency = "INR",
  height = 280,
}: {
  data: { label: string; revenue: number; expenses: number; profit: number }[];
  currency?: string;
  height?: number;
}) {
  const fmt = (n: number) => money(n, currency);
  return (
    <div>
      <Legend
        items={[
          { name: "Revenue", color: SERIES[0] },
          { name: "Expenses", color: SERIES[1] },
          { name: "Net profit", color: SERIES[2], kind: "line" },
        ]}
      />
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: AXIS, fontSize: 11 }} />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={56}
              tick={{ fill: AXIS, fontSize: 11 }}
              tickFormatter={(v: number) => moneyCompact(v, currency)}
            />
            <Tooltip
              cursor={{ fill: "rgba(0,0,0,0.04)" }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <TooltipBox
                    title={String(label)}
                    format={fmt}
                    rows={payload.map((p) => ({ name: String(p.name), value: Number(p.value), color: String(p.color) }))}
                  />
                ) : null
              }
            />
            <Bar dataKey="revenue" name="Revenue" fill={SERIES[0]} radius={[4, 4, 0, 0]} maxBarSize={22} />
            <Bar dataKey="expenses" name="Expenses" fill={SERIES[1]} radius={[4, 4, 0, 0]} maxBarSize={22} />
            <Line
              dataKey="profit"
              name="Net profit"
              type="monotone"
              stroke={SERIES[2]}
              strokeWidth={2}
              dot={{ r: 3, fill: SERIES[2], stroke: "#fff", strokeWidth: 2 }}
              activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------
 * Donut + direct-labelled legend list (identity never colour-alone).
 * ------------------------------------------------------------------ */
export function DonutChart({
  data,
  currency = "INR",
  centerLabel,
  emptyText = "No data yet",
  maxSlices = 6,
}: {
  data: { name: string; value: number }[];
  currency?: string;
  centerLabel?: string;
  emptyText?: string;
  maxSlices?: number;
}) {
  const sorted = [...data].filter((d) => d.value > 0).sort((a, b) => b.value - a.value);
  const head = sorted.slice(0, maxSlices);
  const rest = sorted.slice(maxSlices).reduce((a, d) => a + d.value, 0);
  const slices = [...head.map((d, i) => ({ ...d, color: SERIES[i] })), ...(rest > 0 ? [{ name: "Other", value: rest, color: OTHER }] : [])];
  const total = slices.reduce((a, d) => a + d.value, 0);

  if (!total) return <p className="py-10 text-center text-sm text-zinc-500">{emptyText}</p>;

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <div className="relative h-44 w-44 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={slices} dataKey="value" nameKey="name" innerRadius="64%" outerRadius="100%" stroke="#fff" strokeWidth={2} isAnimationActive={false}>
              {slices.map((s) => (
                <Cell key={s.name} fill={s.color} />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <TooltipBox
                    format={(n) => `${money(n, currency)} · ${((n / total) * 100).toFixed(0)}%`}
                    rows={payload.map((p) => ({ name: String(p.name), value: Number(p.value), color: String((p.payload as { color: string }).color) }))}
                  />
                ) : null
              }
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-base font-semibold tabular-nums text-zinc-900">{moneyCompact(total, currency)}</span>
          {centerLabel && <span className="text-[11px] text-zinc-500">{centerLabel}</span>}
        </div>
      </div>
      <ul className="w-full min-w-0 space-y-1.5 text-xs">
        {slices.map((s) => (
          <li key={s.name} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2 text-zinc-700">
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: s.color }} />
              <span className="truncate">{s.name}</span>
            </span>
            <span className="shrink-0 tabular-nums text-zinc-900">
              {moneyCompact(s.value, currency)} <span className="text-zinc-500">· {((s.value / total) * 100).toFixed(0)}%</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------
 * Single-series column chart (hours per week, pipeline by stage…)
 * ------------------------------------------------------------------ */
export function ColumnChart({
  data,
  format = "number",
  currency = "INR",
  height = 200,
  name = "Value",
  color = SERIES[0],
}: {
  data: { label: string; value: number }[];
  format?: "number" | "money" | "hours";
  currency?: string;
  height?: number;
  name?: string;
  color?: string;
}) {
  const fmt = (n: number) =>
    format === "money" ? money(n, currency) : format === "hours" ? `${n.toFixed(1)}h` : new Intl.NumberFormat("en-IN").format(n);
  const tick = (n: number) => (format === "money" ? moneyCompact(n, currency) : format === "hours" ? `${n}h` : String(n));
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="30%">
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: AXIS, fontSize: 11 }} interval={0} />
          <YAxis tickLine={false} axisLine={false} width={48} tick={{ fill: AXIS, fontSize: 11 }} tickFormatter={tick} allowDecimals={false} />
          <Tooltip
            cursor={{ fill: "rgba(0,0,0,0.04)" }}
            content={({ active, payload, label }) =>
              active && payload?.length ? <TooltipBox title={String(label)} format={fmt} rows={[{ name, value: Number(payload[0].value), color }]} /> : null
            }
          />
          <Bar dataKey="value" name={name} fill={color} radius={[4, 4, 0, 0]} maxBarSize={32} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
