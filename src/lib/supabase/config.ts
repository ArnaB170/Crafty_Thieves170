/**
 * Supabase settings, read from environment variables.
 *
 *   SUPABASE_URL / NEXT_PUBLIC_SUPABASE_URL      the project URL
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY                public key used for sign-in
 *     (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)  (safe in the browser: Row Level Security protects data)
 *   SUPABASE_SERVICE_ROLE_KEY                    server-only key; never send it to the browser
 *     (or SUPABASE_SECRET_KEY)
 *   NEXT_PUBLIC_SITE_URL                         public address of the site, for email links
 */

export function getSupabaseUrl(): string | null {
  const url = process.env.SUPABASE_URL?.trim() || process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  return url ? url.replace(/\/+$/, "") : null;
}

export function getSupabaseAnonKey(): string | null {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.SUPABASE_ANON_KEY?.trim() ||
    null
  );
}

export function getSupabaseServiceRoleKey(): string | null {
  return process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.SUPABASE_SECRET_KEY?.trim() || null;
}

/** True when sign-in can work: a project URL and the public key are set. */
export function isSupabaseAuthConfigured(): boolean {
  return Boolean(getSupabaseUrl() && getSupabaseAnonKey());
}

/** The site's public address, for links in confirmation and reset emails. */
export function getSiteUrl(request?: Request): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  if (request) {
    try {
      return new URL(request.url).origin;
    } catch {
      // fall through
    }
  }
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

export function noStoreHeaders(): Record<string, string> {
  return { "Cache-Control": "no-store, max-age=0" };
}
