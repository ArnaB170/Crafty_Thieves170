import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { noStoreHeaders } from "@/lib/auth-store";
import { mapAuditRow } from "@/lib/audit-log";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.response;
  const db = createSupabaseAdminClient();
  if (!db) return NextResponse.json({ error: "The database is not set up on this server." }, { status: 503, headers: noStoreHeaders() });

  const url = new URL(request.url);
  const action = (url.searchParams.get("action") ?? "all").slice(0, 60);
  const page = Math.max(1, Math.floor(Number(url.searchParams.get("page") ?? "1")) || 1);
  const pageSize = Math.min(50, Math.max(10, Math.floor(Number(url.searchParams.get("pageSize") ?? "25")) || 25));
  const from = (page - 1) * pageSize;

  let query = db
    .from("admin_audit_logs")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, from + pageSize - 1);
  if (action !== "all" && /^[a-z_]+$/.test(action)) query = query.eq("action", action);

  const { data, error, count } = await query;
  if (error) return NextResponse.json({ error: "The audit log could not be loaded." }, { status: 502, headers: noStoreHeaders() });
  const ids = [...new Set((data ?? []).map((r) => r.admin_id as string | null).filter(Boolean))] as string[];
  const names = new Map<string, string>();
  if (ids.length > 0) {
    const { data: profiles } = await db.from("profiles").select("id, full_name").in("id", ids);
    for (const p of profiles ?? []) names.set(p.id as string, p.full_name as string);
  }
  const total = count ?? (data ?? []).length;
  return NextResponse.json(
    { logs: (data ?? []).map((r) => mapAuditRow(r, names)), total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    { status: 200, headers: noStoreHeaders() }
  );
}
