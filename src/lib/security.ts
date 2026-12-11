import { getSiteUrl } from "./supabase/config";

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
