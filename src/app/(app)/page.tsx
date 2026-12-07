import type { Metadata } from "next";
import { OverviewHero, type RoadCase } from "@/components/overview/OverviewStory";
import { PROJECTS } from "@/data";
import { listIssues } from "@/lib/issue-store";

export const metadata: Metadata = {
  title: "Overview · CityTrace",
};

export const dynamic = "force-dynamic";

/**
 * The front door: the problem, one picture of it, one action. The numbers,
 * charts and filters are on the Dashboard page, not here, on purpose.
 */
export default async function OverviewPage() {
  const issues = await listIssues();

  // The road that tells the story. Built from the same records as everything else.
  const roadProject = PROJECTS.find((project) => project.id === "P-R01");
  const roadIssues = roadProject
    ? issues
        .filter((issue) => issue.locationKey === roadProject.locationKey)
        .sort((a, b) => a.reportedAt.localeCompare(b.reportedAt))
    : [];
  const road: RoadCase | null =
    roadProject && roadIssues.length > 0 ? { project: roadProject, issues: roadIssues } : null;

  return <OverviewHero road={road} />;
}
