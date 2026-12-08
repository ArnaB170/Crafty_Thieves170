import { TONE_COLOR, type StatusInfo, type StatusTone } from "@/lib/status";

/** One shape per tone, so status never depends on colour alone. */
export function StatusMark({ tone, size = 11 }: { tone: StatusTone; size?: number }) {
  const color = TONE_COLOR[tone];
  const common = { width: size, height: size, viewBox: "0 0 12 12", "aria-hidden": true, focusable: false } as const;
  switch (tone) {
    case "open":
      return (
        <svg {...common}>
          <circle cx="6" cy="6" r="4.5" fill="none" style={{ stroke: color }} strokeWidth="2" />
        </svg>
      );
    case "progress":
      return (
        <svg {...common}>
          <circle cx="6" cy="6" r="4.5" fill="none" style={{ stroke: color }} strokeWidth="2" />
          <path d="M6 1.5 A4.5 4.5 0 0 1 6 10.5 Z" style={{ fill: color }} />
        </svg>
      );
    case "fixed":
      return (
        <svg {...common}>
          <circle cx="6" cy="6" r="5.5" style={{ fill: color }} />
        </svg>
      );
    case "problem":
      return (
        <svg {...common}>
          <path d="M6 0.8 L11.4 11 H0.6 Z" style={{ fill: color }} />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <rect x="1" y="5" width="10" height="2" style={{ fill: color }} />
        </svg>
      );
  }
}

/**
 * A status, in words with a small mark. Deliberately not a pill: on a page of
 * records, badges should be quiet. Use at most two per list row.
 */
export function StatusBadge({ status, className = "" }: { status: StatusInfo; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-meta font-semibold whitespace-nowrap ${className}`}
      style={{ color: TONE_COLOR[status.tone] }}
    >
      <StatusMark tone={status.tone} />
      {status.label}
    </span>
  );
}
