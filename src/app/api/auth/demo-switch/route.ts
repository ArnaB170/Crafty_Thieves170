import { NextResponse } from "next/server";
import { DEMO_SWITCH_ACCOUNTS, getCurrentSession, isDemoModeEnabled } from "@/lib/auth-store";
import { assertSameOrigin, checkRateLimit, getClientIp } from "@/lib/security";
import { noStoreHeaders } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * One-click sign-in to a demo account (citizen, verifier or official).
 *
 * These are real Supabase accounts whose roles were set by the operator script
 * (scripts/setup-demo-accounts.mjs). This route can only sign in to those four
 * accounts, never create one or change a role, and is off unless the server has
 * CITYTRACE_DEMO_PASSWORD set.
 */
export async function POST(request: Request) {
  if (!isDemoModeEnabled()) {
    return NextResponse.json({ error: "Demo accounts are switched off on this site." }, { status: 403, headers: noStoreHeaders() });
  }
  const origin = assertSameOrigin(request);
  if (!origin.ok) return NextResponse.json({ error: origin.reason }, { status: 403, headers: noStoreHeaders() });

  const limit = checkRateLimit(`demo:${getClientIp(request)}`, 30, 10 * 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Too many switches. Wait a few minutes." }, { status: 429, headers: noStoreHeaders() });
  }

  let body: { userId?: unknown; email?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400, headers: noStoreHeaders() });
  }
  const account = DEMO_SWITCH_ACCOUNTS.find(
    (u) => u.id === body.userId || (typeof body.email === "string" && u.email === body.email.trim().toLowerCase())
  );
  if (!account) {
    return NextResponse.json({ error: "That is not one of the demo accounts." }, { status: 403, headers: noStoreHeaders() });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Sign-in is not set up on this server yet." }, { status: 503, headers: noStoreHeaders() });
  }
  const { error } = await supabase.auth.signInWithPassword({
    email: account.email,
    password: process.env.CITYTRACE_DEMO_PASSWORD!.trim(),
  });
  if (error) {
    return NextResponse.json(
      { error: "The demo accounts are not set up yet. Run scripts/setup-demo-accounts.mjs." },
      { status: 503, headers: noStoreHeaders() }
    );
  }
  const session = await getCurrentSession();
  return NextResponse.json({ user: session?.user ?? null }, { status: 200, headers: noStoreHeaders() });
}
