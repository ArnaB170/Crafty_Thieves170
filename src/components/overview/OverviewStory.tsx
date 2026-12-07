import type { ReactNode } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Camera,
  History,
  MapPin,
  Repeat,
  Scale,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { CountUp } from "@/components/overview/CountUp";
import { ISSUE_STATUS_LABELS, type Issue, type Project } from "@/types/citytrace";
import {
  formatBdtCompact,
  formatDate,
  formatPercent,
  issueStatusTone,
} from "@/utils/formatters";

/**
 * The Overview is deliberately tiny: the problem, one picture of it, one action
 * (OverviewHero). The longer story pieces below (ProofStrip, RoadStory,
 * HowItWorks) are kept for reuse but are not on the page.
 *
 * Everything shown is computed from the same records as the rest of the app.
 * Nothing is typed in.
 */

export interface RoadCase {
  project: Project;
  /** Every issue filed at the project's location, oldest first. */
  issues: Issue[];
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function repairCycles(road: RoadCase): number {
  return road.issues.filter(
    (issue) => issue.status === "resolved" || issue.status === "reopened"
  ).length;
}

function timesLabel(count: number): string {
  if (count === 1) return "once";
  if (count === 2) return "twice";
  if (count === 3) return "three times";
  return `${count} times`;
}

function spentPercent(project: Project): number {
  return project.allocatedBudgetBdt > 0
    ? (project.reportedExpenditureBdt / project.allocatedBudgetBdt) * 100
    : 0;
}

/* ------------------------------------------------------------------ */
/* 1 · Hero                                                            */
/* ------------------------------------------------------------------ */

/**
 * The whole Overview page: the problem in one line, one sentence on what
 * CityTrace is, one picture of the problem, and one action. Everything else
 * lives on its own page (Dashboard, Civic Issues, Money Tracker, ...).
 */
export function OverviewHero({ road }: { road: RoadCase | null }) {
  const cycles = road ? repairCycles(road) : 0;
  const latest = road ? road.issues[road.issues.length - 1] : undefined;
  const stillOpen = latest ? latest.status !== "resolved" : false;

  return (
    <section
      aria-labelledby="overview-hero-title"
      className="relative isolate flex flex-col overflow-hidden rounded-[28px] bg-[#0B1220] text-white shadow-[0_30px_60px_-30px_rgba(11,18,32,0.7)] lg:min-h-[clamp(520px,calc(100dvh_-_15rem),780px)]"
    >
      {/* Atmosphere: two soft glows, nothing else */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          backgroundImage:
            "radial-gradient(60% 80% at 85% 10%, rgba(255,59,48,0.26) 0%, rgba(255,59,48,0) 60%), radial-gradient(55% 70% at 5% 100%, rgba(0,122,255,0.28) 0%, rgba(0,122,255,0) 60%)",
        }}
      />

      <div className="grid flex-1 gap-10 px-6 py-12 sm:px-10 sm:py-16 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:gap-14 lg:px-14">
        {/* The problem, in one line and one sentence */}
        <div className="flex flex-col items-start gap-6">
          <h1
            id="overview-hero-title"
            className="ct-rise text-[38px] leading-[1.04] font-semibold tracking-[-0.035em] sm:text-[52px] lg:text-[60px]"
          >
            {cycles >= 2 ? (
              <>
                This road was fixed{" "}
                <span className="text-[#FF6B61]">{timesLabel(cycles)}</span>.{" "}
                <span className="text-white/65">
                  {stillOpen ? "It’s still broken." : "Then it broke again."}
                </span>
              </>
            ) : (
              <>
                Every street problem.{" "}
                <span className="text-white/65">Every taka spent fixing it.</span>
              </>
            )}
          </h1>

          <p
            className="ct-rise max-w-[520px] text-[16px] leading-relaxed text-white/75 sm:text-[17.5px]"
            style={{ animationDelay: "100ms" }}
          >
            <strong className="font-semibold text-white">CityTrace</strong> is a public record
            of street problems and the money spent fixing them, so anyone can see where the two
            don’t match.
          </p>

          <Link
            href="/civic-issues/report"
            className="ct-rise inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-[14.5px] font-semibold text-[#0B1220] shadow-[0_10px_30px_-10px_rgba(255,255,255,0.45)] transition-all hover:-translate-y-px hover:bg-[#F2F5FA] active:scale-[0.98]"
            style={{ animationDelay: "180ms" }}
          >
            <Camera className="h-4 w-4" />
            Report a problem
          </Link>
        </div>

        {/* The picture of the problem */}
        {road ? <ReceiptCard road={road} /> : null}
      </div>
    </section>
  );
}

/** "The receipt": what was said vs. what was built. Two bars and one sentence. */
function ReceiptCard({ road }: { road: RoadCase }) {
  const { project } = road;
  const spent = spentPercent(project);
  const built = project.verifiedProgressPercent;
  const gap = Math.max(0, Math.round(spent - built));

  return (
    <div
      className="ct-rise relative rounded-[22px] bg-white p-6 text-[#1D1D1F] shadow-[0_30px_70px_-20px_rgba(0,0,0,0.6)] sm:p-7"
      style={{ animationDelay: "200ms" }}
    >
      <h2 className="text-[19px] leading-snug font-semibold tracking-[-0.015em]">
        {project.location.split(",")[0]}
      </h2>

      <div className="mt-6 space-y-5">
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[13px] font-medium text-[#48484A]">Reported as spent</p>
            <p className="text-[24px] font-semibold tracking-[-0.03em] text-[#C93400] tabular-nums">
              {formatPercent(spent)}
            </p>
          </div>
          <div
            className="mt-1.5 h-3 overflow-hidden rounded-full bg-[#F0F2F5]"
            role="img"
            aria-label={`${formatPercent(spent)} of the budget reported as spent`}
          >
            <div
              className="ct-grow h-full rounded-full bg-linear-to-r from-[#FF9500] to-[#FF6B2C]"
              style={{ width: `${Math.min(100, spent)}%` }}
            />
          </div>
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[13px] font-medium text-[#48484A]">Verified as built</p>
            <p className="text-[24px] font-semibold tracking-[-0.03em] text-[#1A7F37] tabular-nums">
              {formatPercent(built, 0)}
            </p>
          </div>
          <div
            className="mt-1.5 h-3 overflow-hidden rounded-full bg-[#F0F2F5]"
            role="img"
            aria-label={`${formatPercent(built, 0)} of the work verified as built`}
          >
            <div
              className="ct-grow h-full rounded-full bg-linear-to-r from-[#34C759] to-[#28A745]"
              style={{ width: `${Math.min(100, built)}%`, animationDelay: "550ms" }}
            />
          </div>
        </div>
      </div>

      {gap > 0 ? (
        <div className="mt-6 flex items-start gap-2.5 rounded-[14px] bg-[#FF3B30]/[0.07] px-3.5 py-3 ring-1 ring-[#FF3B30]/15">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D70015]" />
          <p className="text-[13.5px] leading-snug text-[#7A0A12]">
            <strong className="font-semibold">A {gap}-point gap</strong> between what was
            reported and what can be proven.
          </p>
        </div>
      ) : null}

      <Link
        href={`/public-projects/${project.id}`}
        className="mt-5 inline-flex items-center gap-1 text-[13.5px] font-semibold text-[#007AFF] hover:underline"
      >
        Open the record <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 2 · Proof strip                                                     */
/* ------------------------------------------------------------------ */

export interface ProofStats {
  unverifiedBdt: number;
  recurringSites: number;
  delayedProjects: number;
  citizenReports: number;
}

export function ProofStrip({ stats }: { stats: ProofStats }) {
  const tiles: Array<{
    key: string;
    href: string;
    icon: ReactNode;
    accent: string;
    value: ReactNode;
    label: string;
  }> = [
    {
      key: "money",
      href: "/money-tracker",
      icon: <Wallet className="h-4 w-4" />,
      accent: "text-[#C93400] bg-[#FF9500]/[0.12]",
      value: (
        <CountUp
          value={stats.unverifiedBdt / 10_000_000}
          decimals={2}
          prefix="৳ "
          suffix=" Cr"
        />
      ),
      label: "reported as spent, with no independent proof",
    },
    {
      key: "recurring",
      href: "/civic-issues",
      icon: <Repeat className="h-4 w-4" />,
      accent: "text-[#D70015] bg-[#FF3B30]/[0.10]",
      value: <CountUp value={stats.recurringSites} />,
      label: "places where the same problem keeps coming back",
    },
    {
      key: "delayed",
      href: "/public-projects?status=delayed",
      icon: <CalendarClock className="h-4 w-4" />,
      accent: "text-[#B25000] bg-[#FF9500]/[0.12]",
      value: <CountUp value={stats.delayedProjects} />,
      label: "public projects past their promised deadline",
    },
    {
      key: "reports",
      href: "/civic-issues",
      icon: <ShieldCheck className="h-4 w-4" />,
      accent: "text-[#0055CC] bg-[#007AFF]/[0.10]",
      value: <CountUp value={stats.citizenReports} />,
      label: "citizen reports on permanent record, none deleted",
    },
  ];

  return (
    <section aria-label="CityTrace at a glance">
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((tile) => (
          <li key={tile.key}>
            <Link
              href={tile.href}
              className="ct-surface ct-card-interactive group flex h-full flex-col gap-3 rounded-[20px] p-5"
            >
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full ${tile.accent}`}
              >
                {tile.icon}
              </span>
              <p className="text-[34px] leading-none font-semibold tracking-[-0.035em] text-[#1D1D1F]">
                {tile.value}
              </p>
              <p className="text-[13.5px] leading-snug text-[#48484A]">{tile.label}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 3 · One road, told as a story                                       */
/* ------------------------------------------------------------------ */

export function RoadStory({ road }: { road: RoadCase }) {
  const { project } = road;
  const latest = road.issues[road.issues.length - 1];
  const spent = spentPercent(project);

  return (
    <section
      id="road-story"
      aria-labelledby="road-story-title"
      className="ct-surface-elevated scroll-mt-6 rounded-[28px] p-6 sm:p-9"
    >
      <div className="grid gap-8 lg:grid-cols-5 lg:gap-12">
        <div className="flex flex-col items-start gap-4 lg:col-span-2">
          <p className="text-[12px] font-semibold tracking-[0.08em] text-[#007AFF] uppercase">
            One road, start to finish
          </p>
          <h2
            id="road-story-title"
            className="text-[28px] leading-[1.1] font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-[34px]"
          >
            Why does the same road keep breaking?
          </h2>
          <p className="text-[15px] leading-relaxed text-[#48484A]">
            Scroll through what the records show on{" "}
            <strong className="font-semibold text-[#1D1D1F]">
              {project.location.split(",")[0]}
            </strong>
            . Each step is a real record you can open. Nothing is edited or hidden after the
            fact.
          </p>

          <div className="mt-1 flex flex-wrap gap-2.5">
            <Link
              href={`/civic-issues/${latest.id}`}
              className="inline-flex items-center gap-2 rounded-full bg-[#007AFF] px-4 py-2.5 text-[13.5px] font-semibold text-white shadow-[0_6px_18px_-6px_rgba(0,122,255,0.55)] transition-all hover:bg-[#0066D6] active:scale-[0.98]"
            >
              Open the issue file <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href={`/ai-investigation?project=${project.id}`}
              className="inline-flex items-center gap-2 rounded-full border border-black/[0.1] bg-white px-4 py-2.5 text-[13.5px] font-semibold text-[#1D1D1F] transition-all hover:bg-[#F9FAFB] active:scale-[0.98]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#007AFF]" />
              Run the AI audit
            </Link>
            <Link
              href={`/city-explorer?feature=issue:${latest.id}`}
              className="inline-flex items-center gap-2 rounded-full border border-black/[0.1] bg-white px-4 py-2.5 text-[13.5px] font-semibold text-[#1D1D1F] transition-all hover:bg-[#F9FAFB] active:scale-[0.98]"
            >
              <MapPin className="h-3.5 w-3.5 text-[#FF3B30]" />
              See it on the 3D map
            </Link>
          </div>
        </div>

        <ol className="relative lg:col-span-3">
          <span
            aria-hidden="true"
            className="absolute top-3 bottom-3 left-[19px] w-px bg-linear-to-b from-[#007AFF]/40 via-[#FF9500]/40 to-[#FF3B30]/50"
          />

          {road.issues.map((issue, index) => {
            const tone = issueStatusTone(issue.status);
            return (
              <li key={issue.id} className="relative flex gap-4 pb-6">
                <span className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[11.5px] font-semibold text-[#0055CC] shadow-[0_0_0_4px_#fff] ring-1 ring-[#007AFF]/25 tabular-nums">
                  {issue.reportedAt.slice(0, 4)}
                </span>
                <Link
                  href={`/civic-issues/${issue.id}`}
                  className="ct-card-interactive group min-w-0 flex-1 rounded-[16px] border border-black/[0.06] bg-[#F9FAFB] p-4 hover:bg-white"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11.5px] font-semibold tracking-[0.06em] text-[#86868B] uppercase">
                      {index === 0 ? "First complaint" : `Complaint ${index + 1}`} ·{" "}
                      {formatDate(issue.reportedAt)}
                    </p>
                    <Badge tone={tone} dot>
                      {ISSUE_STATUS_LABELS[issue.status]}
                    </Badge>
                  </div>
                  <p className="mt-1.5 text-[15px] leading-snug font-semibold text-[#1D1D1F] group-hover:text-[#007AFF]">
                    {issue.title}
                  </p>
                  <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-[#6E6E73]">
                    {issue.description}
                  </p>
                  <p className="mt-2 text-[12px] text-[#6E6E73] tabular-nums">
                    {issue.reportCount} citizen reports
                    {issue.resolvedAt ? ` · marked fixed ${formatDate(issue.resolvedAt)}` : ""}
                  </p>
                </Link>
              </li>
            );
          })}

          <li className="relative flex gap-4">
            <span className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FF3B30] text-white shadow-[0_0_0_4px_#fff]">
              <Wallet className="h-4 w-4" />
            </span>
            <Link
              href={`/public-projects/${project.id}`}
              className="ct-card-interactive group min-w-0 flex-1 rounded-[16px] border border-[#FF3B30]/20 bg-[#FF3B30]/[0.05] p-4"
            >
              <p className="text-[11.5px] font-semibold tracking-[0.06em] text-[#B3261E] uppercase">
                Meanwhile, on the money ledger
              </p>
              <p className="mt-1.5 text-[15px] leading-snug font-semibold text-[#1D1D1F] group-hover:text-[#007AFF]">
                {formatPercent(spent)} of the budget is reported spent. Only{" "}
                {project.verifiedProgressPercent}% of the work is verified as built.
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-[#6E6E73] tabular-nums">
                {formatBdtCompact(project.reportedExpenditureBdt)} reported of{" "}
                {formatBdtCompact(project.allocatedBudgetBdt)} allocated
                {project.verifiedExpenditureBdt !== undefined
                  ? ` · ${formatBdtCompact(project.verifiedExpenditureBdt)} backed by evidence`
                  : " · no verified spend on file"}
                .
              </p>
            </Link>
          </li>
        </ol>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 4 · How it works                                                    */
/* ------------------------------------------------------------------ */

const STEPS: Array<{
  title: string;
  body: string;
  href: string;
  cta: string;
  icon: ReactNode;
  accent: string;
}> = [
  {
    title: "Citizens report",
    body: "Snap a photo, drop a pin, write in English or বাংলা. Duplicate reports at the same spot are grouped, so every voice counts once and together.",
    href: "/civic-issues/report",
    cta: "Report a problem",
    icon: <Camera className="h-5 w-5" />,
    accent: "bg-[#007AFF]/[0.10] text-[#0055CC]",
  },
  {
    title: "Nothing gets erased",
    body: "Every report, repair and reopening is added to a permanent history. “Resolved” never means “forgotten”, and repeat failures link together.",
    href: "/civic-issues",
    cta: "Browse the register",
    icon: <History className="h-5 w-5" />,
    accent: "bg-[#AF52DE]/[0.10] text-[#7A2FA3]",
  },
  {
    title: "Money meets evidence",
    body: "Allocated, reported and independently verified spending stay in three separate columns. Missing proof is shown as missing, never rounded away.",
    href: "/money-tracker",
    cta: "Follow the money",
    icon: <Scale className="h-5 w-5" />,
    accent: "bg-[#FF9500]/[0.12] text-[#B25000]",
  },
  {
    title: "Rules flag, AI explains",
    body: "Fixed, visible rules raise the red flags. AI only explains them, with every claim linked to a record. Observations, never accusations.",
    href: "/ai-investigation",
    cta: "Open the AI audit",
    icon: <Sparkles className="h-5 w-5" />,
    accent: "bg-[#34C759]/[0.12] text-[#1A7F37]",
  },
];

export function HowItWorks() {
  return (
    <section aria-labelledby="how-it-works-title" className="flex flex-col gap-5">
      <div className="max-w-[640px]">
        <p className="text-[12px] font-semibold tracking-[0.08em] text-[#007AFF] uppercase">
          How CityTrace works
        </p>
        <h2
          id="how-it-works-title"
          className="mt-1.5 text-[26px] leading-[1.12] font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-[32px]"
        >
          Four simple ideas. No jargon.
        </h2>
      </div>

      <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {STEPS.map((step, index) => (
          <li key={step.title}>
            <Link
              href={step.href}
              className="ct-surface ct-card-interactive group flex h-full flex-col gap-3 rounded-[20px] p-5"
            >
              <div className="flex items-center justify-between">
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-[14px] ${step.accent}`}
                >
                  {step.icon}
                </span>
                <span className="text-[12px] font-semibold text-[#AEAEB2] tabular-nums">
                  0{index + 1}
                </span>
              </div>
              <h3 className="text-[16.5px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
                {step.title}
              </h3>
              <p className="flex-1 text-[13.5px] leading-relaxed text-[#6E6E73]">{step.body}</p>
              <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#007AFF]">
                {step.cta}
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
