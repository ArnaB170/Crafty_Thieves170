import Link from "next/link";
import { Logo } from "@/components/ds";

/** What signing in lets you do, in plain words. */
const WHY = [
  {
    title: "Your reports keep your name",
    detail: "Every report shows who filed it, so it carries weight with the city.",
  },
  {
    title: "One person, one confirmation",
    detail: "When you confirm a problem is still there, it counts once and shows your name.",
  },
  {
    title: "Every change is on the record",
    detail: "When an official or a verifier changes a report, CityTrace records who did it and when.",
  },
] as const;

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="paper min-h-screen">
      <div className="mx-auto flex min-h-screen max-w-[1180px] flex-col px-5 py-6 sm:px-8 lg:px-12">
        <header className="flex items-center justify-between gap-3 border-b border-rule pb-5">
          <Logo />
          <Link href="/" className="ct-link text-[14px]">
            Back to CityTrace
          </Link>
        </header>

        <div className="my-auto grid grid-cols-1 items-start gap-12 py-12 lg:grid-cols-12 lg:gap-16">
          <section className="lg:col-span-5 lg:pt-4">
            <h2 className="font-display text-[clamp(2rem,1.5rem+1.8vw,2.75rem)] leading-[1.05] font-medium tracking-[-0.02em] text-ink">
              Reports with real names behind them.
            </h2>
            <p className="mt-4 max-w-[42ch] text-[1.0625rem] leading-relaxed text-ink-2">
              Sign in to report problems, confirm what others reported, and follow the places you care about.
              Looking around needs no account.
            </p>

            <ul className="mt-8 border-t border-ink">
              {WHY.map((item) => (
                <li key={item.title} className="border-b border-rule py-4">
                  <p className="text-[15px] font-semibold text-ink">{item.title}</p>
                  <p className="mt-1 text-[14px] leading-snug text-ink-2">{item.detail}</p>
                </li>
              ))}
            </ul>
          </section>

          <main className="lg:col-span-7">{children}</main>
        </div>

        <footer className="border-t border-rule pt-4 text-[13px] text-ink-3">
          Demo with made-up people and records. Passwords are stored as secure hashes.
        </footer>
      </div>
    </div>
  );
}
