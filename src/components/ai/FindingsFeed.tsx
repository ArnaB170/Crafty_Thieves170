import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  Coins,
  FileWarning,
  Flag,
  FolderKanban,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Panel, PanelHeader } from "@/components/ui/Panel";
import { anomalyKindLabel, type AnomalyFinding, type AnomalyKind, type AnomalySeverity } from "@/lib/anomalies";
import { recordHref } from "@/lib/links";
import { formatDate } from "@/utils/formatters";

const KIND_ICON: Record<AnomalyKind, LucideIcon> = {
  spend: Coins,
  progress: TrendingUp,
  schedule: CalendarClock,
  milestone: AlertTriangle,
  evidence: FileWarning,
  recurrence: RefreshCw,
  overdue_repair: CalendarClock,
  missing_response: AlertTriangle,
  failed_verification: ShieldAlert,
  repeated_reopen: RefreshCw,
  insufficient_evidence: FileWarning,
  frequent_extensions: CalendarClock,
  delayed_verification: CalendarClock,
  flagged_evidence: Flag,
  project_issue_cluster: FolderKanban,
};

const SEVERITY_TONE: Record<AnomalySeverity, "danger" | "warn" | "info" | "neutral"> = {
  critical: "danger",
  high: "danger",
  medium: "warn",
  low: "info",
  informational: "neutral",
};

const SEVERITY_LABEL: Record<AnomalySeverity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
  informational: "Info",
};

export default function FindingsFeed({
  findings,
  limit = 10,
}: {
  findings: AnomalyFinding[];
  limit?: number;
}) {
  const visible = findings.slice(0, limit);

  return (
    <Panel className="flex flex-col gap-4 p-5">
      <PanelHeader
        title="Everything CityTrace noticed"
        description="Each finding comes from the records by a fixed rule. It is something to check, not an accusation."
        icon={<AlertTriangle className="h-4 w-4" />}
        actions={
          <span className="text-[12px] font-medium text-ink-3 tabular-nums">
            {visible.length} of {findings.length}
          </span>
        }
      />

      {findings.length === 0 ? (
        <p className="rounded-card bg-paper-2 px-4 py-8 text-center text-[13px] text-ink-3">
          No inconsistencies detected in the current record.
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {visible.map((finding) => {
            const Icon = KIND_ICON[finding.kind];
            const tone = SEVERITY_TONE[finding.severity];
            const projectHref = finding.projectId ? recordHref(finding.projectId) : null;

            return (
              <li
                key={finding.id}
                className="flex flex-col gap-2 rounded-card border border-black/[0.06] bg-paper p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[12px] font-medium text-ink-3">
                    <Icon className="h-3.5 w-3.5 text-ink" />
                    {anomalyKindLabel(finding.kind)}
                  </span>
                  <span className="flex items-center gap-2">
                    <Badge tone={tone} dot>
                      {SEVERITY_LABEL[finding.severity]}
                    </Badge>
                    <span className="text-[11.5px] text-ink-3 tabular-nums">
                      {finding.confidence}% conf.
                    </span>
                  </span>
                </div>

                <p className="text-[14px] font-semibold leading-snug text-ink">
                  {finding.title}
                </p>
                <p className="text-[12.5px] leading-relaxed text-ink-2">{finding.detail}</p>

                <div className="rounded-card bg-white px-2.5 py-1.5 text-[11px] text-ink-3">
                  <p className="font-medium text-ink-2">{finding.triggerRule}</p>
                  <p className="mt-0.5">Next: {finding.suggestedAction}</p>
                </div>

                <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-black/[0.05] pt-2.5 text-[12px]">
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {projectHref && finding.projectId ? (
                      <Link
                        href={projectHref}
                        className="inline-flex items-center gap-1 font-semibold text-ink hover:underline tabular-nums"
                      >
                        {finding.projectId}
                        <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    ) : null}
                    {finding.issueIds.slice(0, 3).map((issueId) => {
                      const href = recordHref(issueId);
                      if (!href) return null;
                      return (
                        <Link
                          key={issueId}
                          href={href}
                          className="font-medium text-ink-3 hover:text-ink tabular-nums"
                        >
                          {issueId}
                        </Link>
                      );
                    })}
                    {finding.issueIds.length > 3 ? (
                      <span className="text-[11.5px] text-ink-3 tabular-nums">
                        +{finding.issueIds.length - 3} more
                      </span>
                    ) : null}
                  </span>
                  <span className="text-[11px] text-ink-3 tabular-nums">
                    {formatDate(finding.detectedAt)}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
