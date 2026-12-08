"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, GitCompareArrows, Loader2, Scale, Sparkles } from "lucide-react";
import { Panel, PanelHeader } from "@/components/ui/Panel";
import { Badge } from "@/components/ui/Badge";
import { ProgressBar, SpendBar } from "@/components/ui/Data";
import { PROJECTS, getSector } from "@/data";
import {
  CATEGORY_LABELS,
  PROJECT_STATUS_LABELS,
  type Issue,
  type Project,
} from "@/types/citytrace";
import { getBudgetFor, getMilestoneTotals, getProjectOverdueDays } from "@/lib/stats";
import {
  formatBdtCompact,
  formatPercent,
  projectStatusTone,
} from "@/utils/formatters";
import type { ComparisonResponse } from "@/lib/comparison";

function ProjectCompareCard({
  project,
  issues,
  sideLabel,
}: {
  project: Project;
  issues: Issue[];
  sideLabel: string;
}) {
  const sector = getSector(project.sectorId);
  const budget = getBudgetFor(project);
  const milestones = getMilestoneTotals(project);
  const overdue = getProjectOverdueDays(project);
  const linkedIssues = issues.filter((issue) => issue.projectId === project.id);
  const openCount = linkedIssues.filter((issue) => issue.status !== "resolved").length;
  const totalReports = linkedIssues.reduce((sum, issue) => sum + issue.reportCount, 0);

  return (
    <div className="flex flex-col gap-3.5 rounded-card border border-black/[0.06] bg-paper p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11.5px] font-semibold text-ink-3">{sideLabel}</span>
        <div className="flex items-center gap-1.5">
          <Badge tone={projectStatusTone(project.status)} dot>
            {PROJECT_STATUS_LABELS[project.status]}
          </Badge>
          {overdue > 0 ? <Badge tone="warn">{overdue}d late</Badge> : null}
        </div>
      </div>

      <div>
        <p className="text-[12px] font-semibold text-ink tabular-nums">
          {project.code} · {CATEGORY_LABELS[project.category]}
        </p>
        <h3 className="mt-0.5 text-[15px] font-semibold leading-snug text-ink">
          {project.name}
        </h3>
        <p className="mt-0.5 text-[12px] text-ink-3">
          {project.authority} · {sector?.code ?? project.sectorId}
        </p>
      </div>

      <div className="space-y-1.5 rounded-card border border-black/[0.05] bg-white p-3">
        <div className="flex items-baseline justify-between gap-2 text-[12px] tabular-nums">
          <span className="text-ink-3">Spend vs. Allocation</span>
          <span className="font-semibold text-ink">
            {formatBdtCompact(budget.reported)} / {formatBdtCompact(budget.allocated)}
          </span>
        </div>
        <SpendBar
          allocated={budget.allocated}
          reported={budget.reported}
          verified={budget.verified}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] tabular-nums">
          <span className="text-ink-3">
            Reported {formatPercent(budget.reportedPercent)}
          </span>
          <span
            className={
              budget.verified === undefined
                ? "font-medium text-st-open"
                : "font-medium text-st-fixed"
            }
          >
            {budget.verified === undefined
              ? "Verified spend missing"
              : `${formatBdtCompact(budget.verified)} verified (${formatPercent(budget.verifiedPercent ?? 0)})`}
          </span>
        </div>
      </div>

      <div className="space-y-1.5 rounded-card border border-black/[0.05] bg-white p-3">
        <div className="flex items-baseline justify-between gap-2 text-[12px] tabular-nums">
          <span className="text-ink-3">Verified physical progress</span>
          <span className="font-semibold text-ink">{project.verifiedProgressPercent}%</span>
        </div>
        <ProgressBar
          value={project.verifiedProgressPercent}
          tone={projectStatusTone(project.status)}
          label={`${project.verifiedProgressPercent} percent physical progress`}
        />
      </div>

      <dl className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-card border border-black/[0.05] bg-white px-2.5 py-2">
          <dt className="text-[11px] text-ink-3">Milestones</dt>
          <dd className="mt-0.5 text-[14px] font-semibold text-ink tabular-nums">
            {milestones.met}/{milestones.total}
          </dd>
        </div>
        <div className="rounded-card border border-black/[0.05] bg-white px-2.5 py-2">
          <dt className="text-[11px] text-ink-3">Open issues</dt>
          <dd className="mt-0.5 text-[14px] font-semibold text-gap tabular-nums">
            {openCount}/{linkedIssues.length}
          </dd>
        </div>
        <div className="rounded-card border border-black/[0.05] bg-white px-2.5 py-2">
          <dt className="text-[11px] text-ink-3">Citizen reports</dt>
          <dd className="mt-0.5 text-[14px] font-semibold text-ink tabular-nums">
            {totalReports}
          </dd>
        </div>
      </dl>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Link
          href={`/public-projects/${project.id}`}
          className="inline-flex items-center gap-1 rounded-full border border-black/[0.08] bg-white px-3 py-1.5 text-[12px] font-medium text-ink hover:bg-paper-2"
        >
          Ledger <ArrowRight className="h-3 w-3" />
        </Link>
        <Link
          href={`/ai-investigation?project=${project.id}`}
          className="inline-flex items-center gap-1 rounded-full bg-ink/[0.1] px-3 py-1.5 text-[12px] font-semibold text-ink hover:bg-ink/[0.16]"
        >
          <Sparkles className="h-3 w-3" /> Audit in workbench
        </Link>
      </div>
    </div>
  );
}

type SynthesisState =
  | { pair: string; status: "loading" }
  | { pair: string; status: "error"; message: string }
  | { pair: string; status: "done"; result: ComparisonResponse };

function ComparativeReasoning({ left, right }: { left: Project; right: Project }) {
  const pair = `${left.id}|${right.id}`;
  const [state, setState] = useState<SynthesisState | null>(null);
  // Results belong to the pair they were asked for; changing a case hides them.
  const current = state?.pair === pair ? state : null;
  const same = left.id === right.id;

  const explain = async () => {
    setState({ pair, status: "loading" });
    try {
      const response = await fetch("/api/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectA: left.id, projectB: right.id }),
      });
      const payload = (await response.json().catch(() => ({}))) as Partial<ComparisonResponse> & {
        error?: string;
      };
      setState((previous: SynthesisState | null) =>
        previous?.pair !== pair
          ? previous
          : response.ok && payload.bullets
            ? { pair, status: "done", result: payload as ComparisonResponse }
            : {
                pair,
                status: "error",
                message: payload.error ?? `The comparison could not be generated (HTTP ${response.status}).`,
              }
      );
    } catch {
      setState((previous: SynthesisState | null) =>
        previous?.pair !== pair
          ? previous
          : { pair, status: "error", message: "Network error — check your connection and try again." }
      );
    }
  };

  const result = current?.status === "done" ? current.result : null;
  const sideName = (side: "A" | "B") =>
    side === "A" ? `Case A (${left.code})` : `Case B (${right.code})`;

  return (
    <section
      aria-label="AI comparative reasoning"
      className="flex flex-col gap-3 rounded-card border border-st-progress/20 bg-st-progress/[0.04] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-[14px] font-semibold text-ink">
            <Sparkles className="h-4 w-4 text-st-progress" /> AI Comparative Reasoning
          </h3>
          <p className="mt-0.5 text-[12px] text-ink-3">
            Why did one case perform better? Three reasons, grounded in both records.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void explain()}
          disabled={same || current?.status === "loading"}
          className="print-hidden inline-flex items-center gap-1.5 rounded-full bg-st-progress px-4 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-st-progress disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
        >
          {current?.status === "loading" ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Analysing…
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" /> {result ? "Explain again" : "Explain the difference"}
            </>
          )}
        </button>
      </div>

      {same ? (
        <p className="text-[12px] text-ink-3">Choose two different cases to compare.</p>
      ) : null}

      {current?.status === "error" ? (
        <p className="text-[12.5px] text-gap">{current.message}</p>
      ) : null}

      {result ? (
        <>
          <p className="flex flex-wrap items-center gap-2 rounded-card border border-black/[0.05] bg-white px-3 py-2 text-[12.5px] text-ink">
            <Scale className="h-3.5 w-3.5 shrink-0 text-st-progress" />
            <span className="font-semibold">
              {result.verdict.stronger === "tie"
                ? "No clear winner"
                : `${sideName(result.verdict.stronger)} performed better`}
            </span>
            <span className="text-ink-3">— decided by fixed rules: {result.verdict.basis}.</span>
          </p>

          <ul className="flex flex-col gap-2">
            {result.bullets.map((bullet, index) => (
              <li key={index} className="flex gap-2.5 text-[13px] leading-relaxed text-ink">
                <span className="mt-[3px] flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-st-progress/[0.12] text-[11px] font-semibold text-st-progress tabular-nums">
                  {index + 1}
                </span>
                <span>
                  {bullet.text}
                  {bullet.recordRefs.length > 0 ? (
                    <span className="ml-1.5 inline-flex flex-wrap gap-1 align-middle">
                      {bullet.recordRefs.map((ref) => (
                        <span
                          key={ref}
                          className="rounded-md bg-black/[0.05] px-1.5 py-px font-mono text-[10.5px] text-ink-2"
                        >
                          {ref}
                        </span>
                      ))}
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center gap-1.5 border-t border-black/[0.06] pt-2.5 text-[11.5px] text-ink-3">
            {result.source === "gemini" ? (
              <Badge tone="info">Written by {result.model}</Badge>
            ) : (
              <Badge tone="neutral">Rules engine</Badge>
            )}
            {result.usedFallback ? <Badge tone="warn">Backup model</Badge> : null}
            {result.citationCheck && result.citationCheck.refsRemoved > 0 ? (
              <Badge tone="warn">
                {result.citationCheck.refsRemoved} invented record id
                {result.citationCheck.refsRemoved === 1 ? "" : "s"} removed
              </Badge>
            ) : null}
            <span>
              {result.notice ??
                "The verdict and every figure come from the rules engine; the AI only explains them. Cited record ids are checked against both records."}
            </span>
          </div>
        </>
      ) : null}
    </section>
  );
}

export default function ProjectComparison({ issues }: { issues: Issue[] }) {
  const [leftId, setLeftId] = useState("P-R01");
  const [rightId, setRightId] = useState("P-L03");

  const left = useMemo(
    () => PROJECTS.find((p) => p.id === leftId) ?? PROJECTS[0],
    [leftId]
  );
  const right = useMemo(
    () => PROJECTS.find((p) => p.id === rightId) ?? PROJECTS[1] ?? PROJECTS[0],
    [rightId]
  );

  return (
    <Panel className="flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PanelHeader
          title="Side-by-Side Cost & Delivery Comparison"
          description="Contrast two sanctioned works across verified spend, overdue schedule, milestone adherence, and citizen issue pressure."
          icon={<GitCompareArrows className="h-4 w-4" />}
        />

        <div className="print-hidden flex flex-wrap items-center gap-2 text-[12px]">
          <label className="flex items-center gap-1.5 text-ink-3">
            Case A:
            <select
              value={left.id}
              onChange={(event) => setLeftId(event.target.value)}
              className="max-w-[200px] truncate rounded-full border border-black/[0.08] bg-paper-2 px-3 py-1.5 text-[12px] font-medium text-ink focus:border-ink focus:bg-white focus:outline-none cursor-pointer"
            >
              {PROJECTS.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.code} · {project.name.slice(0, 32)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-ink-3">
            Case B:
            <select
              value={right.id}
              onChange={(event) => setRightId(event.target.value)}
              className="max-w-[200px] truncate rounded-full border border-black/[0.08] bg-paper-2 px-3 py-1.5 text-[12px] font-medium text-ink focus:border-ink focus:bg-white focus:outline-none cursor-pointer"
            >
              {PROJECTS.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.code} · {project.name.slice(0, 32)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ProjectCompareCard project={left} issues={issues} sideLabel="Case A" />
        <ProjectCompareCard project={right} issues={issues} sideLabel="Case B" />
      </div>

      <ComparativeReasoning left={left} right={right} />
    </Panel>
  );
}
