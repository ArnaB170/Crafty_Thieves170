/**
 * Client-safe helpers shared by authentication UI and route handlers.
 */
export function safeNextPath(
  raw: string | null | undefined,
  fallback = "/"
): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  // "/\\evil.com" is read by browsers like "//evil.com", another site.
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.startsWith("/api") ||
    /[\u0000-\u001f]/.test(trimmed)
  ) {
    return fallback;
  }
  return trimmed;
}
