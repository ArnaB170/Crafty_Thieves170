import type { Metadata } from "next";
import Link from "next/link";
import {
  ButtonLink,
  Button,
  Details,
  Field,
  GapBar,
  ListRow,
  Noticed,
  PageTitle,
  RowList,
  Section,
  StatusBadge,
  inputClass,
} from "@/components/ds";
import { PROJECTS, SECTORS } from "@/data";
import { byWidestGap, projectGap } from "@/lib/gap";
import { placeName, shortPlace } from "@/lib/place";
import { issueStatus, overdueStatus, projectStatus } from "@/lib/status";
import type { IssueStatus } from "@/types/citytrace";
import { formatBdtCompact } from "@/utils/formatters";

export const metadata: Metadata = {
  title: "Style sheet · CityTrace",
  robots: { index: false, follow: false },
};

/**
 * The CityTrace design system on one page, built from the real components and
 * the real records. For the team, not for visitors: it is not in the menu.
 */

const COLOURS: Array<{ name: string; token: string; hex: string; use: string; dark?: boolean }> = [
  { name: "Paper", token: "--ct-paper", hex: "#F7F5F0", use: "Background of public pages" },
  { name: "Paper, shaded", token: "--ct-paper-2", hex: "#ECE8DF", use: "Empty part of bars, hover" },
  { name: "White", token: "--ct-surface", hex: "#FFFFFF", use: "Forms and role workspaces" },
  { name: "Ink", token: "--ct-ink", hex: "#15140F", use: "Text, verified work, main buttons", dark: true },
  { name: "Ink, second", token: "--ct-ink-2", hex: "#4F4B42", use: "Supporting text", dark: true },
  { name: "Ink, third", token: "--ct-ink-3", hex: "#6B665C", use: "Dates and small print", dark: true },
  { name: "Rule", token: "--ct-rule", hex: "#D8D2C4", use: "Lines between rows" },
  { name: "Gap red", token: "--ct-gap", hex: "#A3141C", use: "The gap, problems, lateness. Nothing else.", dark: true },
];

const SIZES: Array<{ token: string; use: string; className: string; sample: string }> = [
  { token: "display", use: "Page headline", className: "font-display text-display font-medium", sample: "This road was fixed three times." },
  { token: "title", use: "Section heading", className: "font-display text-title font-medium", sample: "The worst gaps right now" },
  { token: "lead", use: "Standfirst under a headline", className: "text-lead text-ink-2", sample: "Where the money was reported as spent, and what was really built." },
  { token: "body", use: "Reading text, list titles", className: "text-body", sample: "Three resurfacing bills were paid for this road in fifteen months." },
  { token: "ui", use: "Buttons, labels, meta lines", className: "text-ui", sample: "Report a problem" },
  { token: "meta", use: "Small print, dates", className: "text-meta text-ink-3", sample: "Reported 2 June 2023" },
];

const ISSUE_STATUSES: IssueStatus[] = [
  "reported",
  "under_review",
  "in_progress",
  "awaiting_verification",
  "resolved",
  "reopened",
];

export default function StyleSheetPage() {
  const sectorById = new Map(SECTORS.map((sector) => [sector.id, sector]));
  const road = PROJECTS.find((project) => project.id === "P-R01") ?? PROJECTS[0];
  const worst = byWidestGap(PROJECTS).slice(0, 4);
  const noGap = PROJECTS.find((project) => projectGap(project).points === 0);

  return (
    <div className="paper min-h-screen">
      <div className="mx-auto max-w-[1180px] px-5 pt-10 pb-24 sm:px-8 lg:px-12">
        <p className="mb-14 font-display text-[1.5rem] font-semibold tracking-[-0.01em]">CityTrace</p>

        <PageTitle
          title="Style sheet"
          standfirst="Every piece CityTrace is built from, shown with real records. Public pages read like an investigation in a newspaper. Forms and workspaces are plain and easy to use."
        />

        <div className="flex flex-col gap-20">
          <Section
            id="gap"
            title="The gap bar"
            description="The signature of CityTrace. Solid ink is work an independent check confirmed was built. Red hatching is money reported as spent that nothing has proven yet. The empty rest is budget not spent."
          >
            <div className="grid gap-14 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-20">
              <div>
                <p className="mb-4 text-ui font-semibold">Large: home page and project page</p>
                <p className="mb-5 font-display text-lead font-medium">{shortPlace(road.location)}</p>
                <GapBar gap={projectGap(road)} size="lg" />
              </div>
              <div className="flex flex-col gap-10">
                <div>
                  <p className="mb-3 text-ui font-semibold">Medium: project lists</p>
                  <GapBar gap={projectGap(road)} size="md" />
                </div>
                <div className="max-w-[18rem]">
                  <p className="mb-3 text-ui font-semibold">Small: map popups</p>
                  <GapBar gap={projectGap(road)} size="sm" />
                </div>
                {noGap ? (
                  <div>
                    <p className="mb-3 text-ui font-semibold">When the work keeps up with the money</p>
                    <GapBar gap={projectGap(noGap)} size="md" />
                  </div>
                ) : null}
              </div>
            </div>
            <div className="mt-14 max-w-[36rem]">
              <p className="mb-4 text-ui font-semibold">In Bangla</p>
              <GapBar gap={projectGap(road)} size="lg" lang="bn" />
            </div>
          </Section>

          <Section
            id="list"
            title="The worst gaps right now"
            description="How a list of records looks. A card is only used for something you can click into; here the whole row is the link. At most two badges per row. Codes and IDs live on the detail page."
            more={{ href: "/public-projects", label: "See all projects" }}
          >
            <RowList label="Projects with the widest gap">
              {worst.map((project) => {
                const sector = sectorById.get(project.sectorId);
                return (
                  <ListRow
                    key={project.id}
                    href={`/public-projects/${project.id}`}
                    title={placeName(project.location, sector)}
                    badges={[<StatusBadge key="s" status={projectStatus(project.status)} />]}
                    meta={`${formatBdtCompact(project.reportedExpenditureBdt)} reported of ${formatBdtCompact(project.allocatedBudgetBdt)}`}
                    aside={<GapBar gap={projectGap(project)} size="md" />}
                  />
                );
              })}
            </RowList>
          </Section>

          <div className="grid gap-20 lg:grid-cols-2">
            <Section
              id="status"
              title="Status"
              description="Five tones, each with one colour and one shape, used the same way everywhere, including the map and charts."
            >
              <ul className="flex flex-col gap-3">
                {ISSUE_STATUSES.map((status) => (
                  <li key={status} className="flex items-baseline justify-between gap-6 border-b border-rule pb-3">
                    <StatusBadge status={issueStatus(status)} />
                    <span className="text-meta text-ink-3">{issueStatus(status, "bn").label}</span>
                  </li>
                ))}
                <li className="flex items-baseline justify-between gap-6 border-b border-rule pb-3">
                  <StatusBadge status={overdueStatus()} />
                  <span className="text-meta text-ink-3">{overdueStatus("bn").label}</span>
                </li>
                <li className="flex items-baseline justify-between gap-6 border-b border-rule pb-3">
                  <StatusBadge status={projectStatus("planned")} />
                  <span className="text-meta text-ink-3">{projectStatus("planned", "bn").label}</span>
                </li>
              </ul>
            </Section>

            <Section
              id="noticed"
              title="CityTrace noticed"
              description="Automatic findings sit next to the record they are about, in plain words, with the disclaimer every time."
            >
              <Noticed source={{ href: `/public-projects/${road.id}`, label: "See the records" }}>
                Three resurfacing bills were paid for this road in 15 months. It broke again after each one.
              </Noticed>
              <div className="mt-10">
                <Details
                  items={[
                    { label: "Project", value: "R01" },
                    { label: "Rule", value: "Repeat work on the same spot" },
                    { label: "Records used", value: "3 work orders, 5 citizen reports" },
                  ]}
                />
              </div>
            </Section>
          </div>

          <Section id="buttons" title="Buttons and links" description="Ink, never red. The words say exactly what happens.">
            <div className="flex flex-wrap items-center gap-4">
              <ButtonLink href="/civic-issues/report" size="lg">
                Report a problem
              </ButtonLink>
              <ButtonLink href="/public-projects" variant="secondary" size="lg">
                See all projects
              </ButtonLink>
              <Button>Send report</Button>
              <Button variant="secondary">Save changes</Button>
              <Button disabled>Send report</Button>
            </div>
            <p className="mt-6 text-body">
              Links inside text are underlined, like this one:{" "}
              <Link href="/about" className="ct-link">
                how CityTrace works
              </Link>
              .
            </p>
          </Section>

          <div className="grid gap-20 lg:grid-cols-2">
            <Section id="type" title="Type" description="Newsreader for headlines, Public Sans for everything else. Six sizes, no more.">
              <ul className="flex flex-col gap-6">
                {SIZES.map((size) => (
                  <li key={size.token} className="border-b border-rule pb-5">
                    <p className="mb-2 text-meta text-ink-3">
                      {size.use} <span className="text-ink-2">(text-{size.token})</span>
                    </p>
                    <p className={size.className}>{size.sample}</p>
                  </li>
                ))}
                <li>
                  <p className="mb-2 text-meta text-ink-3">Bangla headline and body</p>
                  <p className="font-display text-title font-medium">এই রাস্তা তিনবার মেরামত হয়েছে।</p>
                  <p className="mt-2 text-body">নাগরিকদের রিপোর্ট আর সরকারি খরচ পাশাপাশি দেখা যায়।</p>
                </li>
              </ul>
            </Section>

            <Section id="colour" title="Colour" description="Neutral paper and ink, and one red that always means a gap or a problem.">
              <ul className="grid grid-cols-2 gap-x-6 gap-y-6">
                {COLOURS.map((colour) => (
                  <li key={colour.token}>
                    <div
                      className="mb-2 h-14 rounded-ctl border border-rule"
                      style={{ background: `var(${colour.token})` }}
                    />
                    <p className="text-ui font-semibold">{colour.name}</p>
                    <p className="text-meta text-ink-3">
                      {colour.hex}. {colour.use}
                    </p>
                  </li>
                ))}
              </ul>
            </Section>
          </div>
        </div>
      </div>

      <div className="plain border-t-2 border-ink">
        <div className="mx-auto max-w-[1180px] px-5 py-16 sm:px-8 lg:px-12">
          <h2 className="font-display text-title font-medium">Forms and workspaces</h2>
          <p className="ct-measure mt-2 text-ui text-ink-2">
            Plain public-service style: white, high contrast, large text and big targets. Used for reporting a problem
            and for the citizen, verifier and official workspaces.
          </p>
          <form className="mt-10 flex max-w-[34rem] flex-col gap-8" action="#">
            <Field id="demo-where" label="Where is the problem?" hint="A road name or a place people know.">
              <input id="demo-where" className={inputClass} defaultValue="Begum Rokeya Sarani, near the junction" aria-describedby="demo-where-hint" />
            </Field>
            <Field id="demo-what" label="What is wrong?" error="Tell us in a few words what is wrong.">
              <input id="demo-what" className={inputClass} aria-invalid="true" aria-describedby="demo-what-error" />
            </Field>
            <div>
              <Button size="lg" type="button">
                Send report
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
