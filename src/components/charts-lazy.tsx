"use client";

import dynamic from "next/dynamic";

/**
 * Charts are loaded after the page shows, so the heavy charting library
 * never blocks the first paint. A same-size placeholder prevents layout jump.
 */
function Placeholder({ height }: { height: number }) {
  return <div className="w-full animate-pulse rounded-lg bg-zinc-100" style={{ height }} aria-hidden />;
}

export const MoneyFlowChart = dynamic(() => import("./charts").then((m) => m.MoneyFlowChart), {
  ssr: false,
  loading: () => <Placeholder height={300} />,
});

export const DonutChart = dynamic(() => import("./charts").then((m) => m.DonutChart), {
  ssr: false,
  loading: () => <Placeholder height={176} />,
});

export const ColumnChart = dynamic(() => import("./charts").then((m) => m.ColumnChart), {
  ssr: false,
  loading: () => <Placeholder height={200} />,
});
