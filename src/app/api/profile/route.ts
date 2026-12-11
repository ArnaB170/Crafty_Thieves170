import { NextResponse } from "next/server";
import { computeInitials, getCurrentSession, noStoreHeaders, profileRowToPublicUser, type ProfileRow } from "@/lib/auth-store";
import { isValidSectorId } from "@/lib/role-requests";
import { assertSameOrigin, sanitizeErrorMessage } from "@/lib/security";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Fields a person may never change about themselves; only the logged admin functions can. */
const FORBIDDEN_KEYS = [
  "role",
  "isAdmin",
  "department",
  "departmentId",
  "designation",
  "organization",
  "registrationNo",
  "assignedSectorIds",
  "accountStatus",
  "account_status",
  "email",
  "id",
  "publicId",
] as const;

export async function GET() {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Sign in to see your profile." }, { status: 401, headers: noStoreHeaders() });
  return NextResponse.json({ user: session.user, suspended: session.suspended }, { status: 200, headers: noStoreHeaders() });
}

/** Change your own name or neighbourhood. Runs as you, so database rules apply. */
export async function PATCH(request: Request) {
  const origin = assertSameOrigin(request);
  if (!origin.ok) return NextResponse.json({ error: origin.reason }, { status: 403, headers: noStoreHeaders() });
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Sign in to change your profile." }, { status: 401, headers: noStoreHeaders() });
  if (session.suspended) {
    return NextResponse.json({ error: "Suspended accounts can't change their profile." }, { status: 403, headers: noStoreHeaders() });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: noStoreHeaders() });
  }
  for (const key of FORBIDDEN_KEYS) {
    if (key in body && body[key] !== undefined) {
      return NextResponse.json({ error: `"${key}" can only be changed by an administrator.` }, { status: 403, headers: noStoreHeaders() });
    }
  }

  const updates: Record<string, string> = {};
  const fields: Record<string, string> = {};
  if (typeof body.name === "string") {
    const name = body.name.trim().replace(/\s+/g, " ");
    if (name.length < 2 || name.length > 60) fields.name = "Use 2 to 60 characters.";
    else {
      updates.full_name = name;
      updates.initials = computeInitials(name);
    }
  }
  if (body.sectorId !== undefined) {
    if (!isValidSectorId(body.sectorId)) fields.sectorId = "Choose a neighbourhood from the list.";
    else updates.sector_id = body.sectorId;
  }
  if (Object.keys(fields).length > 0) {
    return NextResponse.json({ error: "Check the highlighted fields.", fields }, { status: 422, headers: noStoreHeaders() });
  }
  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "Nothing to change." }, { status: 422, headers: noStoreHeaders() });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Profiles are not set up on this server yet." }, { status: 503, headers: noStoreHeaders() });
  const { data, error } = await supabase
    .from("profiles")
    .update(updates)
    .eq("id", session.authUserId)
    .eq("account_status", "active")
    .select("*")
    .single();
  if (error || !data) {
    return NextResponse.json(
      { error: sanitizeErrorMessage(error, "Your profile could not be saved.") },
      { status: 422, headers: noStoreHeaders() }
    );
  }
  return NextResponse.json({ user: profileRowToPublicUser(data as ProfileRow) }, { status: 200, headers: noStoreHeaders() });
}
