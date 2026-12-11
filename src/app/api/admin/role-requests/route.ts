import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { noStoreHeaders } from "@/lib/auth-store";
import { mapRoleRequestRow, type RoleRequestRow } from "@/lib/role-requests";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const STATUSES = new Set(["pending", "approved", "rejected", "withdrawn"]);

export async function GET(request: Request) {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.response;
  const db = createSupabaseAdminClient();
  if (!db) return NextResponse.json({ error: "The database is not set up on this server." }, { status: 503, headers: noStoreHeaders() });

  const status = new URL(request.url).searchParams.get("status") ?? "pending";
  let query = db.from("role_requests").select("*").order("created_at", { ascending: false }).limit(200);
  if (STATUSES.has(status)) query = query.eq("status", status);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: "Applications could not be loaded." }, { status: 502, headers: noStoreHeaders() });

  const rows = (data ?? []) as RoleRequestRow[];
  const ids = [...new Set(rows.flatMap((r) => [r.user_id, r.reviewed_by]).filter(Boolean))] as string[];
  const people = new Map<string, { name: string; email: string }>();
  if (ids.length > 0) {
    const { data: profiles } = await db.from("profiles").select("id, full_name, email").in("id", ids);
    for (const p of profiles ?? []) people.set(p.id as string, { name: p.full_name as string, email: p.email as string });
  }
  return NextResponse.json(
    { requests: rows.map((r) => ({ ...mapRoleRequestRow(r, people), isOwn: r.user_id === guard.context.adminId })) },
    { status: 200, headers: noStoreHeaders() }
  );
}
