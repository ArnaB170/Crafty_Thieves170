"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("CityTrace route error:", error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 py-16 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-card bg-gap/[0.1] text-gap">
        <AlertTriangle className="h-6 w-6" />
      </span>
      <div>
        <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-ink">
          This view failed to load
        </h1>
        <p className="mt-1 text-[13.5px] leading-relaxed text-ink-3">
          Something went wrong rendering this module. The civic dataset itself is unaffected.
        </p>
        {error.digest ? (
          <p className="mt-2 text-[12px] text-ink-3 tabular-nums">Ref: {error.digest}</p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white hover:bg-ink-2 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Try again
        </button>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-4 py-2 text-[13px] font-medium text-ink hover:bg-paper-2"
        >
          Back to overview
        </Link>
      </div>
    </div>
  );
}
