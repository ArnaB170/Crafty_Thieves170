import { getSiteUrl } from "./supabase/config";
import { createSupabaseAdminClient } from "./supabase/server";

/**
 * Small security helpers for the API routes.
 */

/* ---------------- Rate limiting ---------------- */

const RATE_STORE = new Map<string, number[]>();

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

/**
 * Sliding-window limit per key, held in this server instance's memory. On
 * Vercel several instances may run at once, so treat it as a brake on bursts;
 * Supabase Auth applies its own limits to sign-in and sign-up as well.
 */
export function checkRateLimit(key: string, maxRequests: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const recent = (RATE_STORE.get(key) ?? []).filter((t) => t > now - windowMs);
  if (recent.length >= maxRequests) {
    RATE_STORE.set(key, recent);
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000)) };
  }
  recent.push(now);
  RATE_STORE.set(key, recent);
  if (RATE_STORE.size > 5000) {
    for (const [k, times] of RATE_STORE) if (times.every((t) => t <= now - windowMs)) RATE_STORE.delete(k);
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

/**
 * The same limit, counted in Postgres so every server instance shares one
 * count (`hit_rate_limit`, migration 20261212_02). Use it where guessing is
 * the threat: passwords, two-factor codes, reset emails, role applications.
 * Falls back to this instance's memory when the database can't be reached,
 * so a database hiccup never locks everyone out.
 */
export async function checkSharedRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<RateLimitResult> {
  const admin = createSupabaseAdminClient();
  if (admin) {
    try {
      const { data, error } = await admin.rpc("hit_rate_limit", {
        p_key: key.slice(0, 300),
        p_limit: maxRequests,
        p_window_seconds: Math.max(1, Math.round(windowMs / 1000)),
      });
      if (!error && data && typeof data === "object") {
        const row = data as { allowed?: boolean; retry_after_seconds?: number };
        if (typeof row.allowed === "boolean") {
          return { allowed: row.allowed, retryAfterSeconds: row.allowed ? 0 : Math.max(1, Number(row.retry_after_seconds) || 1) };
        }
      }
    } catch {
      // fall through to the in-memory limit
    }
  }
  return checkRateLimit(key, maxRequests, windowMs);
}

/** The standard 429 body and headers. */
export function tooManyRequests(limit: RateLimitResult, message = "Too many attempts. Wait a little and try again.") {
  return {
    body: { error: message, retryAfterSeconds: limit.retryAfterSeconds },
    init: {
      status: 429,
      headers: { "Cache-Control": "no-store, max-age=0", "Retry-After": String(limit.retryAfterSeconds) },
    },
  };
}

export function getClientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown"
  );
}

/* ---------------- Cross-site request check ---------------- */

/**
 * Rejects state-changing requests that a browser sends from another site
 * (CSRF). Browsers always send an Origin header on such requests; requests
 * without one (curl, server-to-server) carry no cookies from a victim's
 * browser and are allowed.
 */
export function assertSameOrigin(request: Request): { ok: true } | { ok: false; reason: string } {
  const origin = request.headers.get("origin");
  if (!origin) return { ok: true };

  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return { ok: false, reason: "Invalid request origin." };
  }

  const allowed = new Set<string>();
  const host = request.headers.get("host")?.split(",")[0]?.trim().toLowerCase();
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim().toLowerCase();
  if (host) allowed.add(host);
  if (forwardedHost) allowed.add(forwardedHost);
  try {
    allowed.add(new URL(getSiteUrl(request)).host.toLowerCase());
  } catch {
    // ignore
  }
  if (process.env.VERCEL_URL) allowed.add(process.env.VERCEL_URL.toLowerCase());

  return allowed.has(originHost) ? { ok: true } : { ok: false, reason: "Request from another site was rejected." };
}

/* ---------------- Input rules ---------------- */

export function validatePasswordStrength(password: string): string | null {
  if (password.length < 8 || password.length > 100) return "Use a password of 8 to 100 characters.";
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return "Use at least one letter and one number.";
  return null;
}

export function isPlausibleEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

/** Keeps keys and tokens out of messages shown to people or written to logs. */
export function sanitizeErrorMessage(error: unknown, fallback: string): string {
  if (!error) return fallback;
  const raw = error instanceof Error ? error.message : typeof error === "object" && error && "message" in error ? String((error as { message: unknown }).message) : String(error);
  const cleaned = raw
    .replace(/sb_secret_[A-Za-z0-9_-]+/g, "[redacted]")
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[redacted]")
    .slice(0, 240);
  return cleaned || fallback;
}

export { safeNextPath } from "./auth-helpers";

/**
 * Limit for the public AI endpoints (Ask, Investigate, Compare, document
 * reading), which anyone can call and which cost money per call. Returns the
 * 429 response to send, or null to go ahead.
 */
export async function limitAiRequest(request: Request, name: string, maxPer10Min: number): Promise<Response | null> {
  const ip = getClientIp(request);
  const perIp = await checkSharedRateLimit(`ai:${name}:${ip}`, maxPer10Min, 10 * 60_000);
  const limit = perIp.allowed ? await checkSharedRateLimit(`ai:${name}:all`, maxPer10Min * 40, 10 * 60_000) : perIp;
  if (limit.allowed) return null;
  const t = tooManyRequests(limit, "CityTrace is answering a lot of questions right now. Wait a few minutes and try again.");
  return new Response(JSON.stringify(t.body), { status: 429, headers: { ...t.init.headers, "Content-Type": "application/json" } });
}
