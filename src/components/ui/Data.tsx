import type { ReactNode } from "react";
import Link from "next/link";
import { TONES, type Tone } from "@/utils/formatters";

/* ------------------------------------------------------------------ */
/* Stat cards                                                          */
/* ------------------------------------------------------------------ */

interface StatCardProps {
  label: string;
  value: string;
  hint?: string;
  tone?: Tone;
  /** Kept for older callers; the design system does not draw icons on figures. */
  icon?: ReactNode;
  href?: string;
}

/**
 * A figure with its label, set like a statistic in a newspaper: a heavy rule,
 * a big serif number, plain words. Red only when the figure is a problem.
 */
export function StatCard({ label, value, hint, tone = "neutral", href }: StatCardProps) {
  const valueColor = tone === "danger" ? TONES.danger.text : "text-ink";
  const body = (
    <>
      <p className="font-display text-[2.25rem] leading-none font-medium tracking-[-0.025em] tabular-nums">
        <span className={valueColor}>{value}</span>
      </p>
      <p className="mt-2 text-[14px] font-semibold text-ink decoration-1 underline-offset-4 group-hover:underline">
        {label}
      </p>
      {hint ? <p className="mt-1 text-[13px] leading-snug text-ink-3">{hint}</p> : null}
    </>
  );
  const shared = `flex flex-col border-t-2 border-ink pt-3 pb-1 ${href ? "group" : ""}`;
  if (href) {
    return (
      <Link href={href} className={shared} aria-label={`${label}: ${value}`}>
        {body}
      </Link>
    );
  }
  return <div className={shared}>{body}</div>;
}

/* ------------------------------------------------------------------ */
/* Progress                                                            */
/* ------------------------------------------------------------------ */

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

interface ProgressBarProps {
  /** 0–100. */
  value: number;
  tone?: Tone;
  className?: string;
  /** Accessible description of what the bar represents. */
  label?: string;
}

export function ProgressBar({
  value,
  tone = "info",
  className = "",
  label,
}: ProgressBarProps) {
  const width = clampPercent(value);
  return (
    <div
      className={`h-2 w-full overflow-hidden bg-paper-2 ${className}`}
      role="img"
      aria-label={label ?? `${width.toFixed(0)} percent`}
    >
      <div
        className={`h-full transition-all duration-300 ${TONES[tone].bar}`}
        style={{ width: `${width}%` }}
      />
    </div>
  );
}

/**
 * Budget bar that makes the evidence gap visible.
 *
 * Green   = spend backed by independent evidence
 * Hatched = reported spend with no verified evidence behind it
 * Empty   = unspent allocation
 */
export function SpendBar({
  allocated,
  reported,
  verified,
  height = "h-2.5",
}: {
  allocated: number;
  reported: number;
  verified?: number;
  height?: string;
}) {
  const denominator = allocated > 0 ? allocated : 1;
  const reportedPct = clampPercent((reported / denominator) * 100);
  const verifiedPct = clampPercent(((verified ?? 0) / denominator) * 100);
  const verifiedLabel =
    verified === undefined ? "no verified spend on file" : `${verifiedPct.toFixed(0)}% verified`;

  return (
    <div
      className={`relative w-full overflow-hidden bg-paper-2 ${height}`}
      role="img"
      aria-label={`Reported spend ${reportedPct.toFixed(0)}% of allocation, ${verifiedLabel}`}
    >
      <div className="ct-hatch absolute inset-y-0 left-0" style={{ width: `${reportedPct}%` }} />
      <div
        className="absolute inset-y-0 left-0 bg-ink"
        style={{ width: `${verifiedPct}%` }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Empty state                                                         */
/* ------------------------------------------------------------------ */

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className = "",
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 rounded-card bg-paper-2 px-6 py-10 text-center ${className}`}
    >
      {icon ? <span className="text-ink-3">{icon}</span> : null}
      <div>
        <p className="text-[14px] font-semibold text-ink">{title}</p>
        <p className="mx-auto mt-1 max-w-sm text-[13px] leading-relaxed text-ink-3">
          {description}
        </p>
      </div>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Key/value rows                                                      */
/* ------------------------------------------------------------------ */

export function KeyValue({
  label,
  value,
  tone,
}: {
  label: string;
  value: ReactNode;
  tone?: Tone;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-rule py-2 last:border-0">
      <dt className="text-[12.5px] text-ink-3">{label}</dt>
      <dd
        className={`text-right text-[13px] font-medium tabular-nums ${
          tone ? TONES[tone].text : "text-ink"
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
