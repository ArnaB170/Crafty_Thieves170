import type { ReactNode } from "react";

interface PanelProps {
  children: ReactNode;
  className?: string;
  /** The panel that matters most on the page: a heavy ink rule on top. */
  glow?: boolean;
  /** Shaded surface for content nested inside another panel. */
  quiet?: boolean;
}

/** A plain white surface with a thin rule. No shadows, small corners. */
export function Panel({ children, className = "", glow = false, quiet = false }: PanelProps) {
  const surface = quiet ? "ct-surface-inset rounded-card" : glow ? "ct-surface-elevated rounded-card" : "ct-surface rounded-card";
  return <div className={[surface, className].filter(Boolean).join(" ")}>{children}</div>;
}

interface PanelHeaderProps {
  title: string;
  description?: string;
  /** Kept for older callers; the design system does not draw icons in headings. */
  icon?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

/** A panel's heading: serif title, one plain sentence under it. */
export function PanelHeader({ title, description, actions, className = "" }: PanelHeaderProps) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        <h3 className="font-display text-[1.3125rem] leading-snug font-medium tracking-[-0.01em] text-ink">{title}</h3>
        {description ? <p className="mt-1 max-w-[62ch] text-[14px] leading-relaxed text-ink-2">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** Small label for grouping rows inside a panel. */
export function SectionLabel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`text-[13px] font-semibold text-ink-2 ${className}`}>{children}</p>;
}
