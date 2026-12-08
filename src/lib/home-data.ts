import type { HomeData } from "@/components/home/HomePage";
import { EVIDENCE, PROJECTS, SECTORS } from "@/data";
import { byWidestGap } from "@/lib/gap";
import { deriveIssueSla } from "@/lib/sla";
import { issueStatus, type StatusTone } from "@/lib/status";
import type { Issue } from "@/types/citytrace";

/**
 * The three photographs that tell the link road's story, in time order. The
 * dates and files come from the evidence records; the captions are written for
 * the home page.
 */
const ROAD_PHOTOS: Array<{ evidenceId: string; tone: StatusTone; label: string; caption: string; alt: string }> = [
  {
    evidenceId: "EV-ISS-BRS-01",
    tone: "problem",
    label: "Potholes reported",
    caption: "A cluster of potholes across the junction, photographed by a resident.",
    alt: "A wide cluster of broken asphalt and potholes across a busy junction, with rickshaws behind.",
  },
  {
    evidenceId: "EV-PR01-01",
    tone: "fixed",
    label: "Third repair paid for",
    caption: "Full-width resurfacing, photographed the day the third work order closed.",
    alt: "The same road freshly resurfaced in smooth black asphalt with new white markings.",
  },
  {
    evidenceId: "EV-ISS-BRS-03",
    tone: "problem",
    label: "Under water again",
    caption: "Knee-deep water at the same junction, four months later.",
    alt: "The junction flooded with brown water from kerb to kerb, rickshaws wading through.",
  },
];

/** Worst first: broke again or late, then waiting, then being fixed. */
const TONE_ORDER: Record<StatusTone, number> = { problem: 0, open: 1, progress: 2, neutral: 3, fixed: 4 };

/** Everything the Home page shows, worked out from the issue records and the projects. */
export function buildHomeData(issues: Issue[], roadProjectId = "P-R01"): HomeData {
  const sectorById = new Map(SECTORS.map((sector) => [sector.id, sector]));

  const project = PROJECTS.find((p) => p.id === roadProjectId);
  const roadIssues = project
    ? issues
        .filter((issue) => issue.locationKey === project.locationKey)
        .sort((a, b) => a.reportedAt.localeCompare(b.reportedAt))
    : [];
  const photos = ROAD_PHOTOS.flatMap((photo) => {
    const record = EVIDENCE.find((item) => item.id === photo.evidenceId);
    return record?.imageUrl
      ? [{ src: record.imageUrl, date: record.capturedAt, tone: photo.tone, label: photo.label, caption: photo.caption, alt: photo.alt }]
      : [];
  });
  const road =
    project && roadIssues.length > 0
      ? { project, sector: sectorById.get(project.sectorId), issues: roadIssues, photos }
      : null;

  const worst = byWidestGap(PROJECTS)
    .slice(0, 3)
    .map((p) => ({ project: p, sector: sectorById.get(p.sectorId) }));

  const areas = SECTORS.flatMap((sector) => {
    const here = issues.filter((issue) => issue.sectorId === sector.id);
    if (here.length === 0) return [];
    const open = here.filter((issue) => issue.status !== "resolved");
    const marks = open
      .map((issue): StatusTone => (deriveIssueSla(issue).state === "overdue" ? "problem" : issueStatus(issue.status).tone))
      .sort((a, b) => TONE_ORDER[a] - TONE_ORDER[b]);
    return [{ sector, open: open.length, fixed: here.length - open.length, marks }];
  });

  return { road, worst, areas };
}
