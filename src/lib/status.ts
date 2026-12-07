import type { IssueStatus, ProjectStatus } from "@/types/citytrace";
import type { Language } from "./bangla";

/**
 * The status set. Every status in CityTrace falls into one of five tones, and
 * each tone has one colour and one shape, used the same way on every page,
 * the map and the charts. The shape matters: it keeps statuses readable for
 * people who can't tell the colours apart.
 *
 *   open      ○  ochre   reported, someone is looking at it
 *   progress  ◐  blue    being fixed, or waiting for a check
 *   fixed     ●  green   fixed (and checked, where a check exists)
 *   problem   ▲  red     broke again, late, stopped
 *   neutral   –  grey    not started
 */
export type StatusTone = "open" | "progress" | "fixed" | "problem" | "neutral";

export const TONE_COLOR: Record<StatusTone, string> = {
  open: "var(--ct-st-open)",
  progress: "var(--ct-st-progress)",
  fixed: "var(--ct-st-fixed)",
  problem: "var(--ct-gap)",
  neutral: "var(--ct-ink-3)",
};

/** Same colours as plain hex, for places that can't read CSS variables (charts, the map, canvas). */
export const TONE_HEX: Record<StatusTone, string> = {
  open: "#8A4B00",
  progress: "#1E4F8F",
  fixed: "#2D6A39",
  problem: "#A3141C",
  neutral: "#6B665C",
};

export interface StatusInfo {
  tone: StatusTone;
  label: string;
}

const ISSUE: Record<IssueStatus, { tone: StatusTone; en: string; bn: string }> = {
  reported: { tone: "open", en: "Reported", bn: "রিপোর্ট হয়েছে" },
  under_review: { tone: "open", en: "Being looked at", bn: "দেখা হচ্ছে" },
  in_progress: { tone: "progress", en: "Being fixed", bn: "মেরামত চলছে" },
  awaiting_verification: { tone: "progress", en: "Waiting for a check", bn: "যাচাইয়ের অপেক্ষায়" },
  resolved: { tone: "fixed", en: "Fixed", bn: "ঠিক হয়েছে" },
  reopened: { tone: "problem", en: "Broke again", bn: "আবার নষ্ট হয়েছে" },
};

const PROJECT: Record<ProjectStatus, { tone: StatusTone; en: string; bn: string }> = {
  planned: { tone: "neutral", en: "Not started", bn: "শুরু হয়নি" },
  active: { tone: "progress", en: "Under way", bn: "কাজ চলছে" },
  delayed: { tone: "problem", en: "Late", bn: "দেরি হচ্ছে" },
  stalled: { tone: "problem", en: "Stopped", bn: "কাজ থেমে আছে" },
  completed: { tone: "fixed", en: "Finished", bn: "শেষ হয়েছে" },
};

const OVERDUE = { tone: "problem" as const, en: "Late", bn: "দেরি হচ্ছে" };

export function issueStatus(status: IssueStatus, lang: Language = "en"): StatusInfo {
  const entry = ISSUE[status];
  return { tone: entry.tone, label: entry[lang] };
}

export function projectStatus(status: ProjectStatus, lang: Language = "en"): StatusInfo {
  const entry = PROJECT[status];
  return { tone: entry.tone, label: entry[lang] };
}

export function overdueStatus(lang: Language = "en"): StatusInfo {
  return { tone: OVERDUE.tone, label: OVERDUE[lang] };
}
