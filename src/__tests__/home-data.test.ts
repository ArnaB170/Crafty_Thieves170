import { describe, expect, it } from "vitest";
import { ISSUES, SECTORS } from "@/data";
import { buildHomeData } from "@/lib/home-data";

describe("home page data", () => {
  const data = buildHomeData(ISSUES);

  it("tells the link road's story from its own records", () => {
    expect(data.road?.project.id).toBe("P-R01");
    const dates = data.road!.issues.map((issue) => issue.reportedAt);
    expect([...dates].sort()).toEqual(dates); // oldest first
    const repairs = data.road!.issues.filter((i) => i.status === "resolved" || i.status === "reopened").length;
    expect(repairs).toBe(3); // "This road was fixed three times."
    expect(data.road!.issues.at(-1)?.status).not.toBe("resolved"); // "It's still broken."
  });

  it("shows three photographs of the junction, in time order, each with alt text", () => {
    const photos = data.road!.photos;
    expect(photos.map((p) => p.label)).toEqual(["Potholes reported", "Third repair paid for", "Under water again"]);
    expect(photos.map((p) => p.date)).toEqual([...photos.map((p) => p.date)].sort());
    for (const photo of photos) {
      expect(photo.src).toMatch(/^\/evidence\/.+\.jpg$/);
      expect(photo.alt.length).toBeGreaterThan(20);
    }
  });

  it("ranks the three widest gaps, the link road first", () => {
    expect(data.worst).toHaveLength(3);
    expect(data.worst[0].project.id).toBe("P-R01");
  });

  it("gives every area with reports one mark per unfixed problem, worst first", () => {
    expect(data.areas.length).toBeGreaterThan(0);
    for (const area of data.areas) {
      expect(SECTORS.some((sector) => sector.id === area.sector.id)).toBe(true);
      expect(area.marks).toHaveLength(area.open);
      const problemsFirst = area.marks.findIndex((tone) => tone !== "problem");
      if (problemsFirst >= 0) expect(area.marks.slice(problemsFirst).includes("problem")).toBe(false);
    }
  });

  it("copes with no reports at all", () => {
    const empty = buildHomeData([]);
    expect(empty.road).toBeNull();
    expect(empty.areas).toEqual([]);
    expect(empty.worst).toHaveLength(3);
  });
});
