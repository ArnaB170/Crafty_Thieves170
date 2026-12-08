import type { ReactNode } from "react";
import { DemoBadge } from "./Badge";

interface PageHeaderProps {
  /** Kept for older callers. Not shown: the design system has no labels above headlines. */
  eyebrow?: string;
  title: string;
  description: string;
  actions?: ReactNode;
  /** Show the simulated-data marker. Defaults to false. */
  showDemoBadge?: boolean;
  /** Heading level. Use "h2" when another h1 already leads the page. Defaults to "h1". */
  headingLevel?: "h1" | "h2";
}

/** A page's headline in the serif, with one or two plain sentences under it. */
export function PageHeader({ title, description, actions, showDemoBadge = false, headingLevel = "h1" }: PageHeaderProps) {
  const Heading = headingLevel;
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5 border-b border-rule pb-6">
      <div className="min-w-0">
        <Heading className="font-display text-[clamp(2rem,1.4rem+2vw,3rem)] leading-[1.05] font-medium tracking-[-0.02em] text-ink">
          {title}
        </Heading>
        <p className="mt-3 max-w-[60ch] text-[1.0625rem] leading-relaxed text-ink-2">{description}</p>
        {showDemoBadge ? <DemoBadge className="mt-3" /> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2.5">{actions}</div> : null}
    </div>
  );
}
