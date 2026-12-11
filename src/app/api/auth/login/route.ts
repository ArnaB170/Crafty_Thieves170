import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth-store";
import { assertSameOrigin, checkSharedRateLimit, getClientIp } from "@/lib/security";
import { noStoreHeaders } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const origin = assertSameOrigin(request);
  if (!origin.ok) return NextResponse.json({ error: origin.reason }, { status: 403, headers: noStoreHeaders() });

  let body: { email?: unknown; password?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400, headers: noStoreHeaders() });
  }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) {
    return NextResponse.json({ error: "Enter both email and password." }, { status: 422, headers: noStoreHeaders() });
  }

  // Per network and email, plus per email from anywhere (stops one account
  // being guessed from many addresses). Counted in the database.
  const perIp = await checkSharedRateLimit(`login:${getClientIp(request)}:${email}`, 8, 15 * 60_000);
  const perEmail = perIp.allowed ? await checkSharedRateLimit(`login-email:${email}`, 20, 15 * 60_000) : perIp;
  const limit = perIp.allowed ? perEmail : perIp;
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many sign-in attempts. Try again in ${Math.ceil(limit.retryAfterSeconds / 60)} minutes.` },
      { status: 429, headers: { ...noStoreHeaders(), "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Sign-in is not set up on this server yet." }, { status: 503, headers: noStoreHeaders() });
  }

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const unconfirmed = /not confirmed/i.test(error.message);
    return NextResponse.json(
      {
        error: unconfirmed
          ? "Confirm your email first: open the link we sent when you signed up."
          : "Invalid email or password.",
      },
      { status: unconfirmed ? 403 : 401, headers: noStoreHeaders() }
    );
  }

  const session = await getCurrentSession();
  if (!session || session.suspended) {
    await supabase.auth.signOut();
    return NextResponse.json(
      { error: session?.suspended ? "This account is suspended." : "Could not load your profile. Try again." },
      { status: session?.suspended ? 403 : 500, headers: noStoreHeaders() }
    );
  }

  return NextResponse.json({ user: session.user }, { status: 200, headers: noStoreHeaders() });
}
