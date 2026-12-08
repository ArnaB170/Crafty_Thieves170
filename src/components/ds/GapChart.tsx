import { useId } from "react";
import type { Gap } from "@/lib/gap";
import type { Language } from "@/lib/bangla";
import { num } from "@/lib/citizen-copy";

/**
 * The gap bar at full size, drawn like a newspaper graphic: the two numbers
 * stand where their segments end, and a bracket under the hatching names the
 * gap. Used once per page, for the story the page is about (the home page's
 * road, a project page). For lists use GapBar.
 *
 * The bar draws itself once as it scrolls into view (only in browsers that
 * support scroll-driven animation, and never when reduced motion is on).
 */

const COPY = {
  en: {
    built: "of the work verified as built",
    spent: "of the budget reported as spent",
    gap: (n: string) => `${n}-point gap`,
    gapNote: "money reported, not yet proven",
    summary: (s: string, b: string, g: string) =>
      `${s}% of the budget is reported as spent. ${b}% of the work is verified as built. The gap is ${g} points.`,
  },
  bn: {
    built: "কাজ যাচাই করে নিশ্চিত",
    spent: "বাজেট খরচ দেখানো হয়েছে",
    gap: (n: string) => `${n} পয়েন্টের ফাঁক`,
    gapNote: "খরচ দেখানো, এখনও প্রমাণ নেই",
    summary: (s: string, b: string, g: string) =>
      `বাজেটের ${s}% খরচ দেখানো হয়েছে। কাজের ${b}% যাচাই করে নিশ্চিত। ফাঁক ${g} পয়েন্ট।`,
  },
} as const;

export function GapChart({
  gap,
  lang = "en",
  money,
  className = "",
}: {
  gap: Gap;
  lang?: Language;
  /** Optional money line under the spent figure, e.g. "৳4.65 Cr of ৳4.80 Cr". */
  money?: string;
  className?: string;
}) {
  const t = COPY[lang];
  const n = (value: number) => num(value, lang);
  const pattern = `gapchart-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const hasGap = gap.points > 0;
  // Keep the spent label clear of the built label when the two are close.
  const spentAnchor = gap.spent - gap.built < 34 ? 100 : gap.spent;

  return (
    <figure className={`ct-gapchart ${className}`}>
      <p className="sr-only">{t.summary(n(gap.spent), n(gap.built), n(gap.points))}</p>

      <div aria-hidden="true">
        {/* The two figures, standing over where their segments end */}
        <div className="relative h-[8rem] sm:h-[7.25rem]">
          <div className="absolute top-0 left-0 max-w-[45%]">
            <p className="font-display text-[clamp(2.75rem,2rem+3vw,4.5rem)] leading-[0.9] font-medium tracking-[-0.03em] text-ink tabular-nums">
              {n(gap.built)}%
            </p>
            <p className="mt-1.5 text-ui text-ink-2">{t.built}</p>
          </div>
          <div
            className="absolute top-0 max-w-[50%] text-right"
            style={{ right: `${100 - spentAnchor}%` }}
          >
            <p
              className={`font-display text-[clamp(2.75rem,2rem+3vw,4.5rem)] leading-[0.9] font-medium tracking-[-0.03em] tabular-nums ${hasGap ? "text-gap" : "text-ink"}`}
            >
              {n(gap.spent)}%
            </p>
            <p className="mt-1.5 text-ui text-ink-2">
              {t.spent}
              {money ? <span className="block text-meta text-ink-3">{money}</span> : null}
            </p>
          </div>
        </div>

        <svg width="100%" height="76" focusable="false" className="block overflow-visible">
          <defs>
            <pattern id={pattern} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="7" height="7" style={{ fill: "var(--ct-gap-soft)" }} />
              <rect width="3" height="7" style={{ fill: "var(--ct-gap)" }} />
            </pattern>
          </defs>

          {/* Budget */}
          <rect x="0" y="0" width="100%" height="30" style={{ fill: "var(--ct-paper-2)" }} />
          {/* Verified as built */}
          <rect className="ct-grow" x="0" y="0" width={`${gap.built}%`} height="30" style={{ fill: "var(--ct-ink)" }} />
          {/* Reported, not proven */}
          {hasGap ? (
            <svg x={`${gap.built}%`} y="0" width={`${gap.points}%`} height="30" overflow="visible">
              <rect className="ct-grow ct-grow-late" x="0" y="0" width="100%" height="30" fill={`url(#${pattern})`} />
            </svg>
          ) : null}

          {/* End markers */}
          <rect x={`${gap.built}%`} y="-10" width="1.5" height="40" style={{ fill: "var(--ct-ink)" }} />
          <rect x={`${gap.spent}%`} y="-10" width="2" height="40" transform="translate(-1 0)" style={{ fill: hasGap ? "var(--ct-gap)" : "var(--ct-ink)" }} />

          {/* Bracket naming the gap */}
          {hasGap ? (
            <svg x={`${gap.built}%`} y="38" width={`${gap.points}%`} height="12" overflow="visible" className="ct-fade">
              <rect x="0" y="0" width="1.5" height="10" style={{ fill: "var(--ct-gap)" }} />
              <rect x="0" y="9" width="100%" height="1.5" style={{ fill: "var(--ct-gap)" }} />
              <rect x="100%" y="0" width="1.5" height="10" transform="translate(-1.5 0)" style={{ fill: "var(--ct-gap)" }} />
            </svg>
          ) : null}
        </svg>
      </div>

      {hasGap ? (
        <figcaption
          className="ct-fade -mt-5 text-center"
          style={{
            marginLeft: `min(${gap.built}%, calc(100% - 11rem))`,
            width: `${gap.points}%`,
            minWidth: "11rem",
          }}
        >
          <span className="block text-body font-semibold text-gap">{t.gap(n(gap.points))}</span>
          <span className="block text-meta text-ink-3">{t.gapNote}</span>
        </figcaption>
      ) : null}
    </figure>
  );
}
