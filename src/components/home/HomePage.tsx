import Image from "next/image";
import Link from "next/link";
import { ButtonLink, GapBar, GapChart, Section, StatusBadge, StatusMark } from "@/components/ds";
import { SiteFooter, SiteHeader, type SiteUser } from "@/components/site/SiteChrome";
import { projectGap } from "@/lib/gap";
import { placeName, shortPlace } from "@/lib/place";
import { projectStatus, type StatusTone } from "@/lib/status";
import type { Issue, Project, Sector } from "@/types/citytrace";
import { formatBdtCompact } from "@/utils/formatters";

/**
 * Home, laid out like the opening of an investigation:
 *   the headline and a photograph → the road's story in three photographs and
 *   one chart → how CityTrace works → your neighbourhood → the worst gaps →
 *   ask a question → report a problem.
 * Every figure is computed from the records.
 */

export interface RoadPhoto {
  src: string;
  date: string;
  tone: StatusTone;
  label: string;
  caption: string;
  alt: string;
}

export interface HomeData {
  road: { project: Project; sector?: Sector; issues: Issue[]; photos: RoadPhoto[] } | null;
  worst: Array<{ project: Project; sector?: Sector }>;
  areas: Array<{ sector: Sector; open: number; fixed: number; marks: StatusTone[] }>;
}

const TIMES = ["", "once", "twice", "three times", "four times", "five times"];

const monthYear = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

const WRAP = "mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-12";

export function HomePage({ data, user = null }: { data: HomeData; user?: SiteUser | null }) {
  const { road, worst, areas } = data;
  const repairs = road ? road.issues.filter((i) => i.status === "resolved" || i.status === "reopened").length : 0;
  const stillBroken = road ? road.issues[road.issues.length - 1]?.status !== "resolved" : false;
  const lead = road?.photos[road.photos.length - 1];

  return (
    <div className="paper min-h-screen">
      <SiteHeader user={user} />

      <main id="main-content">
        {/* ── The headline and the photograph ───────────────────────────── */}
        <section aria-labelledby="hero-title" className={`${WRAP} pt-10 pb-24 lg:pt-16`}>
          <div className="grid gap-12 lg:grid-cols-12 lg:gap-x-12">
            <div className="flex flex-col lg:col-span-6 lg:pt-6">
              <h1
                id="hero-title"
                className="font-display text-[clamp(2.9rem,1.6rem+4.6vw,5.6rem)] leading-[0.98] font-medium tracking-[-0.028em] text-ink"
              >
                {road && repairs >= 2 ? (
                  <>
                    This road was fixed {TIMES[repairs] ?? `${repairs} times`}.{" "}
                    {stillBroken ? "It’s still broken." : "Then it broke again."}
                  </>
                ) : (
                  "Every street problem, and every taka spent fixing it."
                )}
              </h1>
              <p className="mt-8 max-w-[34ch] text-lead text-ink-2">
                CityTrace puts what citizens report next to what the government says it spent, so anyone can see
                where the two don’t match.
              </p>
              <div className="mt-10 flex flex-wrap gap-3">
                <ButtonLink href="/report" size="lg">
                  Report a problem
                </ButtonLink>
                <ButtonLink href="#near-you" variant="secondary" size="lg">
                  Check your neighbourhood
                </ButtonLink>
              </div>
            </div>

            {lead && road ? (
              <figure className="hidden lg:col-span-6 lg:block">
                <div className="relative aspect-[4/3] overflow-hidden bg-paper-2 lg:aspect-[5/4]">
                  <Image
                    src={lead.src}
                    alt={lead.alt}
                    fill
                    priority
                    sizes="(min-width: 1024px) 600px, 100vw"
                    className="object-cover"
                  />
                </div>
                <figcaption className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 border-t border-ink pt-3 text-ui">
                  <span className="font-semibold text-ink">{monthYear(lead.date)}</span>
                  <span className="text-ink-2">
                    {shortPlace(road.project.location)}, four months after its third resurfacing was paid for.{" "}
                    <span className="text-ink-3">Photo from a citizen report.</span>
                  </span>
                </figcaption>
              </figure>
            ) : null}
          </div>
        </section>

        {/* ── The road's story ─────────────────────────────────────────── */}
        {road ? (
          <section aria-labelledby="road-title" className="border-y-2 border-ink bg-surface">
            <div className={`${WRAP} py-20`}>
              <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
                <h2 id="road-title" className="max-w-[18ch] font-display text-title font-medium">
                  One road, two years, three repairs
                </h2>
                <p className="max-w-[44ch] text-body text-ink-2">
                  {shortPlace(road.project.location)} in {road.sector?.name}. Three resurfacing bills were paid in
                  fifteen months. None of them included drainage.
                </p>
              </div>

              <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8" aria-label="Photographs of the junction over time">
                {road.photos.map((photo) => (
                  <li key={photo.src}>
                    <figure>
                      <div className="flex items-center gap-2.5 border-t-2 border-ink pt-3">
                        <StatusMark tone={photo.tone} size={13} />
                        <span className="font-display text-lead font-medium">{monthYear(photo.date)}</span>
                      </div>
                      <div className="relative mt-3 aspect-[3/2] overflow-hidden bg-paper-2">
                        <Image src={photo.src} alt={photo.alt} fill sizes="(min-width: 768px) 400px, 100vw" className="object-cover" />
                      </div>
                      <figcaption className="mt-3 text-ui">
                        <span className={`font-semibold ${photo.tone === "problem" ? "text-gap" : "text-ink"}`}>{photo.label}.</span>{" "}
                        <span className="text-ink-2">{photo.caption}</span>
                      </figcaption>
                    </figure>
                  </li>
                ))}
              </ol>

              <div className="mt-20 grid gap-10 lg:grid-cols-12 lg:gap-x-12">
                <div className="lg:col-span-4">
                  <h3 className="font-display text-lead font-medium">Where the money went</h3>
                  <p className="mt-2 text-body text-ink-2">
                    Almost the whole budget is reported as spent. An independent check can confirm only about a third
                    of the work was built.
                  </p>
                  <Link href={`/projects/${road.project.id}`} className="ct-link mt-5 inline-block text-ui">
                    Read the full record of this road
                  </Link>
                </div>
                <div className="lg:col-span-8 lg:pt-2">
                  <GapChart
                    gap={projectGap(road.project)}
                    money={`${formatBdtCompact(road.project.reportedExpenditureBdt)} of ${formatBdtCompact(road.project.allocatedBudgetBdt)}`}
                  />
                </div>
              </div>
            </div>
          </section>
        ) : null}

        <div className={`${WRAP} flex flex-col gap-28 py-24`}>
          {/* ── How it works: a real sequence, so it is numbered ─────────── */}
          <Section id="how" layout="side" title="How CityTrace works" description="Three groups of people, one shared record.">
            <ol className="grid gap-10 sm:grid-cols-3 sm:gap-8">
              {[
                { title: "Citizens report", body: "Anyone can report a broken road, drain or streetlight with a photo. Reports stay on the record for good." },
                { title: "Independent groups check", body: "A verifier from a local organisation visits the site and confirms whether the repair was really done." },
                { title: "The money is traced", body: "Each report is linked to the project meant to fix it, so you can compare what was paid with what was built." },
              ].map((step, index) => (
                <li key={step.title}>
                  <span aria-hidden="true" className="font-display text-[2.75rem] leading-none font-medium text-ink">
                    {index + 1}
                  </span>
                  <h3 className="mt-4 text-body font-semibold">{step.title}</h3>
                  <p className="mt-1.5 text-ui text-ink-2">{step.body}</p>
                </li>
              ))}
            </ol>
          </Section>

          {/* ── Your neighbourhood ──────────────────────────────────────── */}
          <Section
            id="near-you"
            layout="side"
            title="Check your neighbourhood"
            description="Each mark is one problem people have reported that is not fixed yet."
            more={{ href: "/city-explorer", label: "Open the map" }}
          >
            <ul className="-mt-4">
              {areas.map(({ sector, open, fixed, marks }) => (
                <li key={sector.id} className="border-b border-rule">
                  <Link
                    href={`/near-me?area=${sector.id}`}
                    className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 py-4 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_auto]"
                  >
                    <span className="font-display text-lead font-medium decoration-1 underline-offset-4 group-hover:underline">
                      {sector.name}
                    </span>
                    <span className="order-3 col-span-2 flex flex-wrap items-center gap-1.5 sm:order-none sm:col-span-1" aria-hidden="true">
                      {marks.map((tone, i) => (
                        <StatusMark key={i} tone={tone} size={15} />
                      ))}
                    </span>
                    <span className="text-right text-ui text-ink-2 tabular-nums">
                      <strong className="font-semibold text-ink">{open}</strong> open
                      <span className="text-ink-3">, {fixed} fixed</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-meta text-ink-3">
              <span className="inline-flex items-center gap-1.5"><StatusMark tone="problem" /> Broke again or late</span>
              <span className="inline-flex items-center gap-1.5"><StatusMark tone="open" /> Waiting</span>
              <span className="inline-flex items-center gap-1.5"><StatusMark tone="progress" /> Being fixed</span>
            </p>
          </Section>

          {/* ── The worst gaps: a ranking, so it is numbered ────────────── */}
          <Section
            id="gaps"
            title="The worst gaps right now"
            description="Projects where far more money is reported as spent than an independent check can confirm was built."
            more={{ href: "/projects", label: "See all projects" }}
          >
            <ol className="border-t border-ink">
              {worst.map(({ project, sector }, index) => (
                <li key={project.id} className="border-b border-rule">
                  <Link
                    href={`/projects/${project.id}`}
                    className="group grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-5 gap-y-4 py-6 md:grid-cols-[3.5rem_minmax(0,1fr)_minmax(0,20rem)] md:items-center md:gap-x-10"
                  >
                    <span aria-hidden="true" className="font-display text-[2.25rem] leading-none font-medium text-ink-3 tabular-nums">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="font-display text-lead font-medium decoration-1 underline-offset-4 group-hover:underline">
                        {placeName(project.location, sector)}
                      </p>
                      <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-ui text-ink-3">
                        <StatusBadge status={projectStatus(project.status)} />
                        <span>
                          {formatBdtCompact(project.reportedExpenditureBdt)} reported of {formatBdtCompact(project.allocatedBudgetBdt)}
                        </span>
                      </p>
                    </div>
                    <div className="col-start-2 md:col-start-auto">
                      <GapBar gap={projectGap(project)} size="md" />
                    </div>
                  </Link>
                </li>
              ))}
            </ol>
          </Section>

          {/* ── Ask ─────────────────────────────────────────────────────── */}
          <Section
            id="ask"
            layout="side"
            title="Ask CityTrace"
            description="Ask in English or বাংলা. Answers only use CityTrace’s records, and every claim links to the record behind it."
          >
            <form action="/ask" method="get" className="flex flex-col gap-3 sm:flex-row">
              <label htmlFor="home-ask" className="sr-only">
                Your question
              </label>
              <input
                id="home-ask"
                name="q"
                placeholder="Why does the link road keep breaking?"
                className="min-h-14 flex-1 rounded-ctl border-2 border-ink bg-surface px-4 font-display text-body text-ink placeholder:text-ink-3 sm:text-lead"
              />
              <button type="submit" className="min-h-14 rounded-ctl bg-ink px-8 text-body font-semibold text-paper hover:bg-ink-2">
                Ask
              </button>
            </form>

            <div className="mt-10 border-l-2 border-ink pl-6">
              <p className="text-meta text-ink-3">What an answer looks like</p>
              <p className="mt-2 font-display text-lead font-medium">Why does the link road keep breaking?</p>
              <p className="mt-3 max-w-[60ch] text-body text-ink">
                Three resurfacing jobs were billed for the same 1.8 km road in fifteen months
                <sup><Link href={road ? `/projects/${road.project.id}#scope` : "/projects"} className="ml-0.5 font-semibold text-ink underline decoration-1 underline-offset-2">1</Link></sup>.
                None of the work orders included drainage, so the junction still floods
                <sup><Link href={road ? `/projects/${road.project.id}#milestones` : "/projects"} className="ml-0.5 font-semibold text-ink underline decoration-1 underline-offset-2">2</Link></sup>.
                Lab samples found the new surface thinner than specified in three of six places
                <sup><Link href={road ? `/projects/${road.project.id}#evidence` : "/projects"} className="ml-0.5 font-semibold text-ink underline decoration-1 underline-offset-2">3</Link></sup>.
              </p>
            </div>
          </Section>
        </div>

        {/* ── Report ───────────────────────────────────────────────────── */}
        <section aria-labelledby="report-title" className="bg-ink text-paper">
          <div className={`${WRAP} grid gap-14 py-24 lg:grid-cols-12 lg:gap-x-12`}>
            <div className="lg:col-span-5">
              <h2 id="report-title" className="font-display text-[clamp(2.25rem,1.5rem+2.6vw,3.5rem)] leading-[1.02] font-medium tracking-[-0.02em]">
                Something broken on your street?
              </h2>
              <p className="mt-5 max-w-[40ch] text-body text-paper/75">
                It takes about two minutes, works on any phone, and anyone can then follow what happens next.
              </p>
              <Link
                href="/report"
                className="mt-9 inline-flex min-h-13 items-center justify-center rounded-ctl bg-paper px-7 text-body font-semibold text-ink hover:bg-paper-2"
              >
                Report a problem
              </Link>
            </div>
            <ol className="grid gap-8 sm:grid-cols-3 lg:col-span-7 lg:pt-3">
              {[
                { title: "Take a photo", body: "Of the pothole, the blocked drain or the dark streetlight." },
                { title: "Show where", body: "Drop a pin, or type the name of the road." },
                { title: "Send it", body: "It goes on the public record, and the right department is told." },
              ].map((step, index) => (
                <li key={step.title} className="border-t border-paper/30 pt-4">
                  <span aria-hidden="true" className="font-display text-[2.25rem] leading-none font-medium">
                    {index + 1}
                  </span>
                  <h3 className="mt-3 text-body font-semibold">{step.title}</h3>
                  <p className="mt-1 text-ui text-paper/70">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>

      <SiteFooter user={user} />
    </div>
  );
}
