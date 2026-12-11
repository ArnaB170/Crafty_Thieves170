import { NextResponse } from "next/server";
import { SECTORS } from "@/data";
import {
  assertSameOrigin,
  checkSharedRateLimit,
  getClientIp,
  isPlausibleEmail,
  sanitizeErrorMessage,
  validatePasswordStrength,
} from "@/lib/security";
import { getSiteUrl, noStoreHeaders } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Creates a citizen account with Supabase Auth.
 *
 * Nobody chooses a role here: the database makes every new account a citizen,
 * whatever the request contains. Verifiers and officials apply for their role
 * afterwards, and an administrator approves it.
 */
export async function POST(request: Request) {
  const origin = assertSameOrigin(request);
  if (!origin.ok) return NextResponse.json({ error: origin.reason }, { status: 403, headers: noStoreHeaders() });

  const limit = await checkSharedRateLimit(`register:${getClientIp(request)}`, 5, 60 * 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many sign-ups from this network. Try again in ${Math.ceil(limit.retryAfterSeconds / 60)} minutes.` },
      { status: 429, headers: { ...noStoreHeaders(), "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  let body: { name?: unknown; email?: unknown; password?: unknown; sectorId?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400, headers: noStoreHeaders() });
  }

  const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ").slice(0, 80) : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const sectorId =
    typeof body.sectorId === "string" && SECTORS.some((s) => s.id === body.sectorId) ? body.sectorId : SECTORS[0].id;

  const fields: Record<string, string> = {};
  if (name.length < 2) fields.name = "Enter your name.";
  if (!isPlausibleEmail(email)) fields.email = "Enter a valid email address.";
  const weak = validatePasswordStrength(password);
  if (weak) fields.password = weak;
  if (Object.keys(fields).length > 0) {
    return NextResponse.json(
      { error: Object.values(fields)[0], fields },
      { status: 422, headers: noStoreHeaders() }
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Sign-up is not set up on this server yet." },
      { status: 503, headers: noStoreHeaders() }
    );
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: name, sector_id: sectorId },
      emailRedirectTo: `${getSiteUrl(request)}/auth/callback?next=/my`,
    },
  });

  if (error) {
    const message = /already registered|already exists/i.test(error.message)
      ? "An account with this email already exists. Sign in instead."
      : sanitizeErrorMessage(error, "Could not create the account.");
    return NextResponse.json({ error: message }, { status: error.status === 429 ? 429 : 400, headers: noStoreHeaders() });
  }

  // With email confirmation on (the Supabase default), there is no session yet.
  // Supabase answers the same way for an email that is already registered, so
  // this response does not reveal which emails have accounts.
  if (!data.session) {
    return NextResponse.json(
      { status: "check_email", message: `We sent a confirmation link to ${email}. Open it to finish signing up.` },
      { status: 200, headers: noStoreHeaders() }
    );
  }

  return NextResponse.json({ status: "signed_in" }, { status: 200, headers: noStoreHeaders() });
}
