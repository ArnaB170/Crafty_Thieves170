import type { ReactNode } from "react";

/**
 * A long list behind one button: the page opens calm, and one tap shows
 * everything. Built on <details>, so it works without JavaScript, can be
 * opened with the keyboard, and screen readers announce whether it is open.
 *
 * Open it from the start when the person is clearly looking for something
 * in the list (they used a filter or a search, or followed a link to it).
 */
export function Reveal({
  label,
  openLabel = "Hide the list",
  defaultOpen = false,
  id,
  children,
}: {
  /** What the button says while closed, e.g. "Show all 25 problems". */
  label: string;
  /** What it says while open. */
  openLabel?: string;
  defaultOpen?: boolean;
  id?: string;
  children: ReactNode;
}) {
  return (
    <details id={id} className="ct-details group scroll-mt-24" open={defaultOpen || undefined}>
      <summary className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-4 rounded-ctl border-2 border-ink bg-surface px-5 text-[1.0625rem] font-semibold text-ink transition-colors hover:bg-paper-2 group-open:mb-6">
        <span className="group-open:hidden">{label}</span>
        <span className="hidden group-open:inline">{openLabel}</span>
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-180">
          <path d="M2 4.5 L7 9.5 L12 4.5" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      </summary>
      <div className="flex flex-col gap-6">{children}</div>
    </details>
  );
}
