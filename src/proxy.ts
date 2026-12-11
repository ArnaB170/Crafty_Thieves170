import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/supabase/config";

/**
 * Next.js proxy: refreshes the Supabase session cookies on each request, so a
 * signed-in person stays signed in. Server Components cannot write cookies
 * themselves. Who may do what is still decided on the server, per request.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();
  if (!url || !anonKey) return response;

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
      },
    },
  });

  try {
    // Validates the session with Supabase and rotates the cookies if needed.
    await supabase.auth.getUser();
  } catch {
    // Signed out or Supabase unreachable: carry on as a guest.
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|evidence/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?|css|js|map|txt)$).*)",
  ],
};
