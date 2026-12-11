import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/auth-helpers";
import { assertSameOrigin, isPlausibleEmail, validatePasswordStrength } from "@/lib/security";
import { DEMO_SWITCH_ACCOUNTS, SEEDED_PUBLIC_USERS, profileRowToPublicUser, type ProfileRow } from "@/lib/auth-store";

const SRC = path.resolve(__dirname, "..");

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : walk(full);
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

describe("server-only code stays out of the browser", () => {
  const clientFiles = walk(SRC).filter((file) => /^\s*["']use client["']/m.test(fs.readFileSync(file, "utf8").slice(0, 200)));

  it("finds the client components", () => {
    expect(clientFiles.length).toBeGreaterThan(5);
  });

  it.each([
    "@/lib/supabase/server",
    "@/lib/auth-store",
    "@/lib/supabase-store",
    "@/lib/security",
    "@/lib/admin-auth",
    "@/lib/role-requests",
    "@/lib/audit-log",
    "@/lib/issue-store",
  ])(
    "no client component imports %s",
    (mod) => {
      // `import type` is erased at build time, so only real imports count.
      const realImport = new RegExp(`^import (?!type )[^;]*from "${mod.replace(/[/@-]/g, "\\$&")}"`, "m");
      const offenders = clientFiles.filter((file) => realImport.test(fs.readFileSync(file, "utf8")));
      expect(offenders.map((f) => path.relative(SRC, f))).toEqual([]);
    }
  );

  it("no client component reads the service-role key", () => {
    const offenders = clientFiles.filter((file) => /SERVICE_ROLE|SECRET_KEY/.test(fs.readFileSync(file, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("the old hard-coded demo password is gone", () => {
    const offenders = walk(SRC).filter((file) => fs.readFileSync(file, "utf8").includes("citytrace123"));
    expect(offenders.map((f) => path.relative(SRC, f))).toEqual([]);
  });
});

describe("sign-up never picks a role", () => {
  it("the register route reads no role from the form", () => {
    const route = fs.readFileSync(path.join(SRC, "app/api/auth/register/route.ts"), "utf8");
    expect(route).not.toMatch(/body\.role|\brole\s*:/);
  });

  it("the sign-up form sends no role", () => {
    const form = fs.readFileSync(path.join(SRC, "components/auth/AuthForm.tsx"), "utf8");
    expect(form).toContain("{ name, email, password, sectorId }");
    expect(form).not.toMatch(/departmentId|registrationNo/);
  });
});

describe("safeNextPath", () => {
  it.each([
    ["/my", "/my"],
    ["/civic-issues/ISS-001?tab=history", "/civic-issues/ISS-001?tab=history"],
  ])("keeps same-site path %s", (input, out) => expect(safeNextPath(input)).toBe(out));

  it.each(["https://evil.com", "//evil.com", "/\\evil.com", "/api/auth/logout", "javascript:alert(1)", "/my\nSet-Cookie:x", ""])(
    "refuses %j",
    (input) => expect(safeNextPath(input, "/fallback")).toBe("/fallback")
  );
});

describe("passwords and emails", () => {
  it("requires 8+ characters with a letter and a number", () => {
    expect(validatePasswordStrength("short1")).not.toBeNull();
    expect(validatePasswordStrength("onlyletters")).not.toBeNull();
    expect(validatePasswordStrength("12345678")).not.toBeNull();
    expect(validatePasswordStrength("roads2026")).toBeNull();
  });

  it("checks email shape", () => {
    expect(isPlausibleEmail("a@b.co")).toBe(true);
    expect(isPlausibleEmail("not-an-email")).toBe(false);
  });
});

describe("same-origin check", () => {
  const req = (origin: string | null) =>
    new Request("https://crafty-thieves.vercel.app/api/auth/login", {
      method: "POST",
      headers: { host: "crafty-thieves.vercel.app", ...(origin ? { origin } : {}) },
    });

  it("allows the site itself", () => expect(assertSameOrigin(req("https://crafty-thieves.vercel.app")).ok).toBe(true));
  it("refuses another site", () => expect(assertSameOrigin(req("https://evil.example")).ok).toBe(false));
  it("refuses a look-alike host", () =>
    expect(assertSameOrigin(req("https://crafty-thieves.vercel.app.evil.example")).ok).toBe(false));
});

describe("profiles map to app users", () => {
  const base: ProfileRow = {
    id: "8a0b1c2d-0000-4000-8000-000000000001",
    public_id: "USR-004",
    full_name: "Engr. Mahmudul Hasan",
    email: "mahmudul@citytrace.demo",
    role: "official",
    department: "DEPT-ROADS",
    designation: "Executive Engineer, Roads",
    organization: null,
    registration_no: null,
    assigned_sector_ids: [],
    sector_id: "S07",
    initials: null,
    avatar_color: null,
    account_status: "active",
    created_at: "2026-12-12T00:00:00Z",
    updated_at: "2026-12-12T00:00:00Z",
  } as ProfileRow;

  it("uses the public id, so existing records still match", () => {
    expect(profileRowToPublicUser(base).id).toBe("USR-004");
    expect(profileRowToPublicUser(base).departmentId).toBe("DEPT-ROADS");
  });

  it("an administrator acts as a citizen in the app, flagged as admin", () => {
    const user = profileRowToPublicUser({ ...base, role: "admin", department: null });
    expect(user.role).toBe("citizen");
    expect(user.isAdmin).toBe(true);
  });

  it("demo accounts are one per role and have no passwords in code", () => {
    expect(DEMO_SWITCH_ACCOUNTS.map((u) => u.role).sort()).toEqual(["citizen", "official", "official", "verifier"]);
    for (const user of SEEDED_PUBLIC_USERS) expect(JSON.stringify(user)).not.toMatch(/password/i);
  });
});
