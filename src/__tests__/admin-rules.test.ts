import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { statusForDbError } from "@/lib/admin-auth";
import { detectDocumentMime, validateRoleApplication } from "@/lib/role-requests";
import { canUserPerform } from "@/lib/permissions";
import { SEEDED_PUBLIC_USERS } from "@/lib/auth-store";
import type { PublicUser } from "@/types/citytrace";

const SRC = path.resolve(__dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), "utf8");

function routeFiles(dir: string): string[] {
  const full = path.join(SRC, dir);
  return fs.readdirSync(full, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return routeFiles(p);
    return e.name === "route.ts" ? [p] : [];
  });
}

describe("every admin API route checks the administrator on the server", () => {
  const files = routeFiles("app/api/admin");
  it("finds the admin routes", () => expect(files.length).toBeGreaterThanOrEqual(10));
  it.each(files)("%s calls requireAdminApi or is the password step", (file) => {
    const src = read(file);
    if (file.includes(path.join("auth", "login"))) {
      // Step 1 checks the profile itself after the password.
      expect(src).toMatch(/profile\.role !== "admin"/);
      return;
    }
    const handlers = src.match(/export async function (GET|POST|PATCH|PUT|DELETE)/g) ?? [];
    const guards = src.match(/await requireAdminApi\(/g) ?? [];
    expect(guards.length).toBe(handlers.length);
  });
  it("only the two-factor route skips the two-factor requirement", () => {
    for (const file of files) {
      const src = read(file);
      if (src.includes("requireMfa: false")) expect(file).toContain(path.join("auth", "mfa"));
    }
  });
});

describe("every route that changes data refuses requests from other websites", () => {
  const files = routeFiles("app/api").filter((f) => {
    const src = read(f);
    return /export async function (POST|PATCH|PUT|DELETE)/.test(src);
  });
  // Public AI endpoints change no account data; they are rate limited instead.
  const exempt = ["ask", "investigate", "compare", "ingest-document", "triage-photo"].map((n) => path.join("app", "api", n, "route.ts"));
  const checked = files.filter((f) => f.startsWith(path.join("app", "api", "admin")) || f.includes(path.join("api", "auth")) || f.includes("role-requests") || f.includes(path.join("api", "profile")));
  it.each(checked)("%s checks the origin", (file) => {
    expect(read(file)).toContain("assertSameOrigin(request)");
  });
  it.each(exempt.filter((f) => fs.existsSync(path.join(SRC, f)) && !f.includes("triage-photo")))("%s is rate limited", (file) => {
    expect(read(file)).toContain("limitAiRequest(request");
  });
});

describe("role rules match the reference implementation", () => {
  it("the console can never make someone an administrator", () => {
    const src = read("app/api/admin/users/[id]/route.ts");
    expect(src).toContain('["citizen", "verifier", "official"].includes(role)');
    expect(src).toContain("id === guard.context.adminId");
  });
  it("role changes go through the logged database functions only", () => {
    const routes = routeFiles("app/api").map(read).join("\n");
    expect(routes).not.toMatch(/from\("profiles"\)\s*\.update\(\{[^}]*role/);
    expect(read("app/api/admin/role-requests/[id]/route.ts")).toContain('rpc("review_role_request"');
    expect(read("app/api/admin/users/[id]/route.ts")).toContain('rpc("admin_update_user_profile"');
  });
  it("people can't change their own protected fields", () => {
    const src = read("app/api/profile/route.ts");
    for (const key of ["role", "department", "accountStatus", "assignedSectorIds", "organization", "email"]) {
      expect(src).toContain(`"${key}"`);
    }
  });
  it("two-factor codes are limited and checked against the admin's own factors", () => {
    const src = read("app/api/admin/auth/mfa/route.ts");
    expect(src).toMatch(/checkSharedRateLimit\(`mfa-verify:\$\{adminId\}`, 5, 10 \* 60_000\)/);
    expect(src).toContain("own.includes(factorId)");
  });
  it("database errors map to sensible statuses", () => {
    expect(statusForDbError("42501")).toBe(403);
    expect(statusForDbError("P0002")).toBe(404);
    expect(statusForDbError("P0001")).toBe(409);
    expect(statusForDbError("22023")).toBe(422);
  });
});

describe("role applications", () => {
  it("needs a department for officials and an organisation for verifiers", () => {
    expect(validateRoleApplication({ requestedRole: "official", justification: "I am an engineer at the roads cell." })).toHaveProperty("requestedDepartment");
    expect(validateRoleApplication({ requestedRole: "verifier", justification: "I check repairs for a civic group." })).toHaveProperty("organization");
    expect(validateRoleApplication({ requestedRole: "admin", justification: "Please make me an administrator now." })).toHaveProperty("requestedRole");
    expect(
      validateRoleApplication({ requestedRole: "official", requestedDepartment: "DEPT-ROADS", justification: "I am an engineer at the roads cell." })
    ).toEqual({});
  });
  it("keeps the justification between 15 and 1,500 characters", () => {
    expect(validateRoleApplication({ requestedRole: "verifier", organization: "Org", justification: "short" })).toHaveProperty("justification");
    expect(validateRoleApplication({ requestedRole: "verifier", organization: "Org", justification: "x".repeat(1501) })).toHaveProperty("justification");
  });
  it("recognises documents by their bytes, not their names", () => {
    expect(detectDocumentMime(new TextEncoder().encode("%PDF-1.7 ..."))).toBe("application/pdf");
    expect(detectDocumentMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(detectDocumentMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(detectDocumentMime(new TextEncoder().encode("RIFF1234WEBPVP8 "))).toBe("image/webp");
    expect(detectDocumentMime(new TextEncoder().encode("<html><script>"))).toBeNull();
    expect(detectDocumentMime(new TextEncoder().encode("MZ\x90\x00"))).toBeNull();
  });
});

describe("moderation", () => {
  const citizen = SEEDED_PUBLIC_USERS.find((u) => u.role === "citizen") as PublicUser;
  it("only administrators can moderate reports", () => {
    expect(canUserPerform(citizen, "moderate_issues").allowed).toBe(false);
    for (const u of SEEDED_PUBLIC_USERS) expect(canUserPerform(u, "moderate_issues").allowed).toBe(false);
    expect(canUserPerform({ ...citizen, isAdmin: true }, "moderate_issues").allowed).toBe(true);
  });
  it("an administrator is not a verifier or an official", () => {
    const admin = { ...citizen, isAdmin: true };
    expect(canUserPerform(admin, "review_issue").allowed).toBe(false);
    expect(canUserPerform(admin, "start_repair").allowed).toBe(false);
    expect(canUserPerform(admin, "verify_evidence").allowed).toBe(false);
  });
});

describe("password changes", () => {
  it("accounts with an authenticator must pass the code before changing the password", () => {
    const src = read("app/api/auth/reset-password/route.ts");
    expect(src).toContain('hasAuthenticator && aal?.currentLevel !== "aal2"');
  });
  it("the reset email answer never reveals whether an account exists", () => {
    const src = read("app/api/auth/forgot-password/route.ts");
    expect(src).not.toMatch(/status: 404/);
    expect(src).toContain("If an account uses that email");
  });
});
