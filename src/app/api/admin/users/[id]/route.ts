import { NextResponse } from "next/server";
import { requireAdminApi, statusForDbError } from "@/lib/admin-auth";
import { noStoreHeaders, profileRowToPublicUser, type ProfileRow } from "@/lib/auth-store";
import { getDepartment } from "@/lib/departments";
import { dispatchAccountabilityNotifications } from "@/lib/governance-store";
import { isValidSectorId, listUserRoleRequests } from "@/lib/role-requests";
import { assertSameOrigin, sanitizeErrorMessage } from "@/lib/security";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.response;
  const db = createSupabaseAdminClient();
  if (!db) return NextResponse.json({ error: "The database is not set up on this server." }, { status: 503, headers: noStoreHeaders() });
  const { id } = await context.params;
  if (!isUuid(id)) return NextResponse.json({ error: "User not found." }, { status: 404, headers: noStoreHeaders() });
  const { data } = await db.from("profiles").select("*").eq("id", id).maybeSingle();
  if (!data) return NextResponse.json({ error: "User not found." }, { status: 404, headers: noStoreHeaders() });
  const row = data as ProfileRow;
  return NextResponse.json(
    {
      user: { ...profileRowToPublicUser(row), authId: row.id, dbRole: row.role, accountStatus: row.account_status },
      roleRequests: await listUserRoleRequests(id),
    },
    { status: 200, headers: noStoreHeaders() }
  );
}

/**
 * Change someone's role, department, sectors or account status. Always goes
 * through the logged database function admin_update_user_profile, which also
 * refuses: changing yourself, making anyone an administrator, and removing the
 * last administrator. A reason is required and kept in the audit log.
 */
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const origin = assertSameOrigin(request);
  if (!origin.ok) return NextResponse.json({ error: origin.reason }, { status: 403, headers: noStoreHeaders() });
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.response;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: noStoreHeaders() });
  }
  const { id } = await context.params;
  if (!isUuid(id)) return NextResponse.json({ error: "User not found." }, { status: 404, headers: noStoreHeaders() });
  if (id === guard.context.adminId) {
    return NextResponse.json({ error: "You can't change your own role or status." }, { status: 403, headers: noStoreHeaders() });
  }

  const role = typeof body.role === "string" ? body.role.trim() : null;
  const department = typeof body.departmentId === "string" && body.departmentId.trim() ? body.departmentId.trim() : null;
  const accountStatus = typeof body.accountStatus === "string" ? body.accountStatus.trim() : null;
  const sectors = Array.isArray(body.assignedSectorIds) ? body.assignedSectorIds : null;
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";

  if (reason.length < 5 || reason.length > 500) {
    return NextResponse.json({ error: "Give a reason of 5 to 500 characters.", fields: { reason: "Give a reason of 5 to 500 characters." } }, { status: 422, headers: noStoreHeaders() });
  }
  if (role && !["citizen", "verifier", "official"].includes(role)) {
    return NextResponse.json(
      { error: "From the console you can set citizen, verifier or official. Administrators are added with the operator script." },
      { status: 403, headers: noStoreHeaders() }
    );
  }
  if (department && !getDepartment(department)) {
    return NextResponse.json({ error: "Unknown department." }, { status: 422, headers: noStoreHeaders() });
  }
  if (accountStatus && accountStatus !== "active" && accountStatus !== "suspended") {
    return NextResponse.json({ error: "Status must be active or suspended." }, { status: 422, headers: noStoreHeaders() });
  }
  if (sectors && (sectors.length > 12 || !sectors.every(isValidSectorId))) {
    return NextResponse.json({ error: "Choose sectors from the list." }, { status: 422, headers: noStoreHeaders() });
  }

  const db = createSupabaseAdminClient();
  if (!db) return NextResponse.json({ error: "The database is not set up on this server." }, { status: 503, headers: noStoreHeaders() });
  const { error } = await db.rpc("admin_update_user_profile", {
    p_target_user_id: id,
    p_admin_id: guard.context.adminId,
    p_role: role,
    p_department: department,
    p_account_status: accountStatus,
    p_assigned_sector_ids: sectors as string[] | null,
    p_reason: reason,
  });
  if (error) {
    return NextResponse.json(
      { error: sanitizeErrorMessage(error, "The change could not be saved.") },
      { status: statusForDbError(error.code), headers: noStoreHeaders() }
    );
  }

  const { data } = await db.from("profiles").select("*").eq("id", id).maybeSingle();
  const row = data as ProfileRow | null;
  if (row && row.account_status === "active") {
    await dispatchAccountabilityNotifications({
      dedupeKey: `admin-user:${id}:${Date.now()}`,
      category: "status_update",
      title: "Your CityTrace account was updated",
      message: `An administrator changed your account. Role: ${row.role}${row.department ? ` (${getDepartment(row.department)?.shortName ?? row.department})` : ""}. Reason: ${reason}`,
      href: "/profile",
      explicitUserIds: [row.public_id || row.id],
      at: new Date().toISOString().slice(0, 10),
    }).catch((err) => console.error("[admin] notification failed:", err));
  }
  return NextResponse.json(
    { user: row ? { ...profileRowToPublicUser(row), authId: row.id, dbRole: row.role, accountStatus: row.account_status } : null },
    { status: 200, headers: noStoreHeaders() }
  );
}
