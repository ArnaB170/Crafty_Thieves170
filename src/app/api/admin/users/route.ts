import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { noStoreHeaders, profileRowToPublicUser, type ProfileRow } from "@/lib/auth-store";
import { listIssues } from "@/lib/issue-store";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const ROLES = new Set(["citizen", "verifier", "official", "admin"]);
const STATUSES = new Set(["active", "suspended"]);

export async function GET(request: Request) {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.response;
  const db = createSupabaseAdminClient();
  if (!db) return NextResponse.json({ error: "The database is not set up on this server." }, { status: 503, headers: noStoreHeaders() });

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim().toLowerCase().slice(0, 80);
  const role = url.searchParams.get("role") ?? "all";
  const status = url.searchParams.get("status") ?? "all";
  const page = Math.max(1, Math.floor(Number(url.searchParams.get("page") ?? "1")) || 1);
  const pageSize = Math.min(50, Math.max(5, Math.floor(Number(url.searchParams.get("pageSize") ?? "20")) || 20));

  let query = db.from("profiles").select("*").order("created_at", { ascending: false }).limit(2000);
  if (ROLES.has(role)) query = query.eq("role", role);
  if (STATUSES.has(status)) query = query.eq("account_status", status);

  const [{ data, error }, issues] = await Promise.all([query, listIssues().catch(() => [])]);
  if (error || !Array.isArray(data)) {
    return NextResponse.json({ error: "Users could not be loaded." }, { status: 502, headers: noStoreHeaders() });
  }

  const reports = new Map<string, number>();
  const votes = new Map<string, number>();
  for (const issue of issues) {
    if (issue.reportedBy?.id) reports.set(issue.reportedBy.id, (reports.get(issue.reportedBy.id) ?? 0) + 1);
    for (const v of issue.votes ?? []) votes.set(v.userId, (votes.get(v.userId) ?? 0) + 1);
  }

  const rows = (data as ProfileRow[]).filter((row) => {
    if (!q) return true;
    return `${row.full_name} ${row.email} ${row.designation ?? ""} ${row.organization ?? ""}`.toLowerCase().includes(q);
  });
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const users = rows.slice((safePage - 1) * pageSize, safePage * pageSize).map((row) => {
    const user = profileRowToPublicUser(row);
    return {
      ...user,
      authId: row.id,
      dbRole: row.role,
      accountStatus: row.account_status,
      isSelf: row.id === guard.context.adminId,
      reportsFiled: reports.get(user.id) ?? 0,
      votesCast: votes.get(user.id) ?? 0,
    };
  });
  return NextResponse.json({ users, total, page: safePage, pageSize, totalPages }, { status: 200, headers: noStoreHeaders() });
}
