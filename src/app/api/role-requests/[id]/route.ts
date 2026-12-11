import { NextResponse } from "next/server";
import { checkAdmin } from "@/lib/admin-auth";
import { getCurrentSession, noStoreHeaders } from "@/lib/auth-store";
import { createSignedRoleDocumentUrl, readRoleRequestRow, withdrawRoleRequest } from "@/lib/role-requests";
import { assertSameOrigin } from "@/lib/security";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * A 60-second link to an application's document. Only the applicant, or an
 * administrator who has passed the two-factor check, can get one; every
 * administrator view is written to the audit log.
 */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getCurrentSession();
  if (!session || session.suspended) {
    return NextResponse.json({ error: "Sign in to see this document." }, { status: 401, headers: noStoreHeaders() });
  }
  const { id } = await context.params;
  const row = await readRoleRequestRow(id);
  if (!row) return NextResponse.json({ error: "Application not found." }, { status: 404, headers: noStoreHeaders() });

  const isOwner = row.user_id === session.authUserId;
  let viewingAdminId: string | null = null;
  if (!isOwner) {
    const admin = await checkAdmin();
    if (!admin.ok) return NextResponse.json({ error: "You can't open this document." }, { status: 403, headers: noStoreHeaders() });
    viewingAdminId = admin.context.adminId;
  }
  if (!row.supporting_doc_path) {
    return NextResponse.json({ error: "No document was attached." }, { status: 404, headers: noStoreHeaders() });
  }
  const url = await createSignedRoleDocumentUrl(row.supporting_doc_path, 60);
  if (!url) return NextResponse.json({ error: "The document link could not be created." }, { status: 502, headers: noStoreHeaders() });

  if (viewingAdminId) {
    const db = createSupabaseAdminClient();
    await db
      ?.from("admin_audit_logs")
      .insert({
        admin_id: viewingAdminId,
        action: "role_document_viewed",
        target_type: "role_request",
        target_id: row.id,
        reason: "Administrator opened a supporting document",
      })
      .then(({ error }) => error && console.error("[audit] document view not logged:", error.message));
  }
  return NextResponse.json({ url, expiresInSeconds: 60 }, { status: 200, headers: noStoreHeaders() });
}

/** Withdraw your own application while it waits for review. */
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const origin = assertSameOrigin(request);
  if (!origin.ok) return NextResponse.json({ error: origin.reason }, { status: 403, headers: noStoreHeaders() });
  const session = await getCurrentSession();
  if (!session || session.suspended) {
    return NextResponse.json({ error: "Sign in to change your application." }, { status: 401, headers: noStoreHeaders() });
  }
  let body: { action?: unknown };
  try {
    body = (await request.json()) as { action?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: noStoreHeaders() });
  }
  if (body.action !== "withdraw") {
    return NextResponse.json({ error: "You can only withdraw an application." }, { status: 422, headers: noStoreHeaders() });
  }
  const { id } = await context.params;
  const result = await withdrawRoleRequest(id, session.authUserId);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status, headers: noStoreHeaders() });
  return NextResponse.json({ request: result.request }, { status: 200, headers: noStoreHeaders() });
}
