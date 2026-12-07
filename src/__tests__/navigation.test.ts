import { describe, expect, it } from "vitest";
import { NAV_ITEMS, findNavItem } from "@/lib/navigation";

describe("main menu", () => {
  it("has an Overview (the front door) and a separate Dashboard (the numbers)", () => {
    const labels = NAV_ITEMS.map((item) => item.label);
    expect(labels).toContain("Overview");
    expect(labels).toContain("Dashboard");
    expect(NAV_ITEMS.find((item) => item.label === "Overview")?.href).toBe("/");
    expect(NAV_ITEMS.find((item) => item.label === "Dashboard")?.href).toBe("/dashboard");
  });

  it("gives every menu entry its own address", () => {
    const hrefs = NAV_ITEMS.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("names the right page in the top bar", () => {
    expect(findNavItem("/")?.label).toBe("Overview");
    expect(findNavItem("/dashboard")?.label).toBe("Dashboard");
    expect(findNavItem("/civic-issues/report")?.label).toBe("Civic Issues");
  });
});
