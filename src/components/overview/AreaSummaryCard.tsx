import Link from "next/link";
import { ArrowRight, Map as MapIcon } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Panel } from "@/components/ui/Panel";
import { CATEGORY_NAME, COPY, num, type Language } from "@/lib/citizen-copy";
import { areaMoneyLine, journeyFor, type AreaSummary } from "@/lib/citizen-home";
import { DEMO_NOW } from "@/lib/stats";

const NUMBER_TONE: Record<string, string> = {
  open: "text-ink",
  fixing: "text-ink",
  back: "text-gap",
  fixed: "text-st-fixed",
};

/** How one neighbourhood is doing, in plain words and four big numbers. */
export default function AreaSummaryCard({ summary, lang = "en" }: { summary: AreaSummary; lang?: Language }) {
  const words = COPY[lang].area;
  const money = areaMoneyLine(summary, lang);
  const tiles = [
    { key: "open", label: words.waiting, value: summary.waiting },
    { key: "fixing", label: words.beingFixed, value: summary.beingFixed },
    { key: "back", label: words.cameBack, value: summary.cameBack },
    { key: "fixed", label: words.fixed, value: summary.fixed },
  ];

  return (
    <Panel glow className="flex flex-col gap-5 p-5 sm:p-6">
      <div>
        <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-ink-3">
          <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
          {summary.sector.name} · {summary.sector.ward}
        </p>
        <p className="mt-1.5 text-[19px] font-semibold leading-snug tracking-[-0.02em] text-ink sm:text-[21px]">
          {summary.line}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {tiles.map((tile) => (
          <div key={tile.key} className="rounded-card bg-paper-2 p-3.5">
            <dd className={`text-[26px] font-semibold leading-none tracking-[-0.03em] tabular-nums ${NUMBER_TONE[tile.key]}`}>
              {num(tile.value, lang)}
            </dd>
            <dt className="mt-1.5 text-[13px] text-ink-2">{tile.label}</dt>
          </div>
        ))}
      </dl>

      {summary.worst.length > 0 ? (
        <div>
          <h3 className="text-[14px] font-semibold text-ink">{words.worstTitle}</h3>
          <ul className="mt-2 flex flex-col divide-y divide-black/[0.06]">
            {summary.worst.map((issue) => {
              const journey = journeyFor(issue, DEMO_NOW, lang);
              return (
                <li key={issue.id}>
                  <Link
                    href={`/civic-issues/${issue.id}`}
                    className="group flex min-h-[56px] items-center justify-between gap-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[14.5px] font-medium text-ink group-hover:text-ink">
                        {issue.title}
                      </p>
                      <p className="text-[12.5px] text-ink-3">
                        {CATEGORY_NAME[lang][issue.category]} · {words.reportedBy(issue.reportCount)}
                      </p>
                    </div>
                    <Badge tone={journey.tone} dot>
                      {journey.headline}
                    </Badge>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {money ? <p className="text-[14px] leading-relaxed text-ink-2">{money}</p> : null}

      <Link
        href={`/civic-issues?sector=${summary.sector.id}`}
        className="inline-flex min-h-[44px] w-fit items-center gap-2 rounded-full bg-ink px-5 text-[14px] font-semibold text-white transition-colors hover:bg-ink-2"
      >
        {words.seeAll(summary.sector.name)}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </Panel>
  );
}
