import type { Metadata } from "next";
import { AlertTriangle, FolderKanban, RefreshCw, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Reveal } from "@/components/ds/Reveal";
import { StatCard } from "@/components/ui/Data";
import InvestigationWorkbench from "@/components/ai/InvestigationWorkbench";
import ProjectComparison from "@/components/ai/ProjectComparison";
import CivicAsk from "@/components/ai/CivicAsk";
import FindingsFeed from "@/components/ai/FindingsFeed";
import { projectsById } from "@/data";
import { analyzeProject } from "@/lib/analysis";
import { findAnomalies, summariseAnomalies } from "@/lib/anomalies";
import { listAllEvidence, listIssues } from "@/lib/issue-store";

export const metadata: Metadata = {
  title: "AI Investigation · CityTrace",
};

export const dynamic = "force-dynamic";

export default async function AiInvestigationPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const requested =
    typeof params.project === "string" && params.project.length > 0 ? params.project : null;
  const initialProjectId = requested && projectsById.has(requested) ? requested : null;
  // A question typed in the home page's Ask box arrives as ?q=.
  const initialQuestion =
    typeof params.q === "string" && params.q.trim().length >= 3 ? params.q.trim().slice(0, 500) : undefined;

  const issues = await listIssues();
  const allEvidence = await listAllEvidence();
  const findings = findAnomalies(issues, allEvidence);
  const summary = summariseAnomalies(findings);
  const initialReport = initialProjectId
    ? analyzeProject(initialProjectId, issues, allEvidence)
    : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="What CityTrace noticed"
        description="CityTrace compares spending, deadlines and citizen reports, and points out where they don’t add up. Each finding links to its records. It is something to check, not an accusation."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Things noticed"
          value={String(summary.total)}
          hint="In spending, deadlines and repeat problems"
          tone="info"
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <StatCard
          label="Serious"
          value={String(summary.critical + summary.high)}
          hint={`${summary.critical} critical · ${summary.high} high severity`}
          tone="danger"
          icon={<ShieldAlert className="h-4 w-4" />}
        />
        <StatCard
          label="Projects involved"
          value={String(summary.projects)}
          hint="With at least one finding"
          tone="warn"
          icon={<FolderKanban className="h-4 w-4" />}
        />
        <StatCard
          label="Problems that keep coming back"
          value={String(
            findings.filter((finding) => finding.kind === "recurrence").length
          )}
          hint="Places reported again and again"
          tone="warn"
          icon={<RefreshCw className="h-4 w-4" />}
        />
      </div>

      <CivicAsk initialQuestion={initialQuestion} />

      <Reveal id="all-findings" label={`Show all ${findings.length} findings`}>
        <FindingsFeed findings={findings} limit={findings.length} />
      </Reveal>

      {/* Opens by itself when someone arrives from a project's "Investigate" link. */}
      <Reveal
        id="investigation-tools"
        label="Open the investigation tools"
        openLabel="Hide the investigation tools"
        defaultOpen={Boolean(initialProjectId)}
      >
        <div>
          <h2 className="text-[1.75rem] leading-tight text-ink">Look into one project</h2>
          <p className="mt-1 max-w-[60ch] text-[15px] text-ink-2">
            Pick a project to see its full trail of records and what an inspector should check.
          </p>
        </div>
        <InvestigationWorkbench
          initialProjectId={initialProjectId}
          initialReport={initialReport}
          findings={findings}
        />
        <ProjectComparison issues={issues} />
      </Reveal>
    </div>
  );
}
