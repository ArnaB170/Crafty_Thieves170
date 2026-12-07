import { describe, expect, it } from "vitest";
import { cleanStores } from "../../scripts/clean-demo-junk-core.mjs";

const realReport = {
  id: "ISS-024",
  title: "Garbage on the side of the road",
  status: "reported",
  description: "Smells horrible.",
  statusHistory: [{ note: "Filed by Rudra Dey" }],
};

const seedOverride = {
  id: "ISS-012",
  title: "Service trench left unsurfaced on Canal Road",
  status: "in_progress",
  location: "Canal Road Â· West",
  relatedIssueIds: ["ISS-023", "ISS-002"],
  accountabilityTimeline: [
    { id: "E1", description: "Moved to In Progress." },
    { id: "E2", description: "great job guys I think this is going to work and we can earn some money he he he" },
  ],
};

function store() {
  return {
    issues: {
      created: [
        { id: "ISS-023", title: "not enough space in the road", status: "in_progress", description: "nothing much" },
        realReport,
        { id: "ISS-025", title: "Very deep issue", status: "under_review", description: "People are lacking civic sense." },
      ],
      overrides: { "ISS-012": seedOverride },
      evidence: [
        { id: "EV-1", issueId: "ISS-023", title: "photo" },
        { id: "EV-2", issueId: "ISS-024", title: "photo" },
      ],
      evidenceOverrides: {},
    },
    governance: {
      watchlists: { "USR-001": { issues: ["ISS-025", "ISS-024"], sectors: ["S04"] } },
      notifications: [
        { id: "N1", href: "/civic-issues/ISS-023", title: "Status changed" },
        { id: "N2", href: "/civic-issues/ISS-024", title: "Status changed" },
      ],
    },
  };
}

describe("clean-demo-junk", () => {
  it("removes the two test reports and everything that points at them", () => {
    const result = cleanStores(store());
    expect(result.removedIssueIds).toEqual(["ISS-023", "ISS-025"]);
    expect(result.issues.created.map((issue: { id: string }) => issue.id)).toEqual(["ISS-024"]);
    expect(result.issues.evidence.map((item: { id: string }) => item.id)).toEqual(["EV-2"]);
    expect(result.issues.overrides["ISS-012"].relatedIssueIds).toEqual(["ISS-002"]);
    expect(result.governance.watchlists["USR-001"].issues).toEqual(["ISS-024"]);
    expect(result.governance.notifications.map((n: { id: string }) => n.id)).toEqual(["N2"]);
  });

  it("removes the joke timeline note but keeps the report and its real history", () => {
    const result = cleanStores(store());
    const timeline = result.issues.overrides["ISS-012"].accountabilityTimeline;
    expect(timeline.map((event: { id: string }) => event.id)).toEqual(["E1"]);
    expect(result.issues.overrides["ISS-012"].title).toBe(seedOverride.title);
  });

  it("repairs the encoding glitch", () => {
    const result = cleanStores(store());
    expect(result.issues.overrides["ISS-012"].location).toBe("Canal Road · West");
    expect(result.log.some((entry: { action: string }) => entry.action === "fixed encoding")).toBe(true);
  });

  it("leaves real reports exactly as they were", () => {
    const result = cleanStores(store());
    expect(result.issues.created[0]).toEqual(realReport);
  });

  it("never removes a report whose id now belongs to a different report", () => {
    const input = store();
    input.issues.created[0] = { id: "ISS-023", title: "Broken streetlight by the mosque", status: "reported", description: "Dark at night." };
    const result = cleanStores(input);
    expect(result.removedIssueIds).toEqual(["ISS-025"]);
    expect(result.issues.created.some((issue: { id: string }) => issue.id === "ISS-023")).toBe(true);
    expect(result.log.some((entry: { action: string }) => entry.action === "kept (title changed)")).toBe(true);
  });

  it("does not change its input, and finds nothing on clean data", () => {
    const input = store();
    const before = JSON.stringify(input);
    cleanStores(input);
    expect(JSON.stringify(input)).toBe(before);
    const again = cleanStores(cleanStores(input));
    expect(again.log).toEqual([]);
  });
});
