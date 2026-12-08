"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, LogIn } from "lucide-react";
import {
  ISSUE_STATUS_LABELS,
  ISSUE_STATUS_ORDER,
  type IssueStatus,
  type PublicUser,
} from "@/types/citytrace";
import { RolePill, UserAvatar } from "@/components/ui/UserAvatar";
import { issueStatusTone, TONES } from "@/utils/formatters";

export default function IssueStatusControls({
  issueId,
  currentStatus,
  currentUser,
}: {
  issueId: string;
  currentStatus: IssueStatus;
  currentUser: PublicUser | null;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<IssueStatus>(currentStatus);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (status === currentStatus && note.trim().length === 0) {
      setError("Pick a different status, or add a note for the record.");
      return;
    }

    setSaving(true);
    setError(null);
    setSaved(false);

    try {
      const response = await fetch(`/api/issues/${issueId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, note }),
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(payload.error ?? `Update failed with HTTP ${response.status}.`);
        return;
      }

      setSaved(true);
      setNote("");
      router.refresh();
      window.setTimeout(() => setSaved(false), 2500);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Network error.");
    } finally {
      setSaving(false);
    }
  };

  if (!currentUser) {
    return (
      <div className="flex flex-col gap-3 rounded-card border border-black/[0.06] bg-paper-2 p-3.5">
        <p className="text-[12.5px] leading-relaxed text-ink-2">
          Status transitions append an individual attribution stamp to the permanent audit trail.
          Sign in to record an official or community update.
        </p>
        <Link
          href={`/login?next=/civic-issues/${issueId}`}
          className="inline-flex items-center justify-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[12.5px] font-semibold text-white transition-all hover:bg-ink-2"
        >
          <LogIn className="h-3.5 w-3.5" />
          Sign in to update status
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 rounded-card bg-paper-2 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <UserAvatar
            initials={currentUser.initials}
            color={currentUser.avatarColor}
            size="xs"
          />
          <span className="truncate text-[12px] font-medium text-ink">
            {currentUser.name}
          </span>
        </div>
        <RolePill role={currentUser.role} />
      </div>
      <fieldset>
        <legend className="text-[12px] font-medium text-ink-3">Move to status</legend>
        <div className="mt-2 grid grid-cols-1 gap-1.5">
          {ISSUE_STATUS_ORDER.map((option) => {
            const active = status === option;
            const tone = issueStatusTone(option);
            return (
              <button
                key={option}
                type="button"
                onClick={() => setStatus(option)}
                aria-pressed={active}
                className={`flex items-center justify-between gap-2 rounded-card border px-3 py-2 text-left text-[13px] font-medium transition-all cursor-pointer ${
                  active
                    ? "border-ink bg-ink/[0.08] text-ink"
                    : "border-black/[0.06] bg-paper-2 text-ink hover:bg-black/[0.06]"
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${TONES[tone].dot}`} />
                  {ISSUE_STATUS_LABELS[option]}
                </span>
                {option === currentStatus ? (
                  <span className="text-[11px] font-medium text-ink-3">Current</span>
                ) : active ? (
                  <Check className="h-3.5 w-3.5 text-ink" />
                ) : null}
              </button>
            );
          })}
        </div>
      </fieldset>

      <label className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-ink-3">Note for the record</span>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={2}
          maxLength={500}
          placeholder="Describe what changed and why…"
          className="w-full resize-none rounded-card border border-black/[0.08] bg-paper-2 px-3 py-2 text-[13px] text-ink placeholder:text-ink-3 transition-colors focus:border-ink focus:bg-white focus:outline-none"
        />
      </label>

      {error ? (
        <p className="rounded-card border border-gap/20 bg-gap/[0.08] px-3 py-2 text-[12px] text-gap">
          {error}
        </p>
      ) : null}

      {saved ? (
        <p className="rounded-card border border-st-fixed/25 bg-st-fixed/[0.1] px-3 py-2 text-[12px] text-st-fixed">
          Status recorded and appended to permanent history.
        </p>
      ) : null}

      <button
        type="submit"
        disabled={saving}
        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white transition-all hover:bg-ink-2 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
      >
        {saving ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Recording…
          </>
        ) : (
          "Record status change"
        )}
      </button>
    </form>
  );
}
