import Link from "next/link";
import { ButtonLink, Logo } from "@/components/ds";
import { ROLE_COPY, roleHome } from "@/lib/role-home";
import type { UserRole } from "@/types/citytrace";

/**
 * The public site's header and footer: simple top navigation, one sign-in
 * entry, a global language switch and a small demo note. (The sidebar layout
 * is only for signed-in workspaces.)
 */

const NAV = [
  { href: "/near-me", label: "Near me" },
  { href: "/projects", label: "Projects" },
  { href: "/ask", label: "Ask CityTrace" },
];

export interface SiteUser {
  role: UserRole;
  name: string;
}

export function SiteHeader({
  current,
  lang = "en",
  user = null,
  showLanguage = false,
}: {
  current?: string;
  lang?: "en" | "bn";
  /** The signed-in person, if any: shows their workspace instead of "Sign in". */
  user?: SiteUser | null;
  /** The English/বাংলা switch. Off until the public pages are translated (redesign phase 4). */
  showLanguage?: boolean;
}) {
  const account = user
    ? { href: roleHome(user.role), label: ROLE_COPY[user.role]?.homeLabel ?? "My workspace" }
    : { href: "/login", label: "Sign in" };
  return (
    <header>
      <div className="border-b border-rule">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-2 text-meta text-ink-2 sm:px-8 lg:px-12">
          <p>Demo with made-up records. Nothing here is an official government record.</p>
          {user ? null : (
            <Link href="/login" className="font-semibold text-ink underline decoration-1 underline-offset-4">
              Try it as a citizen, verifier or official
            </Link>
          )}
        </div>
      </div>

      <div className="mx-auto flex max-w-[1280px] items-center gap-10 px-5 py-5 sm:px-8 lg:px-12">
        <Logo />

        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex items-center gap-8 text-ui font-semibold">
            {NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={current === item.href ? "page" : undefined}
                  className="py-2 text-ink decoration-2 underline-offset-[7px] hover:underline aria-[current=page]:underline"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-6">
          {showLanguage ? (
          <div role="group" aria-label="Language" className="hidden items-center text-ui sm:flex">
            <Link
              href="?lang=en"
              aria-current={lang === "en" ? "true" : undefined}
              className="px-1.5 text-ink-3 aria-[current=true]:font-semibold aria-[current=true]:text-ink"
            >
              EN
            </Link>
            <span aria-hidden="true" className="text-rule">/</span>
            <Link
              href="?lang=bn"
              lang="bn"
              aria-current={lang === "bn" ? "true" : undefined}
              className="px-1.5 text-ink-3 aria-[current=true]:font-semibold aria-[current=true]:text-ink"
            >
              বাংলা
            </Link>
          </div>
          ) : null}
          <Link href={account.href} className="hidden text-ui font-semibold text-ink hover:underline sm:inline">
            {account.label}
          </Link>
          {/* Small screens get this button in the menu and in the page itself */}
          <span className="hidden sm:block">
            <ButtonLink href="/report" className="whitespace-nowrap">
              Report a problem
            </ButtonLink>
          </span>

          {/* Small screens: one menu, no script needed */}
          <details className="ct-details relative lg:hidden">
            <summary className="flex min-h-11 cursor-pointer items-center rounded-ctl border-2 border-ink px-4 text-ui font-semibold">
              Menu
            </summary>
            <div className="absolute right-0 z-20 mt-2 w-64 border-2 border-ink bg-paper p-2 shadow-[6px_6px_0_var(--ct-ink)]">
              <ul className="flex flex-col text-body font-semibold">
                {[...NAV, { href: "/report", label: "Report a problem" }, account].map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="block px-3 py-3 hover:bg-paper-2">
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
              {showLanguage ? (
                <div className="mt-1 flex gap-4 border-t border-rule px-3 pt-3 pb-1 text-ui">
                  <Link href="?lang=en" className="font-semibold">English</Link>
                  <Link href="?lang=bn" lang="bn">বাংলা</Link>
                </div>
              ) : null}
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({ user = null }: { user?: SiteUser | null } = {}) {
  const account = user ? { href: roleHome(user.role), label: ROLE_COPY[user.role]?.homeLabel ?? "My workspace" } : { href: "/login", label: "Sign in" };
  return (
    <footer className="border-t border-paper/15 bg-ink text-paper">
      <div className="mx-auto grid max-w-[1280px] gap-10 px-5 py-14 sm:px-8 md:grid-cols-[minmax(0,1fr)_auto] lg:px-12">
        <div>
          <Logo inverse />
          <p className="ct-measure mt-4 text-ui text-paper/70">
            A public record of street problems and the money spent fixing them. This is a prototype: every
            project, budget, authority and person shown is made up.
          </p>
        </div>
        <ul className="flex flex-col gap-2.5 text-ui md:items-end">
          <li><Link href="/about" className="ct-link">How CityTrace works</Link></li>
          <li><Link href="/about#ai" className="ct-link">How we use AI</Link></li>
          <li><Link href={account.href} className="ct-link">{account.label}</Link></li>
        </ul>
      </div>
    </footer>
  );
}
