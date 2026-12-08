"use client";

import { useState } from "react";
import { Loader2, LogOut } from "lucide-react";

export default function SignOutButton({
  className = "",
  redirectTo,
  label = "Sign out",
  onSignedOut,
}: {
  className?: string;
  redirectTo?: string;
  label?: string;
  onSignedOut?: () => void;
}) {
  const [busy, setBusy] = useState(false);

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      onSignedOut?.();
      if (redirectTo) {
        window.location.assign(redirectTo);
      } else {
        window.location.reload();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleSignOut()}
      disabled={busy}
      className={
        className ||
        "inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-4 py-2 text-[13px] font-medium text-ink transition-colors hover:border-gap/30 hover:bg-gap/[0.06] hover:text-gap disabled:opacity-60 cursor-pointer"
      }
    >
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LogOut className="h-3.5 w-3.5" />}
      {label}
    </button>
  );
}
