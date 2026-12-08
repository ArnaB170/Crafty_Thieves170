"use client";

import { Component, useSyncExternalStore, type ReactNode } from "react";
import { ResponsiveContainer } from "recharts";
import { formatBdtCompact } from "@/utils/formatters";

/**
 * Shared light-mode chart scaffolding.
 *
 * Recharts measures its container and renders after hydration. Every chart sits
 * inside an error boundary that falls back to a clean value list.
 */

/* Charts use the design system's colours (see src/lib/status.ts): ink for the
   main series, ochre for reported/waiting, green for fixed/verified, red for
   problems. Thin rules, no shadows. */
export const AXIS_STYLE = { fill: "#6B665C", fontSize: 12 } as const;
export const GRID_STROKE = "#E4DFD3";
export const LEGEND_STYLE = { fontSize: 12, color: "#4F4B42" } as const;
export const TOOLTIP_STYLE = {
  background: "#F7F5F0",
  border: "1px solid #15140F",
  borderRadius: 4,
  boxShadow: "none",
  padding: "10px 12px",
  lineHeight: 1.45,
  fontSize: 13,
  color: "#15140F",
} as const;

export const BAR_TOOLTIP_CURSOR = {
  fill: "rgba(21, 20, 15, 0.05)",
  radius: 0,
} as const;

export const AREA_TOOLTIP_CURSOR = {
  stroke: "rgba(21, 20, 15, 0.35)",
  strokeWidth: 1,
  strokeDasharray: "3 3",
} as const;

/** Names kept for older callers; values are the design system's colours. */
export const PALETTE = {
  orange: "#8A4B00",
  amber: "#8A4B00",
  blue: "#15140F",
  cyan: "#15140F",
  green: "#2D6A39",
  emerald: "#2D6A39",
} as const;

export const GRAPH_COLORS = [
  PALETTE.orange,
  PALETTE.blue,
  PALETTE.green,
] as const;

export const formatBdtValue = (value: unknown): string =>
  formatBdtCompact(Number(value ?? 0));

export const formatDayCount = (value: unknown): string =>
  `${Number(value ?? 0)} days overdue`;

export function DataFallback({ rows }: { rows: Array<[string, string]> }) {
  return (
    <div className="ct-surface-inset rounded-card p-3">
      <p className="text-[11px] font-medium text-ink-3">
        Chart unavailable — values shown below
      </p>
      <ul className="mt-2 space-y-1.5">
        {rows.map(([label, value]) => (
          <li
            key={label}
            className="flex items-baseline justify-between gap-3 text-[12px]"
          >
            <span className="truncate text-ink-2">{label}</span>
            <span className="shrink-0 font-semibold text-ink tabular-nums">{value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export class ChartBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("CityTrace chart failed to render:", error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const emptySubscribe = () => () => {};

export function useMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

export function ChartFrame({ height, children }: { height: number; children: ReactNode }) {
  const mounted = useMounted();
  if (!mounted) {
    return <div className="ct-skeleton rounded-card" style={{ height }} aria-hidden="true" />;
  }
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        {children as React.ReactElement}
      </ResponsiveContainer>
    </div>
  );
}
