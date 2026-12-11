import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { noStoreHeaders } from "@/lib/auth-store";
import { getSupabaseAnonKey, getSupabaseServiceRoleKey, getSupabaseUrl } from "@/lib/supabase/config";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface Probe {
  name: string;
  ok: boolean;
  latencyMs?: number;
  detail: string;
}

/** What is working. Reports only yes/no and counts: never keys or connection strings. */
export async function GET() {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.response;
  const probes: Probe[] = [];
  const db = createSupabaseAdminClient();

  probes.push({
    name: "Settings",
    ok: Boolean(getSupabaseUrl() && getSupabaseAnonKey() && getSupabaseServiceRoleKey()),
    detail: [
      getSupabaseUrl() ? "URL set" : "URL missing",
      getSupabaseAnonKey() ? "public key set" : "public key missing",
      getSupabaseServiceRoleKey() ? "server key set" : "server key missing",
      process.env.NEXT_PUBLIC_SITE_URL ? "site address set" : "site address missing",
      process.env.GEMINI_API_KEY ? "Gemini key set" : "Gemini key missing (rules engine only)",
    ].join(", "),
  });

  if (db) {
    const timed = async (name: string, run: () => PromiseLike<{ error: { code?: string } | null; detail: string }>) => {
      const t0 = Date.now();
      try {
        const { error, detail } = await run();
        probes.push({ name, ok: !error, latencyMs: Date.now() - t0, detail: error ? `Error ${error.code ?? ""}`.trim() : detail });
      } catch {
        probes.push({ name, ok: false, latencyMs: Date.now() - t0, detail: "Could not connect" });
      }
    };
    await timed("Accounts table", async () => {
      const { count, error } = await db.from("profiles").select("id", { count: "exact", head: true });
      return { error, detail: `${count ?? 0} accounts` };
    });
    await timed("App data table", async () => {
      const { count, error } = await db.from("app_state").select("key", { count: "exact", head: true });
      return { error, detail: `${count ?? 0} stores` };
    });
    await timed("Shared rate limiter", async () => {
      const { error } = await db.rpc("hit_rate_limit", { p_key: "health-check", p_limit: 1000000, p_window_seconds: 60 });
      return { error, detail: "Working" };
    });
    await timed("Sign-in service", async () => {
      const { error } = await db.auth.admin.listUsers({ page: 1, perPage: 1 });
      return { error: error ? { code: error.status ? String(error.status) : undefined } : null, detail: "Reachable" };
    });
    await timed("Documents storage", async () => {
      const { error } = await db.storage.from("role-documents").list("", { limit: 1 });
      return { error: error ? { code: "storage" } : null, detail: "Private bucket reachable" };
    });
  } else {
    probes.push({ name: "Database", ok: false, detail: "Server database client is not set up." });
  }

  return NextResponse.json({ checkedAt: new Date().toISOString(), allOk: probes.every((p) => p.ok), probes }, { status: 200, headers: noStoreHeaders() });
}
