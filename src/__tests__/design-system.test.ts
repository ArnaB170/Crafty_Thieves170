import { describe, expect, it } from "vitest";
import { PROJECTS, SECTORS } from "@/data";
import { byWidestGap, gapOf, projectGap } from "@/lib/gap";
import { placeName, shortPlace } from "@/lib/place";
import { TONE_COLOR, TONE_HEX, issueStatus, overdueStatus, projectStatus } from "@/lib/status";
import type { IssueStatus, ProjectStatus } from "@/types/citytrace";

describe("the gap", () => {
  it("is the link road's 97% spent against 35% built: a 62-point gap", () => {
    const road = PROJECTS.find((project) => project.id === "P-R01")!;
    expect(projectGap(road)).toEqual({ spent: 97, built: 35, points: 62 });
  });

  it("always adds up: points = spent − built, using the rounded numbers people see", () => {
    for (const project of PROJECTS) {
      const gap = projectGap(project);
      expect(gap.points).toBe(Math.max(0, gap.spent - gap.built));
    }
  });

  it("is never negative and stays between 0 and 100", () => {
    expect(gapOf(40, 90)).toEqual({ spent: 40, built: 90, points: 0 });
    expect(gapOf(140, -5)).toEqual({ spent: 100, built: 0, points: 100 });
    expect(gapOf(Number.NaN, 20)).toEqual({ spent: 0, built: 20, points: 0 });
  });

  it("treats a project with no budget as nothing spent", () => {
    expect(projectGap({ allocatedBudgetBdt: 0, reportedExpenditureBdt: 5, verifiedProgressPercent: 10 }).spent).toBe(0);
  });

  it("puts the widest gap first", () => {
    const sorted = byWidestGap(PROJECTS);
    expect(sorted[0].id).toBe("P-R01");
    for (let i = 1; i < sorted.length; i += 1) {
      expect(projectGap(sorted[i - 1]).points).toBeGreaterThanOrEqual(projectGap(sorted[i]).points);
    }
    expect(PROJECTS[0].id).toBe("P-R01"); // the input is not reordered
  });
});

describe("status words", () => {
  const issueStatuses: IssueStatus[] = ["reported", "under_review", "in_progress", "awaiting_verification", "resolved", "reopened"];
  const projectStatuses: ProjectStatus[] = ["planned", "active", "delayed", "stalled", "completed"];

  it("has a plain English and a Bangla word for every status", () => {
    for (const status of issueStatuses) {
      expect(issueStatus(status).label.length).toBeGreaterThan(2);
      expect(issueStatus(status, "bn").label).toMatch(/[ঀ-৿]/);
    }
    for (const status of projectStatuses) {
      expect(projectStatus(status).label.length).toBeGreaterThan(2);
      expect(projectStatus(status, "bn").label).toMatch(/[ঀ-৿]/);
    }
  });

  it("keeps jargon out", () => {
    const words = [...issueStatuses.map((s) => issueStatus(s).label), ...projectStatuses.map((s) => projectStatus(s).label)];
    for (const word of words) expect(word).not.toMatch(/verification|SLA|resolved|under review/i);
  });

  it("uses red only for problems", () => {
    expect(issueStatus("reopened").tone).toBe("problem");
    expect(projectStatus("delayed").tone).toBe("problem");
    expect(projectStatus("stalled").tone).toBe("problem");
    expect(overdueStatus().tone).toBe("problem");
    expect(issueStatus("resolved").tone).toBe("fixed");
    expect(issueStatus("in_progress").tone).toBe("progress");
    expect(TONE_COLOR.problem).toBe("var(--ct-gap)");
    expect(TONE_HEX.problem).toBe("#A3141C");
  });
});

describe("place names", () => {
  const centralWest = SECTORS.find((sector) => sector.id === "S04")!;

  it("says the ward once, not twice", () => {
    const text = placeName("Begum Rokeya Sarani Link Road, Ward 14", centralWest);
    expect(text).toBe("Begum Rokeya Sarani Link Road, Central-West");
    expect(text).not.toMatch(/Ward 14.*Ward 14/);
  });

  it("does not repeat a neighbourhood the location already names", () => {
    expect(placeName("Market Lane Depot, North Gate", { name: "North Gate" })).toBe("Market Lane Depot, North Gate");
  });

  it("works without a neighbourhood and gives a short heading", () => {
    expect(placeName("Civic Core Main Intersection")).toBe("Civic Core Main Intersection");
    expect(shortPlace("Begum Rokeya Sarani Link Road, Ward 14")).toBe("Begum Rokeya Sarani Link Road");
  });
});
