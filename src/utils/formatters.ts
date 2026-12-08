import type {
  AccountabilityPinTone,
  IssueStatus,
  MapFeature,
  MapFeatureState,
  ProjectStatus,
  Severity,
} from "@/types/citytrace";

/* ------------------------------------------------------------------ */
/* Currency — Bangladeshi Taka, South Asian grouping                   */
/* ------------------------------------------------------------------ */

/**
 * Formats an amount in Taka using South Asian numbering, e.g. ৳ 4,80,00,000.
 */
export function formatBdt(amount: number): string {
  const formatted = new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
  return `৳ ${formatted}`;
}

/** Compact BDT shorthand in Crore (Cr) or Lakh (L) for tight badges. */
export function formatBdtCompact(amount: number): string {
  if (amount >= 10_000_000) {
    return `৳ ${(amount / 10_000_000).toFixed(2)} Cr`;
  }
  if (amount >= 100_000) {
    return `৳ ${(amount / 100_000).toFixed(2)} L`;
  }
  return formatBdt(amount);
}

/** Percentage with one decimal, clamped to a sensible range. */
export function formatPercent(value: number, digits = 1): string {
  return `${value.toFixed(digits)}%`;
}

/* ------------------------------------------------------------------ */
/* Dates                                                               */
/* ------------------------------------------------------------------ */

const DATE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/**
 * Formats an ISO date (YYYY-MM-DD) as "4 Jul 2025".
 * UTC is pinned so date-only strings never shift by a day.
 */
export function formatDate(iso: string): string {
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return DATE_FORMATTER.format(parsed);
}

/** Whole days between two ISO dates (b − a). */
export function daysBetween(a: string, b: string): number {
  const start = new Date(`${a}T00:00:00Z`).getTime();
  const end = new Date(`${b}T00:00:00Z`).getTime();
  return Math.round((end - start) / 86_400_000);
}

/* ------------------------------------------------------------------ */
/* Tones — Apple-inspired semantic light palette                       */
/* ------------------------------------------------------------------ */

export type Tone = "danger" | "warn" | "ok" | "info" | "purple" | "neutral";

export interface ToneStyle {
  /** Raw hex for the 3D scene and inline chart styles. */
  hex: string;
  label: string;
  text: string;
  badge: string;
  dot: string;
  bar: string;
  ring: string;
}

/**
 * The design system's status colours (see src/lib/status.ts): red for
 * problems and lateness, ochre for waiting, blue for being fixed, green for
 * fixed. "purple" is kept as a name for older callers and draws as blue.
 */
export const TONES: Record<Tone, ToneStyle> = {
  danger: {
    hex: "#A3141C",
    label: "text-gap",
    text: "text-gap",
    badge: "border-transparent bg-transparent text-gap",
    dot: "bg-gap",
    bar: "bg-gap",
    ring: "border-gap bg-paper text-ink",
  },
  warn: {
    hex: "#8A4B00",
    label: "text-st-open",
    text: "text-st-open",
    badge: "border-transparent bg-transparent text-st-open",
    dot: "bg-st-open",
    bar: "bg-st-open",
    ring: "border-st-open bg-paper text-ink",
  },
  ok: {
    hex: "#2D6A39",
    label: "text-st-fixed",
    text: "text-st-fixed",
    badge: "border-transparent bg-transparent text-st-fixed",
    dot: "bg-st-fixed",
    bar: "bg-st-fixed",
    ring: "border-st-fixed bg-paper text-ink",
  },
  info: {
    hex: "#1E4F8F",
    label: "text-st-progress",
    text: "text-st-progress",
    badge: "border-transparent bg-transparent text-st-progress",
    dot: "bg-st-progress",
    bar: "bg-st-progress",
    ring: "border-st-progress bg-paper text-ink",
  },
  purple: {
    hex: "#1E4F8F",
    label: "text-st-progress",
    text: "text-st-progress",
    badge: "border-transparent bg-transparent text-st-progress",
    dot: "bg-st-progress",
    bar: "bg-st-progress",
    ring: "border-st-progress bg-paper text-ink",
  },
  neutral: {
    hex: "#6B665C",
    label: "text-ink-3",
    text: "text-ink",
    badge: "border-transparent bg-transparent text-ink-2",
    dot: "bg-ink-3",
    bar: "bg-ink-3",
    ring: "border-ink bg-paper text-ink",
  },
};

export function toneStyle(tone: Tone): ToneStyle {
  return TONES[tone];
}

/* ------------------------------------------------------------------ */
/* Status → tone, shared by every module                               */
/* ------------------------------------------------------------------ */

export function issueStatusTone(status: IssueStatus): Tone {
  switch (status) {
    case "resolved":
      return "ok";
    case "reopened":
      return "danger";
    case "reported":
    case "under_review":
      return "warn";
    case "in_progress":
    case "awaiting_verification":
      return "info";
  }
}

export const ACCOUNTABILITY_PIN_HEX: Record<AccountabilityPinTone, string> = {
  reported: "#8A4B00",
  under_review: "#8A4B00",
  in_progress: "#1E4F8F",
  awaiting_verification: "#1E4F8F",
  alert: "#A3141C",
  verified_resolved: "#2D6A39",
};

export function mapPinHex(feature: Pick<MapFeature, "state" | "pinTone">): string {
  if (feature.pinTone) {
    return ACCOUNTABILITY_PIN_HEX[feature.pinTone];
  }
  return TONES[mapFeatureTone(feature.state)].hex;
}

export function mapPinTone(feature: Pick<MapFeature, "state" | "pinTone">): Tone {
  if (feature.pinTone) {
    switch (feature.pinTone) {
      case "reported":
      case "under_review":
        return "warn";
      case "in_progress":
      case "awaiting_verification":
        return "info";
      case "alert":
        return "danger";
      case "verified_resolved":
        return "ok";
    }
  }
  return mapFeatureTone(feature.state);
}

export function projectStatusTone(status: ProjectStatus): Tone {
  switch (status) {
    case "completed":
      return "ok";
    case "active":
      return "info";
    case "delayed":
    case "stalled":
      return "danger";
    case "planned":
      return "neutral";
  }
}

export function severityTone(severity: Severity): Tone {
  switch (severity) {
    case "critical":
      return "danger";
    case "high":
      return "warn";
    case "moderate":
      return "info";
    case "low":
      return "neutral";
  }
}

/**
 * Marker tone in the 3D explorer.
 * Green = active or verified completed, amber = delayed, red = unresolved.
 */
export function mapFeatureTone(state: MapFeatureState): Tone {
  switch (state) {
    case "unresolved":
      return "danger";
    case "delayed":
      return "warn";
    case "active":
    case "completed":
      return "ok";
  }
}
