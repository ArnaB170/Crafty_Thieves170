import { NextResponse } from "next/server";
import { noStoreHeaders } from "@/lib/auth-store";
import { assertSameOrigin, checkSharedRateLimit, sanitizeErrorMessage, tooManyRequests, validatePasswordStrength } from "@/lib/security";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Sets a new password for the signed-in person: either after opening a reset
 * link (which signs them in), or from their profile.
 */
export async function POST(request: Request) {
  const origin = assertSameOrigin(request);
  if (!origin.ok) return NextResponse.json({ error: origin.reason }, { status: 403, headers: noStoreHeaders() });
  let body: { password?: unknown };
  try {
    body = (await request.json()) as { password?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: noStoreHeaders() });
  }
  const password = typeof body.password === "string" ? body.password : "";
  const weak = validatePasswordStrength(password);
  if (weak) return NextResponse.json({ error: weak, fields: { password: weak } }, { status: 422, headers: noStoreHeaders() });

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Sign-in is not set up on this server yet." }, { status: 503, headers: noStoreHeaders() });
  const { data, error: userError } = await supabase.auth.getUser();
  if (userError || !data.user) {
    return NextResponse.json(
      { error: "Your reset link has expired. Ask for a new one." },
      { status: 401, headers: noStoreHeaders() }
    );
  }
  // Accounts protected by an authenticator app (administrators) must pass the
  // code first, so a stolen session or reset link alone can't take them over.
  const [{ data: factors }, { data: aal }] = await Promise.all([
    supabase.auth.mfa.listFactors(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  const hasAuthenticator = (factors?.totp ?? []).some((f) => f.status === "verified");
  if (hasAuthenticator && aal?.currentLevel !== "aal2") {
    return NextResponse.json(
      { error: "This account uses an authenticator app. Enter its code at /admin/login first, then change your password.", code: "MFA_REQUIRED" },
      { status: 403, headers: noStoreHeaders() }
    );
  }

  const limit = await checkSharedRateLimit(`reset:${data.user.id}`, 5, 60 * 60_000);
  if (!limit.allowed) {
    const t = tooManyRequests(limit);
    return NextResponse.json(t.body, t.init);
  }
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return NextResponse.json(
      { error: sanitizeErrorMessage(error, "Your password could not be changed. Ask for a new link.") },
      { status: 422, headers: noStoreHeaders() }
    );
  }
  return NextResponse.json({ ok: true, message: "Your password has been changed." }, { status: 200, headers: noStoreHeaders() });
}
