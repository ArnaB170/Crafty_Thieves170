import { NextResponse } from "next/server";
import { noStoreHeaders } from "@/lib/auth-store";
import { assertSameOrigin, checkSharedRateLimit, getClientIp, isPlausibleEmail, tooManyRequests } from "@/lib/security";
import { getSiteUrl } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const SENT = "If an account uses that email, we've sent a link to choose a new password.";

/** Sends a password reset link. The answer is the same whether or not the account exists. */
export async function POST(request: Request) {
  const origin = assertSameOrigin(request);
  if (!origin.ok) return NextResponse.json({ error: origin.reason }, { status: 403, headers: noStoreHeaders() });
  let body: { email?: unknown };
  try {
    body = (await request.json()) as { email?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: noStoreHeaders() });
  }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!isPlausibleEmail(email)) {
    return NextResponse.json({ error: "Enter a valid email address.", fields: { email: "Enter a valid email address." } }, { status: 422, headers: noStoreHeaders() });
  }
  const perIp = await checkSharedRateLimit(`forgot:${getClientIp(request)}`, 10, 60 * 60_000);
  const perEmail = perIp.allowed ? await checkSharedRateLimit(`forgot-email:${email}`, 3, 60 * 60_000) : perIp;
  const limit = perIp.allowed ? perEmail : perIp;
  if (!limit.allowed) {
    const t = tooManyRequests(limit, "Too many reset requests. Try again later.");
    return NextResponse.json(t.body, t.init);
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Sign-in is not set up on this server yet." }, { status: 503, headers: noStoreHeaders() });
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${getSiteUrl(request)}/auth/callback?next=/reset-password`,
  });
  if (error) console.warn("[auth] reset email:", error.message);
  return NextResponse.json({ ok: true, message: SENT }, { status: 200, headers: noStoreHeaders() });
}
