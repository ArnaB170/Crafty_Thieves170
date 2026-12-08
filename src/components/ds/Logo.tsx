import Link from "next/link";

/**
 * The CityTrace mark is a tiny gap bar: a block of ink (what was built) and a
 * hatched block (what was paid for but not proven). It is the product's whole
 * idea at 20 pixels.
 */
export function LogoMark({ size = 22, inverse = false }: { size?: number; inverse?: boolean }) {
  const ink = inverse ? "var(--ct-paper)" : "var(--ct-ink)";
  return (
    <svg width={size * 1.45} height={size} viewBox="0 0 29 20" aria-hidden="true" focusable="false">
      <defs>
        <pattern id={inverse ? "ct-logo-hatch-inv" : "ct-logo-hatch"} width="3.2" height="3.2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="1.5" height="3.2" style={{ fill: "var(--ct-gap)" }} />
        </pattern>
      </defs>
      <rect x="0" y="3" width="11" height="14" style={{ fill: ink }} />
      <rect x="11" y="3" width="15" height="14" fill={`url(#${inverse ? "ct-logo-hatch-inv" : "ct-logo-hatch"})`} />
      <rect x="25.5" y="0" width="2.2" height="20" style={{ fill: "var(--ct-gap)" }} />
    </svg>
  );
}

export function Logo({ inverse = false, href = "/" }: { inverse?: boolean; href?: string }) {
  return (
    <Link href={href} className={`inline-flex items-center gap-2.5 ${inverse ? "text-paper" : "text-ink"}`} aria-label="CityTrace home">
      <LogoMark inverse={inverse} />
      <span className="font-display text-[1.6rem] leading-none font-semibold tracking-[-0.02em]">CityTrace</span>
    </Link>
  );
}
