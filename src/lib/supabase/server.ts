import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAnonKey, getSupabaseServiceRoleKey, getSupabaseUrl } from "./config";

/**
 * Supabase clients for the server.
 *
 * createSupabaseServerClient: acts as the signed-in person (their session
 * cookie and the public key), so Row Level Security applies. Use it for
 * anything the person does to their own data.
 *
 * createSupabaseAdminClient: the service-role key, which skips Row Level
 * Security. Server-only: never import this file from a "use client" component
 * (a test checks this). Even this key cannot change roles directly; that goes
 * through the logged database functions.
 */

export async function createSupabaseServerClient(): Promise<SupabaseClient | null> {
  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();
  if (!url || !anonKey) return null;

  const cookieStore = await cookies();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component, where cookies are read-only. The
          // proxy (src/proxy.ts) refreshes the session cookies instead.
        }
      },
    },
  });
}

let adminClient: SupabaseClient | null | undefined;

export function createSupabaseAdminClient(): SupabaseClient | null {
  if (adminClient !== undefined) return adminClient;
  const url = getSupabaseUrl();
  const serviceKey = getSupabaseServiceRoleKey();
  adminClient =
    url && serviceKey
      ? createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
      : null;
  return adminClient;
}
