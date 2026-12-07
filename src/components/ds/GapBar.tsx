import { useId } from "react";
import { gapOf, type Gap } from "@/lib/gap";
import { num } from "@/lib/citizen-copy";
import type { Language } from "@/lib/bangla";

/**
 * The CityTrace gap bar: the signature of the whole product.
 *
 * One track, read left to right like the money itself:
 *   solid ink     work an independent check confirmed was built
 *   red hatching  money reported as spent that nothing has proven yet (the gap)
 *   empty         budget not reported as spent
 *
 * Labels sit under the segments in the same order (built, gap, spent), so the
 * picture and the words always line up. Three sizes:
 *   lg  home page and project page: big serif numbers and a full sentence
 *   md  project lists
 *   sm  map popups and tight spaces
 */

const COPY: Record<
  Language,
  {
    built: string;
    spent: string;
    builtShort: string;
    spentShort: string;
    gap: (n: string) => string;
    noGap: string;
    /** The lg caption: before + bold gap + after (word order differs by language). */
    before: string;
    after: string;
    noGapSentence: string;
    summary: (spent: string, built: string, gap: string) => string;
  }
> = {
  en: {
    built: "verified as built",
    spent: "reported as spent",
    builtShort: "built",
    spentShort: "spent",
    gap: (n) => `${n}-point gap`,
    noGap: "No gap",
    before: "A ",
    after: " between what was reported and what can be proven.",
    noGapSentence: "The work that is verified keeps up with the money reported.",
    summary: (s, b, g) => `${s}% of the budget is reported as spent. ${b}% of the work is verified as built. The gap is ${g} points.`,
  },
  bn: {
    built: "কাজ যাচাই করে নিশ্চিত",
    spent: "খরচ দেখানো হয়েছে",
    builtShort: "নিশ্চিত কাজ",
    spentShort: "খরচ",
    gap: (n) => `${n} পয়েন্টের ফাঁক`,
    noGap: "কোনো ফাঁক নেই",
    before: "যা খরচ দেখানো হয়েছে আর যা প্রমাণ করা যায়, তার মধ্যে ",
    after: "।",
    noGapSentence: "যাচাই করা কাজ দেখানো খরচের সমান।",
    summary: (s, b, g) => `বাজেটের ${s}% খরচ দেখানো হয়েছে। কাজের ${b}% যাচাই করে নিশ্চিত। ফাঁক ${g} পয়েন্ট।`,
  },
};

const HEIGHT = { lg: 18, md: 12, sm: 8 } as const;

export function GapBar({
  spent,
  built,
  gap,
  size = "md",
  lang = "en",
  className = "",
}: {
  /** Reported as spent, % of budget. Ignored when `gap` is given. */
  spent?: number;
  /** Verified as built, % of work. Ignored when `gap` is given. */
  built?: number;
  /** Precomputed gap (see projectGap). */
  gap?: Gap;
  size?: "lg" | "md" | "sm";
  lang?: Language;
  className?: string;
}) {
  const g = gap ?? gapOf(spent ?? 0, built ?? 0);
  const t = COPY[lang];
  const n = (value: number) => num(value, lang);
  const pattern = `gap-hatch-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const h = HEIGHT[size];
  const hasGap = g.points > 0;

  const bar = (
    <svg width="100%" height={h + 6} aria-hidden="true" focusable="false" className="block overflow-visible">
      <defs>
        <pattern
          id={pattern}
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="6" height="6" style={{ fill: "var(--ct-gap-soft)" }} />
          <rect width="2.5" height="6" style={{ fill: "var(--ct-gap)" }} />
        </pattern>
      </defs>
      {/* Whole budget */}
      <rect x="0" y="0" width="100%" height={h} style={{ fill: "var(--ct-paper-2)" }} />
      {/* Verified as built */}
      <rect x="0" y="0" width={`${g.built}%`} height={h} style={{ fill: "var(--ct-ink)" }} />
      {/* Reported but not proven */}
      {hasGap ? (
        <rect x={`${g.built}%`} y="0" width={`${g.points}%`} height={h} fill={`url(#${pattern})`} />
      ) : null}
      {/* A tick where the reported spending ends */}
      <rect
        x={`${g.spent}%`}
        y="0"
        width="2"
        height={h + 6}
        transform="translate(-1 0)"
        style={{ fill: hasGap ? "var(--ct-gap)" : "var(--ct-ink)" }}
      />
    </svg>
  );

  if (size === "sm") {
    return (
      <div className={className}>
        {bar}
        <p className="mt-1 text-meta">
          {hasGap ? (
            <strong className="font-semibold text-gap">{t.gap(n(g.points))}</strong>
          ) : (
            <strong className="font-semibold text-st-fixed">{t.noGap}</strong>
          )}
          <span className="text-ink-3">
            {" "}
            ({n(g.spent)}% {t.spentShort}, {n(g.built)}% {t.builtShort})
          </span>
        </p>
      </div>
    );
  }

  if (size === "md") {
    return (
      <div className={className}>
        <p className="sr-only">{t.summary(n(g.spent), n(g.built), n(g.points))}</p>
        <div aria-hidden="true">
          {bar}
          <div className="mt-1.5 flex items-baseline justify-between gap-3 text-meta">
            <span className="text-ink-2">
              <strong className="font-semibold text-ink">{n(g.built)}%</strong> {t.builtShort}
            </span>
            {hasGap ? (
              <strong className="font-semibold text-gap">{t.gap(n(g.points))}</strong>
            ) : (
              <strong className="font-semibold text-st-fixed">{t.noGap}</strong>
            )}
            <span className="text-ink-2">
              <strong className="font-semibold text-ink">{n(g.spent)}%</strong> {t.spentShort}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // lg
  return (
    <figure className={className}>
      <p className="sr-only">{t.summary(n(g.spent), n(g.built), n(g.points))}</p>
      <div aria-hidden="true">
        <div className="mb-3 flex items-end justify-between gap-6">
          <p className="text-ui text-ink-2">
            <span className="block font-display text-title font-medium text-ink tabular-nums">
              {n(g.built)}%
            </span>
            {t.built}
          </p>
          <p className="text-right text-ui text-ink-2">
            <span
              className={`block font-display text-title font-medium tabular-nums ${hasGap ? "text-gap" : "text-ink"}`}
            >
              {n(g.spent)}%
            </span>
            {t.spent}
          </p>
        </div>
        {bar}
      </div>
      <figcaption className={`mt-3 text-body ${hasGap ? "text-gap" : "text-st-fixed"}`}>
        {hasGap ? (
          <span className="text-ink-2">
            {t.before}
            <strong className="font-semibold text-gap">{t.gap(n(g.points))}</strong>
            {t.after}
          </span>
        ) : (
          t.noGapSentence
        )}
      </figcaption>
    </figure>
  );
}
