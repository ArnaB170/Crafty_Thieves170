import { NextResponse } from "next/server";
import { noStoreHeaders } from "@/lib/auth-store";
import { writeAuditLog } from "@/lib/audit-log";
import { assertSameOrigin, checkSharedRateLimit, getClientIp, tooManyRequests } from "@/lib/security";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Administrator sign-in, step 1 of 2: email and password. Refuses (and signs
 * out) anyone whose profile is not an active administrator. Step 2 is the
 * authenticator code at /api/admin/auth/mfa.
 */
export async function POST(request: Request) {
  const origin = assertSameOrigin(request);
  if (!origin.ok) return NextResponse.json({ error: origin.reason }, { status: 403, headers: noStoreHeaders() });

  let body: { email?: unknown; password?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: noStoreHeaders() });
  }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) {
    return NextResponse.json({ error: "Enter your email and password." }, { status: 422, headers: noStoreHeaders() });
  }

  const perIp = await checkSharedRateLimit(`admin-login:${getClientIp(request)}`, 10, 15 * 60_000);
  const perEmail = perIp.allowed ? await checkSharedRateLimit(`admin-login-email:${email}`, 6, 15 * 60_000) : perIp;
  const limit = perIp.allowed ? perEmail : perIp;
  if (!limit.allowed) {
    const t = tooManyRequests(limit, "Too many sign-in attempts. Wait 15 minutes and try again.");
    return NextResponse.json(t.body, t.init);
  }

  const supabase = await createSupabaseServerClient();
  const db = createSupabaseAdminClient();
  if (!supabase || !db) return NextResponse.json({ error: "Sign-in is not set up on this server yet." }, { status: 503, headers: noStoreHeaders() });

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    return NextResponse.json({ error: "That email and password don't match an administrator account." }, { status: 401, headers: noStoreHeaders() });
  }

  const { data: profile } = await db.from("profiles").select("role, account_status").eq("id", data.user.id).maybeSingle();
  if (!profile || profile.role !== "admin" || profile.account_status !== "active") {
    await supabase.auth.signOut();
    // Same words as a wrong password: don't reveal which accounts are admins.
    return NextResponse.json(
      { error: profile?.account_status === "suspended" ? "This account is suspended." : "That email and password don't match an administrator account." },
      { status: profile?.account_status === "suspended" ? 403 : 401, headers: noStoreHeaders() }
    );
  }

  const [{ data: factors }, { data: aal }] = await Promise.all([
    supabase.auth.mfa.listFactors(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  const verified = (factors?.totp ?? []).find((f) => f.status === "verified");
  const mfaState = aal?.currentLevel === "aal2" ? "verified" : verified ? "challenge_required" : "enroll_required";

  await writeAuditLog({
    adminId: data.user.id,
    action: "admin_password_login",
    targetType: "session",
    targetId: data.user.id,
    newValues: { mfa_state: mfaState },
    reason: "Administrator signed in with password",
  });

  return NextResponse.json({ mfaState }, { status: 200, headers: noStoreHeaders() });
}
