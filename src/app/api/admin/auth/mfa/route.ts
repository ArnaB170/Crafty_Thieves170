import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { noStoreHeaders } from "@/lib/auth-store";
import { writeAuditLog } from "@/lib/audit-log";
import { assertSameOrigin, checkSharedRateLimit, sanitizeErrorMessage, tooManyRequests } from "@/lib/security";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Where the administrator is in the two-factor flow. */
export async function GET() {
  const guard = await requireAdminApi({ requireMfa: false });
  if (!guard.ok) return guard.response;
  const { aal, mfaEnrolled } = guard.context;
  return NextResponse.json({ aal, mfaEnrolled }, { status: 200, headers: noStoreHeaders() });
}

/**
 * action "enroll": start setting up an authenticator app (returns a QR code).
 * action "verify": check a 6-digit code; on success the session becomes AAL2.
 * Codes are limited to 5 tries per 10 minutes per administrator, counted in
 * the database, so a 6-digit code can't be guessed by brute force.
 */
export async function POST(request: Request) {
  const origin = assertSameOrigin(request);
  if (!origin.ok) return NextResponse.json({ error: origin.reason }, { status: 403, headers: noStoreHeaders() });
  const guard = await requireAdminApi({ requireMfa: false });
  if (!guard.ok) return guard.response;
  const { adminId, mfaEnrolled, totpFactorId } = guard.context;

  let body: { action?: unknown; factorId?: unknown; code?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: noStoreHeaders() });
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Sign-in is not set up on this server yet." }, { status: 503, headers: noStoreHeaders() });

  if (body.action === "enroll") {
    if (mfaEnrolled) {
      // An existing authenticator can only be replaced by another administrator
      // or the operator, never by whoever holds the password.
      return NextResponse.json({ error: "An authenticator app is already set up. Enter its code." }, { status: 409, headers: noStoreHeaders() });
    }
    const enrollLimit = await checkSharedRateLimit(`mfa-enroll:${adminId}`, 10, 60 * 60_000);
    if (!enrollLimit.allowed) {
      const t = tooManyRequests(enrollLimit);
      return NextResponse.json(t.body, t.init);
    }
    const { data: list } = await supabase.auth.mfa.listFactors();
    for (const f of list?.all ?? []) {
      if (f.factor_type === "totp" && f.status !== "verified") {
        await supabase.auth.mfa.unenroll({ factorId: f.id }).catch(() => undefined);
      }
    }
    const { data: enrolled, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `CityTrace admin ${Date.now()}` });
    if (error || !enrolled) {
      return NextResponse.json({ error: sanitizeErrorMessage(error, "Set-up could not start. Try again.") }, { status: 400, headers: noStoreHeaders() });
    }
    return NextResponse.json(
      { factorId: enrolled.id, qrCodeSvg: enrolled.totp.qr_code, secret: enrolled.totp.secret },
      { status: 200, headers: noStoreHeaders() }
    );
  }

  if (body.action === "verify") {
    const code = typeof body.code === "string" ? body.code.replace(/\s+/g, "") : "";
    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json({ error: "Enter the 6-digit code from your authenticator app." }, { status: 422, headers: noStoreHeaders() });
    }
    // Only this administrator's own factors are accepted.
    const { data: list } = await supabase.auth.mfa.listFactors();
    const own = (list?.all ?? []).filter((f) => f.factor_type === "totp").map((f) => f.id);
    const requested = typeof body.factorId === "string" ? body.factorId : null;
    const factorId = requested && own.includes(requested) ? requested : totpFactorId;
    if (!factorId || !own.includes(factorId)) {
      return NextResponse.json({ error: "Set up an authenticator app first." }, { status: 422, headers: noStoreHeaders() });
    }

    const limit = await checkSharedRateLimit(`mfa-verify:${adminId}`, 5, 10 * 60_000);
    if (!limit.allowed) {
      await writeAuditLog({ adminId, action: "admin_mfa_locked", targetType: "session", targetId: adminId, reason: "Too many wrong authenticator codes" });
      const t = tooManyRequests(limit, "Too many wrong codes. Wait 10 minutes and try again.");
      return NextResponse.json(t.body, t.init);
    }

    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    if (error) {
      return NextResponse.json({ error: "That code didn't work. Check the time on your phone and try again." }, { status: 401, headers: noStoreHeaders() });
    }
    await writeAuditLog({
      adminId,
      action: mfaEnrolled ? "admin_mfa_verified" : "admin_mfa_enrolled",
      targetType: "session",
      targetId: adminId,
      newValues: { aal: "aal2" },
      reason: mfaEnrolled ? "Administrator passed the two-factor check" : "Administrator set up an authenticator app",
    });
    return NextResponse.json({ verified: true }, { status: 200, headers: noStoreHeaders() });
  }

  return NextResponse.json({ error: 'Unknown action. Use "enroll" or "verify".' }, { status: 422, headers: noStoreHeaders() });
}
