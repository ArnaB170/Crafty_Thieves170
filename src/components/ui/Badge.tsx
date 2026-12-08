import type { ReactNode } from "react";
import { StatusMark } from "@/components/ds/StatusBadge";
import type { StatusTone } from "@/lib/status";
import type { Tone } from "@/utils/formatters";

/** Old tone names → the design system's status tones (one colour and one shape each). */
const TO_STATUS: Record<Tone, StatusTone> = {
  danger: "problem",
  warn: "open",
  ok: "fixed",
  info: "progress",
  purple: "progress",
  neutral: "neutral",
};

const TEXT: Record<StatusTone, string> = {
  problem: "text-gap",
  open: "text-st-open",
  progress: "text-st-progress",
  fixed: "text-st-fixed",
  neutral: "text-ink-2",
};

interface BadgeProps {
  children: ReactNode;
  tone?: Tone;
  /** Kept for older callers: coloured badges always show their status mark. */
  dot?: boolean;
  className?: string;
  title?: string;
}

/**
 * A quiet status label: words with a small mark, not a pill. Neutral badges
 * (categories, plain labels) show no mark.
 */
export function Badge({ children, tone = "neutral", className = "", title }: BadgeProps) {
  const status = TO_STATUS[tone];
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1.5 text-[12.5px] font-semibold whitespace-nowrap ${TEXT[status]} ${className}`}
    >
      {status === "neutral" ? null : <StatusMark tone={status} size={10} />}
      {children}
    </span>
  );
}

/** Marks simulated demonstration records. */
export function DemoBadge({ className = "", label = "Demo data" }: { className?: string; label?: string }) {
  return (
    <span
      title="All records, figures and authorities in CityTrace are made up for this demonstration."
      className={`inline-flex items-center rounded-ctl border border-rule px-2 py-0.5 text-[12px] font-semibold text-ink-2 whitespace-nowrap ${className}`}
    >
      {label}
    </span>
  );
}

/** A bare status mark for dense rows. */
export function Dot({ tone = "neutral" }: { tone?: Tone }) {
  return <StatusMark tone={TO_STATUS[tone]} size={9} />;
}
