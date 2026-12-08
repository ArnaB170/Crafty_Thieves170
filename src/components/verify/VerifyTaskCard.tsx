import Link from "next/link";
import { ArrowRight, ClipboardCheck, FileSearch, Inbox, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import type { VerifyTask, VerifyTaskKind } from "@/lib/verify-queue";
import { TONES, type Tone } from "@/utils/formatters";

const KIND_ICON: Record<VerifyTaskKind, typeof Inbox> = {
  repair_check: ClipboardCheck,
  new_report: Inbox,
  recurrence: RotateCcw,
  evidence: FileSearch,
};

const ICON_WELL: Record<Tone, string> = {
  danger: "bg-gap/[0.09] text-gap ring-gap/15",
  warn: "bg-st-open/[0.10] text-st-open ring-st-open/15",
  ok: "bg-st-fixed/[0.10] text-st-fixed ring-st-fixed/15",
  info: "bg-ink/[0.09] text-ink ring-ink/15",
  purple: "bg-st-progress/[0.10] text-st-progress ring-st-progress/15",
  neutral: "bg-paper-2 text-ink-2 ring-black/[0.05]",
};

/** One thing waiting for a verifier: plain words, one clear button. */
export default function VerifyTaskCard({ task, first }: { task: VerifyTask; first: boolean }) {
  const Icon = KIND_ICON[task.kind];
  return (
    <li className={`ct-surface rounded-card p-4 sm:p-5 ${first ? "ring-2 ring-st-progress/25" : ""}`}>
      <div className="flex items-start gap-3.5">
        <span
          className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ring-1 ${ICON_WELL[task.tone]}`}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={task.tone} dot>
              {task.badge}
            </Badge>
            {first ? <span className="text-[11.5px] font-semibold text-st-progress">Start here</span> : null}
          </div>
          <h3 className="mt-1.5 text-[16px] font-semibold leading-snug tracking-[-0.015em] text-ink">
            {task.title}
          </h3>
          <p className="mt-1.5 text-[14px] leading-relaxed text-ink-2">{task.why}</p>
          <p className="mt-2 text-[14px] leading-relaxed text-ink">
            <span className={`font-semibold ${TONES[task.tone].label}`}>Next: </span>
            {task.nextStep}
          </p>
          <Link
            href={task.href}
            className="mt-3.5 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-st-progress px-5 text-[14px] font-semibold text-white transition-colors hover:bg-st-progress"
          >
            {task.cta}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </li>
  );
}
