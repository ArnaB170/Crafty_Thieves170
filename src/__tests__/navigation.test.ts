import { describe, expect, it } from "vitest";
import { NAV_ITEMS, findNavItem } from "@/lib/navigation";

describe("main menu", () => {
  it("has a Home (the public front page) and a separate Dashboard (the numbers)", () => {
    const labels = NAV_ITEMS.map((item) => item.label);
    expect(labels).toContain("Home");
    expect(labels).toContain("Dashboard");
    expect(NAV_ITEMS.find((item) => item.label === "Home")?.href).toBe("/");
    expect(NAV_ITEMS.find((item) => item.label === "Dashboard")?.href).toBe("/dashboard");
  });

  it("gives every menu entry its own address", () => {
    const hrefs = NAV_ITEMS.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("names the right page in the top bar", () => {
    expect(findNavItem("/")?.label).toBe("Home");
    expect(findNavItem("/dashboard")?.label).toBe("Dashboard");
    expect(findNavItem("/civic-issues/report")?.label).toBe("Civic Issues");
  });
});
