import type { ReactNode } from "react";
import Link from "next/link";

/**
 * Page structure for the design system: a page title, sections, and list rows.
 * Sections are separated by a heavy rule and a serif heading, not by cards.
 */

export function PageTitle({
  title,
  standfirst,
  actions,
  children,
}: {
  title: ReactNode;
  /** One or two sentences under the headline, saying what this page is for. */
  standfirst?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="pb-10">
      <h1 className="max-w-[20ch] font-display text-display font-medium text-ink">{title}</h1>
      {standfirst ? <p className="ct-measure mt-5 text-lead text-ink-2">{standfirst}</p> : null}
      {actions ? <div className="mt-7 flex flex-wrap items-center gap-3">{actions}</div> : null}
      {children}
    </header>
  );
}

export function Section({
  id,
  title,
  description,
  more,
  children,
  className = "",
  layout = "stack",
}: {
  id: string;
  title: ReactNode;
  description?: ReactNode;
  /** A link to the full list, shown at the right of the heading. */
  more?: { href: string; label: string };
  children: ReactNode;
  className?: string;
  /**
   * "side": on wide screens the heading sits in a left column and the content
   * runs beside it, as in a long-form investigation. "stack": heading above.
   */
  layout?: "stack" | "side";
}) {
  const headingId = `${id}-title`;
  if (layout === "side") {
    return (
      <section id={id} aria-labelledby={headingId} className={`scroll-mt-24 border-t-2 border-ink pt-5 ${className}`}>
        <div className="grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
          <div className="lg:sticky lg:top-8 lg:self-start">
            <h2 id={headingId} className="font-display text-title font-medium text-ink">
              {title}
            </h2>
            {description ? <p className="mt-3 max-w-[38ch] text-body text-ink-2">{description}</p> : null}
            {more ? (
              <Link href={more.href} className="ct-link mt-4 inline-block text-ui">
                {more.label}
              </Link>
            ) : null}
          </div>
          <div className="min-w-0">{children}</div>
        </div>
      </section>
    );
  }
  return (
    <section id={id} aria-labelledby={headingId} className={`scroll-mt-24 border-t-2 border-ink pt-5 ${className}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 id={headingId} className="font-display text-title font-medium text-ink">
          {title}
        </h2>
        {more ? (
          <Link href={more.href} className="ct-link text-ui">
            {more.label}
          </Link>
        ) : null}
      </div>
      {description ? <p className="ct-measure mt-2 text-body text-ink-2">{description}</p> : null}
      <div className="mt-6">{children}</div>
    </section>
  );
}

/** A list of rows divided by hairlines. Pair with ListRow. */
export function RowList({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <ul aria-label={label} className="border-t border-rule">
      {children}
    </ul>
  );
}

/**
 * One record in a list: a title, at most two badges, one meta line, and an
 * optional figure on the right (usually a small gap bar). The whole row is
 * the link. IDs and codes do not belong here: put them on the detail page.
 */
export function ListRow({
  href,
  title,
  badges = [],
  meta,
  aside,
}: {
  href: string;
  title: ReactNode;
  badges?: ReactNode[];
  meta?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <li className="border-b border-rule">
      <Link
        href={href}
        className="group grid gap-x-10 gap-y-3 py-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] sm:items-center"
      >
        <div className="min-w-0">
          {badges.length > 0 ? (
            <div className="mb-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">{badges.slice(0, 2)}</div>
          ) : null}
          <p className="text-body font-semibold text-ink decoration-1 underline-offset-4 group-hover:underline">
            {title}
          </p>
          {meta ? <p className="mt-1 text-ui text-ink-3">{meta}</p> : null}
        </div>
        {aside ? <div className="min-w-0">{aside}</div> : null}
      </Link>
    </li>
  );
}
