import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { noStoreHeaders } from "@/lib/auth-store";
import { writeAuditLog } from "@/lib/audit-log";
import { getDepartmentForIssue } from "@/lib/departments";
import { findIssue, moderateIssueByAdmin } from "@/lib/issue-store";
import { assertSameOrigin } from "@/lib/security";
import type { IssueModerationStatus } from "@/types/citytrace";

export const dynamic = "force-dynamic";

const MODERATION: readonly IssueModerationStatus[] = ["active", "flagged", "spam", "duplicate", "archived"];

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
  const moderationStatus =
    typeof body.moderationStatus === "string" && MODERATION.includes(body.moderationStatus as IssueModerationStatus)
      ? (body.moderationStatus as IssueModerationStatus)
      : undefined;
  if (body.moderationStatus !== undefined && !moderationStatus) {
    return NextResponse.json({ error: "Unknown moderation status." }, { status: 422, headers: noStoreHeaders() });
  }
  const departmentId = typeof body.departmentId === "string" && body.departmentId.trim() ? body.departmentId.trim() : undefined;
  const duplicateOfIssueId =
    typeof body.duplicateOfIssueId === "string" && body.duplicateOfIssueId.trim() ? body.duplicateOfIssueId.trim().slice(0, 40) : undefined;
  const reason = typeof body.reason === "string" ? body.reason : "";
  const expectedVersion = typeof body.expectedVersion === "number" ? body.expectedVersion : undefined;

  const { id } = await context.params;
  const before = await findIssue(id);
  const result = await moderateIssueByAdmin(id, guard.context.session.user, {
    moderationStatus,
    departmentId,
    duplicateOfIssueId,
    reason,
    expectedVersion,
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status, headers: noStoreHeaders() });

  await writeAuditLog({
    adminId: guard.context.adminId,
    action: "issue_moderated",
    targetType: "issue",
    targetId: id,
    previousValues: before
      ? { moderation: before.moderation?.status ?? "active", department: getDepartmentForIssue(before).id }
      : null,
    newValues: {
      moderation: result.issue.moderation?.status ?? "active",
      department: getDepartmentForIssue(result.issue).id,
      ...(duplicateOfIssueId ? { duplicate_of: duplicateOfIssueId } : {}),
    },
    reason: reason.trim(),
  });
  return NextResponse.json({ issue: { id: result.issue.id, version: result.issue.version, moderation: result.issue.moderation ?? null } }, { status: 200, headers: noStoreHeaders() });
}
