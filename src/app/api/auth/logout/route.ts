import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/lib/security";
import { noStoreHeaders } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const origin = assertSameOrigin(request);
  if (!origin.ok) return NextResponse.json({ error: origin.reason }, { status: 403, headers: noStoreHeaders() });
  const supabase = await createSupabaseServerClient();
  if (supabase) await supabase.auth.signOut();
  return NextResponse.json({ ok: true }, { status: 200, headers: noStoreHeaders() });
}
