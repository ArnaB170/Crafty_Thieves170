import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { noStoreHeaders } from "@/lib/auth-store";
import { getDepartmentForIssue } from "@/lib/departments";
import { listIssues } from "@/lib/issue-store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.response;
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim().toLowerCase().slice(0, 80);
  const moderation = url.searchParams.get("moderation") ?? "all";
  const dept = url.searchParams.get("dept") ?? "all";
  try {
    const issues = (await listIssues())
      .map((issue) => ({ issue, departmentId: getDepartmentForIssue(issue).id }))
      .filter(({ issue, departmentId }) => {
        if (moderation !== "all" && (issue.moderation?.status ?? "active") !== moderation) return false;
        if (dept !== "all" && departmentId !== dept) return false;
        if (q && !`${issue.code} ${issue.title} ${issue.location} ${issue.reportedBy?.name ?? ""}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .slice(0, 300)
      .map(({ issue, departmentId }) => ({
        id: issue.id,
        code: issue.code,
        title: issue.title,
        location: issue.location,
        status: issue.status,
        category: issue.category,
        departmentId,
        reportedBy: issue.reportedBy?.name ?? null,
        reportedAt: issue.reportedAt,
        version: issue.version ?? 1,
        moderation: issue.moderation ?? null,
      }));
    return NextResponse.json({ issues, total: issues.length }, { status: 200, headers: noStoreHeaders() });
  } catch (err) {
    console.error("[admin] issues:", err);
    return NextResponse.json({ error: "Reports could not be loaded." }, { status: 503, headers: noStoreHeaders() });
  }
}
