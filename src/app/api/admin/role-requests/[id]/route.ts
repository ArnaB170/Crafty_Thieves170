import { NextResponse } from "next/server";
import { requireAdminApi, statusForDbError } from "@/lib/admin-auth";
import { noStoreHeaders } from "@/lib/auth-store";
import { getDepartment } from "@/lib/departments";
import { dispatchAccountabilityNotifications } from "@/lib/governance-store";
import { mapRoleRequestRow, readRoleRequestRow, type RoleRequestRow } from "@/lib/role-requests";
import { assertSameOrigin, sanitizeErrorMessage } from "@/lib/security";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Approve or reject an application. The decision, the role change and the
 * audit entry happen together inside the database function
 * review_role_request, which also refuses: deciding twice, reviewing your own
 * application, and approving an official without a department.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const origin = assertSameOrigin(request);
  if (!origin.ok) return NextResponse.json({ error: origin.reason }, { status: 403, headers: noStoreHeaders() });
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.response;

  let body: { decision?: unknown; assignedDepartment?: unknown; decisionNotes?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: noStoreHeaders() });
  }
  const decision = body.decision === "approved" || body.decision === "rejected" ? body.decision : null;
  if (!decision) return NextResponse.json({ error: 'Decision must be "approved" or "rejected".' }, { status: 422, headers: noStoreHeaders() });
  const notes = typeof body.decisionNotes === "string" ? body.decisionNotes.trim() : "";
  if (notes.length < 5 || notes.length > 1000) {
    return NextResponse.json({ error: "Write a note of 5 to 1,000 characters.", fields: { decisionNotes: "Write a note of 5 to 1,000 characters." } }, { status: 422, headers: noStoreHeaders() });
  }
  const department = typeof body.assignedDepartment === "string" && body.assignedDepartment.trim() ? body.assignedDepartment.trim() : null;
  if (department && !getDepartment(department)) {
    return NextResponse.json({ error: "Unknown department." }, { status: 422, headers: noStoreHeaders() });
  }

  const { id } = await context.params;
  const existing = await readRoleRequestRow(id);
  if (!existing) return NextResponse.json({ error: "Application not found." }, { status: 404, headers: noStoreHeaders() });

  const db = createSupabaseAdminClient();
  if (!db) return NextResponse.json({ error: "The database is not set up on this server." }, { status: 503, headers: noStoreHeaders() });
  const { error } = await db.rpc("review_role_request", {
    p_request_id: id,
    p_admin_id: guard.context.adminId,
    p_decision: decision,
    p_assigned_department: department,
    p_decision_notes: notes,
  });
  if (error) {
    return NextResponse.json(
      { error: sanitizeErrorMessage(error, "The decision could not be saved.") },
      { status: statusForDbError(error.code), headers: noStoreHeaders() }
    );
  }

  const updated = (await readRoleRequestRow(id)) as RoleRequestRow | null;
  const { data: applicant } = await db.from("profiles").select("id, public_id").eq("id", existing.user_id).maybeSingle();
  if (applicant) {
    const roleWord = existing.requested_role === "official" ? "government official" : "civic verifier";
    await dispatchAccountabilityNotifications({
      dedupeKey: `role_review:${id}:${decision}`,
      category: "status_update",
      title: decision === "approved" ? `You're now a ${roleWord}` : "Your role application was not approved",
      message:
        decision === "approved"
          ? `An administrator approved your application. Note: ${notes}`
          : `You keep your citizen account. Note from the administrator: ${notes}`,
      href: "/profile",
      explicitUserIds: [(applicant.public_id as string) || (applicant.id as string)],
      at: new Date().toISOString().slice(0, 10),
    }).catch((err) => console.error("[admin] notification failed:", err));
  }
  return NextResponse.json({ request: updated ? mapRoleRequestRow(updated) : null }, { status: 200, headers: noStoreHeaders() });
}
