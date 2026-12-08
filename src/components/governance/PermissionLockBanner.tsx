"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, Lock, LogIn } from "lucide-react";
import { USER_ROLE_LABELS, type UserRole } from "@/types/citytrace";
import { getDepartment } from "@/lib/departments";

const DEMO_TARGET_BY_ROLE: Record<UserRole, { userId: string; label: string }> = {
  citizen: { userId: "USR-001", label: "Citizen Demo (Farhana Rahman)" },
  verifier: { userId: "USR-003", label: "Verifier Demo (Nusrat Jahan)" },
  official: { userId: "USR-004", label: "Official Demo (Engr. Mahmudul)" },
};

const ROLE_ACCENT: Record<UserRole, string> = {
  citizen: "border-ink/20 bg-ink/[0.06]",
  verifier: "border-st-progress/25 bg-st-progress/[0.07]",
  official: "border-st-open/25 bg-st-open/[0.08]",
};

export default function PermissionLockBanner({
  title,
  reason,
  requiredRole,
  requiredDepartmentId,
  demoEnabled = true,
  loginNext,
  isGuest = false,
}: {
  title: string;
  reason: string;
  requiredRole?: UserRole;
  requiredDepartmentId?: string;
  demoEnabled?: boolean;
  loginNext?: string;
  isGuest?: boolean;
}) {
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dept = getDepartment(requiredDepartmentId);
  const targetDemo =
    requiredRole === "official" && requiredDepartmentId === "DEPT-DRAINAGE"
      ? { userId: "USR-005", label: "Official Demo (Drainage Dept)" }
      : requiredRole
        ? DEMO_TARGET_BY_ROLE[requiredRole]
        : null;

  const handleDemoSwitch = async () => {
    if (!targetDemo) return;
    setSwitching(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/demo-switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: targetDemo.userId }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(payload.error ?? "Demo switch unavailable.");
        return;
      }
      window.location.reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Network error.");
    } finally {
      setSwitching(false);
    }
  };

  const accent = requiredRole
    ? ROLE_ACCENT[requiredRole]
    : "border-black/[0.08] bg-paper-2";

  return (
    <div
      className={`rounded-card border p-3.5 ${accent}`}
      role="status"
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-card bg-white/90 text-ink">
          <Lock className="h-3.5 w-3.5 text-ink-3" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[12.5px] font-semibold text-ink">{title}</p>
          <p className="mt-0.5 text-[12px] leading-relaxed text-ink-2">{reason}</p>
          {requiredRole ? (
            <p className="mt-1 text-[11px] font-medium text-ink-3">
              Authorized: {USER_ROLE_LABELS[requiredRole]}
              {dept ? ` (${dept.shortName})` : ""}
            </p>
          ) : null}

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {isGuest && loginNext ? (
              <Link
                href={`/login?next=${encodeURIComponent(loginNext)}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-ink-2"
              >
                <LogIn className="h-3 w-3" />
                Sign in
              </Link>
            ) : null}

            {demoEnabled && targetDemo ? (
              <button
                type="button"
                disabled={switching}
                onClick={() => void handleDemoSwitch()}
                className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-3 py-1.5 text-[12px] font-semibold text-ink transition-colors hover:bg-paper-2 disabled:opacity-60 cursor-pointer"
              >
                {switching ? (
                  <Loader2 className="h-3 w-3 animate-spin text-ink" />
                ) : (
                  <ArrowRight className="h-3 w-3 text-ink" />
                )}
                Switch to {targetDemo.label}
              </button>
            ) : null}
          </div>

          {error ? (
            <p className="mt-1.5 text-[11.5px] text-gap">{error}</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
