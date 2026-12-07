import type { ComponentProps, ReactNode } from "react";
import Link from "next/link";

/**
 * Buttons, the details disclosure, "CityTrace noticed" and form fields.
 *
 * Buttons say exactly what happens ("Report a problem", "Send report"), and the
 * same action keeps the same words everywhere. Ink is the main colour: red is
 * kept for gaps and problems in the data, never for buttons.
 */

type Variant = "primary" | "secondary" | "quiet";
type Size = "md" | "lg";

export function buttonClass(variant: Variant = "primary", size: Size = "md"): string {
  const sizes: Record<Size, string> = {
    md: "min-h-11 px-5 text-ui",
    lg: "min-h-13 px-6 text-body",
  };
  const variants: Record<Variant, string> = {
    primary: "bg-ink text-paper hover:bg-ink-2",
    secondary: "border-2 border-ink text-ink hover:bg-paper-2",
    quiet: "px-0 text-ink underline decoration-1 underline-offset-4 hover:decoration-2",
  };
  const base =
    "inline-flex items-center justify-center gap-2 rounded-ctl font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50";
  return `${base} ${sizes[size]} ${variants[variant]}`;
}

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  children,
  className = "",
}: {
  href: string;
  variant?: Variant;
  size?: Size;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link href={href} className={`${buttonClass(variant, size)} ${className}`}>
      {children}
    </Link>
  );
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  ...rest
}: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button type={type} className={`${buttonClass(variant, size)} ${className}`} {...rest} />;
}

/**
 * Where record IDs, rule codes, coordinates and confidence scores live: closed
 * by default, one tap to open.
 */
export function Details({
  items,
  summary = "Details",
}: {
  items: Array<{ label: string; value: ReactNode }>;
  summary?: string;
}) {
  return (
    <details className="ct-details group border-t border-rule">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-ui font-semibold text-ink">
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className="transition-transform group-open:rotate-90">
          <path d="M3 1 L8 5 L3 9 Z" style={{ fill: "currentColor" }} />
        </svg>
        {summary}
      </summary>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 pb-4 text-ui">
        {items.map((item) => (
          <div key={item.label} className="contents">
            <dt className="text-ink-3">{item.label}</dt>
            <dd className="text-ink tabular-nums">{item.value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

const NOTICED_COPY = {
  en: {
    title: "CityTrace noticed",
    disclaimer: "This comes from the records. It is something to check, not an accusation.",
  },
  bn: {
    title: "CityTrace যা লক্ষ করেছে",
    disclaimer: "এটি রেকর্ড থেকে নেওয়া। এটি যাচাই করার বিষয়, কারও বিরুদ্ধে অভিযোগ নয়।",
  },
} as const;

/** An automatic finding, shown next to the record it is about. */
export function Noticed({
  children,
  lang = "en",
  source,
}: {
  children: ReactNode;
  lang?: "en" | "bn";
  /** Where to read the records behind it. */
  source?: { href: string; label: string };
}) {
  const t = NOTICED_COPY[lang];
  return (
    <aside className="border-l-4 border-gap py-1 pl-5">
      <p className="text-ui font-semibold text-gap">{t.title}</p>
      <div className="mt-1 text-body text-ink">{children}</div>
      <p className="mt-2 text-meta text-ink-3">
        {t.disclaimer}
        {source ? (
          <>
            {" "}
            <Link href={source.href} className="ct-link">
              {source.label}
            </Link>
          </>
        ) : null}
      </p>
    </aside>
  );
}

/** Plain public-service form field: a big label, an optional hint, and a clear error. */
export const inputClass =
  "block w-full min-h-13 rounded-ctl border-2 border-ink bg-surface px-4 text-[1.125rem] text-ink placeholder:text-ink-3 aria-[invalid=true]:border-gap";

export function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  /** The input itself; give it id={id} and aria-describedby={`${id}-hint ${id}-error`}. */
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-body font-semibold text-ink">
        {label}
      </label>
      {hint ? (
        <p id={`${id}-hint`} className="text-ui text-ink-2">
          {hint}
        </p>
      ) : null}
      {children}
      {error ? (
        <p id={`${id}-error`} className="flex items-center gap-2 text-ui font-semibold text-gap">
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <path d="M6 0.8 L11.4 11 H0.6 Z" style={{ fill: "currentColor" }} />
          </svg>
          {error}
        </p>
      ) : null}
    </div>
  );
}
