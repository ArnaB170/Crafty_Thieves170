import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, ArrowUpRight, CheckCircle2, Eye, Info, ShieldAlert } from "lucide-react";
import { EvidenceGallery } from "@/components/evidence/EvidenceTile";
import { Badge } from "@/components/ui/Badge";
import { Panel, PanelHeader } from "@/components/ui/Panel";
import InspectionHelper from "@/components/verify/InspectionHelper";
import { getCurrentUser } from "@/lib/auth-store";
import { listAllEvidence, listIssues } from "@/lib/issue-store";
import { rulesSiteBrief } from "@/lib/verify-drafts";
import { buildProofPack, listInWords, type ProofTone } from "@/lib/verify-queue";
import { ISSUE_STATUS_LABELS } from "@/types/citytrace";
import { formatDate, issueStatusTone, type Tone } from "@/utils/formatters";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Proof pack · Inspections · CityTrace",
};

const CHECK_STYLE: Record<ProofTone, { icon: typeof Info; well: string; tone: Tone; label: string }> = {
  ok: { icon: CheckCircle2, well: "bg-st-fixed/[0.10] text-st-fixed", tone: "ok", label: "Fine" },
  look: { icon: Info, well: "bg-ink/[0.09] text-ink", tone: "info", label: "Note it" },
  warn: { icon: AlertTriangle, well: "bg-st-open/[0.12] text-st-open", tone: "warn", label: "Look closely" },
};

export default async function ProofPackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user || user.role !== "verifier") return null;

  const [issues, evidence] = await Promise.all([listIssues(), listAllEvidence()]);
  const issue = issues.find((item) => item.id === id);
  if (!issue) notFound();

  const pack = buildProofPack(issue, issues, evidence, user);
  const waiting = issue.status === "awaiting_verification";

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/verify"
        className="inline-flex min-h-[40px] w-fit items-center gap-1.5 text-[14px] font-semibold text-st-progress hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Inspections
      </Link>

      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={issueStatusTone(issue.status)} dot>
            {ISSUE_STATUS_LABELS[issue.status]}
          </Badge>
          {pack.highRisk ? (
            <Badge tone="warn">
              <ShieldAlert className="h-3 w-3" aria-hidden="true" />
              Check carefully
            </Badge>
          ) : null}
          <span className="text-[12px] tabular-nums text-ink-3">{issue.code}</span>
        </div>
        <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[30px]">
          {issue.title}
        </h1>
        <p className="text-[14.5px] text-ink-3">{issue.location}</p>
        {pack.riskReasons.length > 0 ? (
          <p className="text-[14px] leading-relaxed text-st-open">
            <strong className="font-semibold">Why look carefully:</strong> {listInWords(pack.riskReasons)}.
          </p>
        ) : null}
        <Link
          href={`/civic-issues/${issue.id}`}
          className="inline-flex min-h-[40px] w-fit items-center gap-1 text-[14px] font-semibold text-st-progress hover:underline"
        >
          See the full case page
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </header>

      {!waiting ? (
        <Panel className="p-5">
          <p className="text-[15px] font-semibold text-ink">
            This repair is not waiting for a check.
          </p>
          <p className="mt-1 text-[14px] leading-relaxed text-ink-2">
            Its status is “{ISSUE_STATUS_LABELS[issue.status]}”. You can still read the whole case.
          </p>
          <Link
            href={`/civic-issues/${issue.id}`}
            className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-st-progress px-5 text-[14px] font-semibold text-white hover:bg-st-progress"
          >
            Open the case
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Panel>
      ) : null}

      {pack.conflict ? (
        <Panel className="border border-st-open/30 bg-st-open/[0.07] p-5">
          <p className="text-[15px] font-semibold text-st-open">{pack.conflict}</p>
        </Panel>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel className="p-5">
          <PanelHeader title="What the city promised" description="From the city’s own reply on the case." />
          <dl className="mt-3 flex flex-col gap-2 text-[14px]">
            <div>
              <dt className="text-[12.5px] text-ink-3">Promised date</dt>
              <dd className="font-medium text-ink">
                {issue.estimatedRepairDate ? formatDate(issue.estimatedRepairDate) : "No date was given"}
              </dd>
            </div>
            {issue.assignedTeam ? (
              <div>
                <dt className="text-[12.5px] text-ink-3">Team</dt>
                <dd className="font-medium text-ink">{issue.assignedTeam}</dd>
              </div>
            ) : null}
            {issue.workOrderRef ? (
              <div>
                <dt className="text-[12.5px] text-ink-3">Work order</dt>
                <dd className="font-medium tabular-nums text-ink">{issue.workOrderRef}</dd>
              </div>
            ) : null}
            {issue.officialResponse ? (
              <div>
                <dt className="text-[12.5px] text-ink-3">What they said</dt>
                <dd className="leading-relaxed text-ink-2">“{issue.officialResponse.message}”</dd>
              </div>
            ) : null}
          </dl>
        </Panel>

        <Panel className="p-5">
          <PanelHeader
            title="What the city says it did"
            description={pack.attempt ? `Repair attempt ${pack.attempt.attemptNumber}` : "Nothing has been submitted yet."}
          />
          {pack.attempt ? (
            <dl className="mt-3 flex flex-col gap-2 text-[14px]">
              <div>
                <dt className="text-[12.5px] text-ink-3">Finished on</dt>
                <dd className="font-medium text-ink">{formatDate(pack.attempt.completionDate)}</dd>
              </div>
              <div>
                <dt className="text-[12.5px] text-ink-3">Their note</dt>
                <dd className="leading-relaxed text-ink-2">“{pack.attempt.resolutionNotes}”</dd>
              </div>
            </dl>
          ) : null}
        </Panel>
      </div>

      <Panel className="p-5">
        <PanelHeader
          title="Photos and papers the city sent"
          description="They show only what the city chose to send. Compare them with what you see."
        />
        <div className="mt-3">
          <EvidenceGallery items={pack.attemptEvidence} />
        </div>
      </Panel>

      <Panel className="p-5">
        <PanelHeader
          title="What the records show"
          description="Fixed rules over the records. They help you know where to look. They are not accusations."
          icon={<Eye className="h-4 w-4" />}
        />
        <ul className="mt-3 flex flex-col gap-2.5">
          {pack.checks.map((check) => {
            const style = CHECK_STYLE[check.tone];
            const Icon = style.icon;
            return (
              <li key={check.id} className="flex items-start gap-3 rounded-card bg-paper-2 p-3.5">
                <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${style.well}`}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <Badge tone={style.tone} className="mb-1">
                    {style.label}
                  </Badge>
                  <p className="text-[14.5px] font-semibold leading-snug text-ink">{check.title}</p>
                  <p className="mt-0.5 text-[13.5px] leading-relaxed text-ink-2">{check.detail}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </Panel>

      {waiting && !pack.conflict ? (
        <Panel glow className="p-5 sm:p-6">
          <InspectionHelper issueId={issue.id} lookFor={pack.lookFor} rulesBrief={rulesSiteBrief(pack)} />
        </Panel>
      ) : null}
    </div>
  );
}
