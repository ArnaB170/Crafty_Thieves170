import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { noStoreHeaders } from "@/lib/auth-store";
import { mapAuditRow } from "@/lib/audit-log";
import { listIssues } from "@/lib/issue-store";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.response;
  const db = createSupabaseAdminClient();
  if (!db) return NextResponse.json({ error: "The database is not set up on this server." }, { status: 503, headers: noStoreHeaders() });

  const [profilesRes, requestsRes, logsRes, issues] = await Promise.all([
    db.from("profiles").select("id, full_name, role, account_status"),
    db.from("role_requests").select("id, status"),
    db.from("admin_audit_logs").select("*").order("created_at", { ascending: false }).limit(12),
    listIssues().catch(() => []),
  ]);
  if (profilesRes.error || requestsRes.error || logsRes.error) {
    return NextResponse.json({ error: "The overview could not be loaded." }, { status: 502, headers: noStoreHeaders() });
  }
  const profiles = profilesRes.data ?? [];
  const nameById = new Map(profiles.map((p) => [p.id as string, p.full_name as string]));
  const count = (pred: (p: (typeof profiles)[number]) => boolean) => profiles.filter(pred).length;
  const stats = {
    totalUsers: profiles.length,
    activeUsers: count((p) => p.account_status === "active"),
    suspendedUsers: count((p) => p.account_status === "suspended"),
    citizens: count((p) => p.role === "citizen"),
    verifiers: count((p) => p.role === "verifier"),
    officials: count((p) => p.role === "official"),
    admins: count((p) => p.role === "admin"),
    pendingApplications: (requestsRes.data ?? []).filter((r) => r.status === "pending").length,
    reports: issues.length,
    openReports: issues.filter((i) => i.status !== "resolved").length,
    moderatedReports: issues.filter((i) => (i.moderation?.status ?? "active") !== "active").length,
  };
  const recentActivity = (logsRes.data ?? []).map((row) => mapAuditRow(row, nameById));
  return NextResponse.json({ stats, recentActivity }, { status: 200, headers: noStoreHeaders() });
}
