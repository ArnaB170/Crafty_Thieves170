import { NextResponse } from "next/server";
import { getCurrentSession, noStoreHeaders, type VerifiedSession } from "./auth-store";
import { createSupabaseServerClient } from "./supabase/server";

/**
 * Who may use the admin console, checked on the server for every request.
 *
 *   1. A real Supabase session (getUser, never the cookie alone).
 *   2. An active account (suspended admins are refused).
 *   3. The admin role in the profiles table (set only by the operator script;
 *      nobody can promote anyone to admin from the app).
 *   4. A session verified with an authenticator code (AAL2), except on the
 *      two-factor set-up and check steps themselves.
 */

export interface AdminContext {
  session: VerifiedSession;
  /** The admin's Supabase Auth id: what the logged database functions take. */
  adminId: string;
  aal: "aal1" | "aal2";
  mfaEnrolled: boolean;
  totpFactorId: string | null;
}

export type AdminCheck =
  | { ok: true; context: AdminContext }
  | { ok: false; status: 401 | 403 | 503; code: AdminFailureCode; error: string };

export type AdminFailureCode =
  | "AUTH_REQUIRED"
  | "ACCOUNT_SUSPENDED"
  | "FORBIDDEN"
  | "MFA_ENROLL_REQUIRED"
  | "MFA_REQUIRED"
  | "UNAVAILABLE";

export async function checkAdmin(options?: { requireMfa?: boolean }): Promise<AdminCheck> {
  const requireMfa = options?.requireMfa ?? true;
  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, status: 401, code: "AUTH_REQUIRED", error: "Sign in as an administrator." };
  }
  if (session.suspended) {
    return { ok: false, status: 403, code: "ACCOUNT_SUSPENDED", error: "This account is suspended." };
  }
  if (!session.user.isAdmin) {
    return { ok: false, status: 403, code: "FORBIDDEN", error: "This needs an administrator account." };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { ok: false, status: 503, code: "UNAVAILABLE", error: "Sign-in is not set up on this server." };
  }
  const [{ data: aalData }, { data: factors }] = await Promise.all([
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase.auth.mfa.listFactors(),
  ]);
  const verified = (factors?.totp ?? []).find((f) => f.status === "verified") ?? null;
  const aal = aalData?.currentLevel === "aal2" ? "aal2" : "aal1";

  if (requireMfa && aal !== "aal2") {
    return verified
      ? { ok: false, status: 403, code: "MFA_REQUIRED", error: "Enter the code from your authenticator app." }
      : { ok: false, status: 403, code: "MFA_ENROLL_REQUIRED", error: "Set up an authenticator app before using the admin console." };
  }

  return {
    ok: true,
    context: {
      session,
      adminId: session.authUserId,
      aal,
      mfaEnrolled: Boolean(verified),
      totpFactorId: verified?.id ?? null,
    },
  };
}

/** For API routes: the context, or the JSON error response to return. */
export async function requireAdminApi(
  options?: { requireMfa?: boolean }
): Promise<{ ok: true; context: AdminContext } | { ok: false; response: NextResponse }> {
  const check = await checkAdmin(options);
  if (check.ok) return check;
  return {
    ok: false,
    response: NextResponse.json({ error: check.error, code: check.code }, { status: check.status, headers: noStoreHeaders() }),
  };
}

/** Maps a logged database function's error to an HTTP status. */
export function statusForDbError(code: string | undefined): number {
  switch (code) {
    case "42501":
      return 403; // not allowed
    case "P0002":
      return 404; // not found
    case "P0001":
      return 409; // already decided / conflicting state
    case "23505":
      return 409;
    default:
      return 422;
  }
}
