"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { compressImageFile, ImageCompressionError } from "@/utils/compressImage";
import {
  AlertCircle,
  CalendarClock,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Wrench,
  XCircle,
} from "lucide-react";
import { PROJECTS } from "@/data";
import { DEPARTMENTS, getDepartmentForIssue } from "@/lib/departments";
import { canUserPerform } from "@/lib/permissions";
import { deriveIssueSla } from "@/lib/sla";
import { DEMO_NOW } from "@/lib/stats";
import {
  ISSUE_STATUS_LABELS,
  ISSUE_STATUS_ORDER,
  type Issue,
  type PublicUser,
} from "@/types/citytrace";
import { Badge } from "@/components/ui/Badge";
import PermissionLockBanner from "./PermissionLockBanner";
import { formatDate } from "@/utils/formatters";

export default function IssueGovernanceConsole({
  issue,
  currentUser,
  demoEnabled = true,
}: {
  issue: Issue;
  currentUser: PublicUser | null;
  demoEnabled?: boolean;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const dept = getDepartmentForIssue(issue);
  const sla = deriveIssueSla(issue);
  const latestAttempt = issue.repairAttempts?.[issue.repairAttempts.length - 1];
  const pendingRecurrence = issue.recurrenceRequests?.find(
    (req) => req.status === "pending"
  );

  // Shared workflow state
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Verifier intake review
  const [reviewNote, setReviewNote] = useState("");

  // Official Start Repair
  const [selectedDept, setSelectedDept] = useState(issue.departmentId ?? dept.id);
  const [assignedTeam, setAssignedTeam] = useState(
    issue.assignedTeam ?? `${dept.shortName} Field Crew`
  );
  const [officialResponse, setOfficialResponse] = useState("");
  const [workOrderRef, setWorkOrderRef] = useState(issue.workOrderRef ?? "WO-2025-0722");
  const [projectId, setProjectId] = useState(issue.projectId ?? "");
  const [estimatedDate, setEstimatedDate] = useState("2025-07-30");
  // True when the reply came from the workspace's draft helper (see ReplyDrafter).
  const [draftLoaded, setDraftLoaded] = useState(false);

  // Extend Deadline toggle + form
  const [deadlineOpen, setDeadlineOpen] = useState(false);
  const [nextDeadline, setNextDeadline] = useState(
    issue.estimatedRepairDate ?? "2025-08-05"
  );
  const [deadlineReason, setDeadlineReason] = useState("");

  // Official Submit Repair
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [completionDate, setCompletionDate] = useState(DEMO_NOW);
  const [evidenceTitle, setEvidenceTitle] = useState(
    "Post-repair completion photograph"
  );
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [preparingPhoto, setPreparingPhoto] = useState(false);
  // Increments on every pick, so a slow earlier photo can't replace a newer choice.
  const photoPickRef = useRef(0);

  // Verifier Inspection
  const [inspectionNotes, setInspectionNotes] = useState("");
  // True when the note came from the verifier's inspection helper.
  const [inspectionDraftLoaded, setInspectionDraftLoaded] = useState(false);
  const [inspectionEvidenceTitle, setInspectionEvidenceTitle] = useState(
    "Independent verification site inspection"
  );

  // Citizen Recurrence Request
  const [recurrenceReason, setRecurrenceReason] = useState("");
  const [recurrenceReviewNote, setRecurrenceReviewNote] = useState("");

  // A reply drafted in the official workspace arrives here pre-filled. It is
  // never sent from there: the official reads it, edits it and presses the button.
  useEffect(() => {
    const key = `ct-draft-reply:${issue.id}`;
    try {
      const raw = window.sessionStorage.getItem(key);
      if (!raw) return;
      window.sessionStorage.removeItem(key);
      const draft = JSON.parse(raw) as { text?: unknown; date?: unknown };
      if (typeof draft.text === "string" && draft.text.trim()) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hand-off of a saved draft
        setOfficialResponse(draft.text);
        if (typeof draft.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(draft.date)) {
          setEstimatedDate(draft.date);
        }
        setDraftLoaded(true);
      }
    } catch {
      // Storage unavailable or the draft was damaged: start with an empty form.
    }
  }, [issue.id]);

  // A note written in the verifier's inspection helper arrives here pre-filled.
  // The decision (approve or send back) is never part of it: the verifier chooses.
  useEffect(() => {
    const key = `ct-draft-inspection:${issue.id}`;
    try {
      const raw = window.sessionStorage.getItem(key);
      if (!raw) return;
      window.sessionStorage.removeItem(key);
      const draft = JSON.parse(raw) as { notes?: unknown };
      if (typeof draft.notes === "string" && draft.notes.trim()) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hand-off of a saved draft
        setInspectionNotes(draft.notes);
        setInspectionDraftLoaded(true);
      }
    } catch {
      // Storage unavailable or the draft was damaged: start with an empty form.
    }
  }, [issue.id]);

  const sendPatch = async (body: Record<string, unknown>, okMessage: string) => {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(`/api/issues/${issue.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, expectedVersion: issue.version }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(payload.error ?? `Action failed with HTTP ${response.status}.`);
        return;
      }
      setSuccess(okMessage);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Network error.");
    } finally {
      setBusy(false);
    }
  };

  const onPickPhoto = async (file: File | null) => {
    if (!file) return;
    const pick = ++photoPickRef.current;
    setError(null);
    // Any phone photo works: resized to 1600 px JPEG (metadata stripped) before upload.
    setPreparingPhoto(true);
    try {
      const dataUrl = await compressImageFile(file);
      if (pick === photoPickRef.current) setPhotoDataUrl(dataUrl);
    } catch (caught) {
      if (pick !== photoPickRef.current) return;
      setPhotoDataUrl(undefined);
      if (fileRef.current) fileRef.current.value = "";
      setError(
        caught instanceof ImageCompressionError
          ? caught.message
          : "This photo couldn't be prepared. Try another one."
      );
    } finally {
      if (pick === photoPickRef.current) setPreparingPhoto(false);
    }
  };

  const fieldCls =
    "w-full rounded-card border border-black/[0.08] bg-paper-2 px-3 py-2 text-[12.5px] text-ink placeholder:text-ink-3 focus:border-ink focus:bg-white focus:outline-none";

  const reviewPerm = canUserPerform(currentUser, "review_issue", { issue });
  const startPerm = canUserPerform(currentUser, "start_repair", {
    issue,
    targetDepartmentId: selectedDept,
  });
  const submitPerm = canUserPerform(currentUser, "submit_repair", { issue });
  const deadlinePerm = canUserPerform(currentUser, "update_deadline", { issue });
  const inspectPerm = canUserPerform(currentUser, "inspect_repair", { issue });
  const recurrenceSubmitPerm = canUserPerform(currentUser, "submit_recurrence", {
    issue,
  });
  const recurrenceReviewPerm = canUserPerform(currentUser, "review_recurrence", {
    issue,
  });

  return (
    <div className="flex flex-col gap-4">
      {/* Lifecycle step indicator & SLA pill */}
      <div className="rounded-card bg-paper-2 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11.5px] font-semibold text-ink-3">
            Governance Stage · {dept.shortName}
          </span>
          <Badge tone={sla.tone}>{sla.label}</Badge>
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {ISSUE_STATUS_ORDER.map((st) => {
            const active = issue.status === st;
            return (
              <div
                key={st}
                className={`rounded-ctl px-2 py-1.5 text-center text-[10.5px] font-semibold transition-colors ${
                  active
                    ? "bg-ink text-white"
                    : "bg-white/75 text-ink-3"
                }`}
              >
                {ISSUE_STATUS_LABELS[st]}
              </div>
            );
          })}
        </div>
      </div>

      {/* Deadline History summary if any */}
      {issue.deadlineHistory && issue.deadlineHistory.length > 0 ? (
        <div className="rounded-card border border-black/[0.06] bg-paper p-3 text-[11.5px]">
          <p className="flex items-center gap-1.5 font-semibold text-ink">
            <CalendarClock className="h-3.5 w-3.5 text-ink" />
            SLA Deadline Log ({issue.deadlineHistory.length})
            {sla.hasHistoricalBreach ? (
              <span className="rounded-full bg-gap/[0.1] px-2 py-0.5 text-[10px] font-semibold text-gap">
                Prior SLA breach preserved
              </span>
            ) : null}
          </p>
          <ul className="mt-1.5 space-y-1 text-ink-2">
            {issue.deadlineHistory.map((d) => (
              <li key={d.id}>
                <span className="font-medium text-ink tabular-nums">
                  {d.previousDate ? `${formatDate(d.previousDate)} → ` : ""}
                  {formatDate(d.newDate)}
                </span>{" "}
                · {d.changedBy.name} — “{d.reason}”
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Feedback alerts */}
      {error ? (
        <p className="flex items-start gap-2 rounded-card border border-gap/20 bg-gap/[0.08] px-3 py-2 text-[12px] text-gap">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="flex items-start gap-2 rounded-card border border-st-fixed/25 bg-st-fixed/[0.1] px-3 py-2 text-[12px] text-st-fixed">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {success}
        </p>
      ) : null}

      {/* ---------------- STAGE 1: REPORTED -> UNDER REVIEW (Verifier) ---------------- */}
      {issue.status === "reported" ? (
        reviewPerm.allowed ? (
          <div className="flex flex-col gap-2.5 rounded-card border border-st-progress/25 bg-st-progress/[0.06] p-3.5">
            <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-st-progress">
              <ShieldCheck className="h-4 w-4" />
              Verifier Intake Review
            </p>
            <textarea
              rows={2}
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder="Optional intake observation or evidence check note…"
              className={fieldCls}
            />
            <button
              type="button"
              disabled={busy || preparingPhoto}
              onClick={() =>
                void sendPatch(
                  { action: "review", note: reviewNote },
                  "Moved to Under Review and routed to department."
                )
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-st-progress px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-st-progress disabled:opacity-60 cursor-pointer"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Move to Under Review
            </button>
          </div>
        ) : (
          <PermissionLockBanner
            title="Civic Verifier Intake Required"
            reason={reviewPerm.reason ?? "Verifier must review incoming report first."}
            requiredRole="verifier"
            demoEnabled={demoEnabled}
            isGuest={!currentUser}
            loginNext={`/civic-issues/${issue.id}`}
          />
        )
      ) : null}

      {/* ---------------- STAGE 2: UNDER REVIEW / REOPENED -> IN PROGRESS (Official) ---------------- */}
      {issue.status === "under_review" || issue.status === "reopened" ? (
        startPerm.allowed ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendPatch(
                {
                  action: "start_repair",
                  departmentId: selectedDept,
                  assignedTeam,
                  officialResponse,
                  workOrderRef,
                  projectId: projectId || undefined,
                  estimatedRepairDate: estimatedDate,
                },
                "Official response published and repair moved to In Progress."
              );
            }}
            id="respond"
            className="flex scroll-mt-24 flex-col gap-2.5 rounded-card border border-ink/20 bg-ink/[0.05] p-3.5"
          >
            <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
              <Wrench className="h-4 w-4" />
              Assign Team &amp; Publish Official Response
            </p>

            {draftLoaded ? (
              <p className="rounded-card border border-st-open/25 bg-st-open/[0.08] px-3 py-2 text-[12px] leading-relaxed text-st-open">
                <strong className="font-semibold">Draft from your workspace.</strong> Read it,
                change anything you like, and check the repair date. Nothing is sent until you
                press the button below.
              </p>
            ) : null}

            <label className="text-[11.5px] font-medium text-ink-3">
              Responsible department
              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                className={`${fieldCls} mt-1`}
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.shortName}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="text-[11.5px] font-medium text-ink-3">
                Assigned team
                <input
                  value={assignedTeam}
                  onChange={(e) => setAssignedTeam(e.target.value)}
                  className={`${fieldCls} mt-1`}
                />
              </label>
              <label className="text-[11.5px] font-medium text-ink-3">
                Work-order ref
                <input
                  value={workOrderRef}
                  onChange={(e) => setWorkOrderRef(e.target.value)}
                  placeholder="WO-2025-0722"
                  className={`${fieldCls} mt-1`}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="text-[11.5px] font-medium text-ink-3">
                Estimated repair date *
                <input
                  type="date"
                  required
                  value={estimatedDate}
                  onChange={(e) => setEstimatedDate(e.target.value)}
                  className={`${fieldCls} mt-1`}
                />
              </label>
              <label className="text-[11.5px] font-medium text-ink-3">
                Linked project (optional)
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className={`${fieldCls} mt-1`}
                >
                  <option value="">Routine maintenance (unlinked)</option>
                  {PROJECTS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} · {p.name.slice(0, 26)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="text-[11.5px] font-medium text-ink-3">
              Official response *
              <textarea
                required
                rows={draftLoaded ? 8 : 2}
                value={officialResponse}
                onChange={(e) => setOfficialResponse(e.target.value)}
                placeholder="Explain corrective scope, crew mobilization, and SLA plan…"
                className={`${fieldCls} mt-1`}
              />
            </label>

            <button
              type="submit"
              disabled={busy || preparingPhoto}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-ink-2 disabled:opacity-60 cursor-pointer"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Move to In Progress
            </button>
          </form>
        ) : (
          <PermissionLockBanner
            title="Authorized Department Action Required"
            reason={startPerm.reason ?? "Assigned department official must mobilize repair."}
            requiredRole="official"
            requiredDepartmentId={dept.id}
            demoEnabled={demoEnabled}
            isGuest={!currentUser}
            loginNext={`/civic-issues/${issue.id}`}
          />
        )
      ) : null}

      {/* ---------------- STAGE 3: IN PROGRESS -> SUBMIT REPAIR / EXTEND DEADLINE (Official) ---------------- */}
      {issue.status === "in_progress" ? (
        submitPerm.allowed ? (
          <div className="flex flex-col gap-3">
            {/* Deadline extension toggle */}
            {deadlinePerm.allowed ? (
              <div className="rounded-card border border-black/[0.08] bg-white p-3">
                <button
                  type="button"
                  onClick={() => setDeadlineOpen((o) => !o)}
                  className="flex w-full items-center justify-between text-[12px] font-semibold text-ink cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarClock className="h-3.5 w-3.5 text-st-open" />
                    Revise Repair Deadline
                  </span>
                  <span className="text-ink">{deadlineOpen ? "Hide" : "Edit SLA"}</span>
                </button>
                {deadlineOpen ? (
                  <div className="mt-2.5 flex flex-col gap-2">
                    <input
                      type="date"
                      value={nextDeadline}
                      onChange={(e) => setNextDeadline(e.target.value)}
                      className={fieldCls}
                    />
                    <input
                      type="text"
                      value={deadlineReason}
                      onChange={(e) => setDeadlineReason(e.target.value)}
                      placeholder="Mandatory reason (prior breaches remain on record)…"
                      className={fieldCls}
                    />
                    <button
                      type="button"
                      disabled={busy || preparingPhoto}
                      onClick={() =>
                        void sendPatch(
                          {
                            action: "extend_deadline",
                            newDate: nextDeadline,
                            reason: deadlineReason,
                          },
                          "Repair deadline updated and logged in SLA history."
                        )
                      }
                      className="rounded-full bg-st-open px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-st-open cursor-pointer"
                    >
                      Save deadline change
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Submit completed repair */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendPatch(
                  {
                    action: "submit_repair",
                    resolutionNotes,
                    completionDate,
                    workOrderRef,
                    evidenceTitle,
                    photoDataUrl,
                  },
                  "Repair completion submitted for independent verification."
                );
              }}
              className="flex flex-col gap-2.5 rounded-card border border-ink/20 bg-ink/[0.05] p-3.5"
            >
              <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
                <ClipboardCheck className="h-4 w-4" />
                Submit Completed Repair for Verification
              </p>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="text-[11.5px] font-medium text-ink-3">
                  Completion date *
                  <input
                    type="date"
                    required
                    value={completionDate}
                    onChange={(e) => setCompletionDate(e.target.value)}
                    className={`${fieldCls} mt-1`}
                  />
                </label>
                <label className="text-[11.5px] font-medium text-ink-3">
                  Work-order ref
                  <input
                    value={workOrderRef}
                    onChange={(e) => setWorkOrderRef(e.target.value)}
                    className={`${fieldCls} mt-1`}
                  />
                </label>
              </div>

              <label className="text-[11.5px] font-medium text-ink-3">
                Resolution notes *
                <textarea
                  required
                  rows={2}
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="Describe work executed, materials used, and measurements…"
                  className={`${fieldCls} mt-1`}
                />
              </label>

              <label className="text-[11.5px] font-medium text-ink-3">
                Supporting repair evidence title *
                <input
                  required
                  value={evidenceTitle}
                  onChange={(e) => setEvidenceTitle(e.target.value)}
                  className={`${fieldCls} mt-1`}
                />
              </label>

              <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-card border border-dashed border-black/[0.15] bg-white/75 px-3 py-2 text-[11.5px] font-medium text-ink-3 hover:text-ink">
                <Camera className="h-3.5 w-3.5" />
                {preparingPhoto
                  ? "Preparing photo…"
                  : photoDataUrl
                    ? "Photo attached"
                    : "Attach repair photo (optional)"}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  disabled={preparingPhoto}
                  className="sr-only"
                  onChange={(e) => void onPickPhoto(e.target.files?.[0] ?? null)}
                />
              </label>

              <button
                type="submit"
                disabled={busy || preparingPhoto}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-ink-2 disabled:opacity-60 cursor-pointer"
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Submit for Independent Verification
              </button>
            </form>
          </div>
        ) : (
          <PermissionLockBanner
            title="Repair Submission Restricted"
            reason={submitPerm.reason ?? "Assigned department official submits repair proof."}
            requiredRole="official"
            requiredDepartmentId={dept.id}
            demoEnabled={demoEnabled}
            isGuest={!currentUser}
            loginNext={`/civic-issues/${issue.id}`}
          />
        )
      ) : null}

      {/* ---------------- STAGE 4: AWAITING VERIFICATION (Verifier Approve / Reject) ---------------- */}
      {issue.status === "awaiting_verification" ? (
        inspectPerm.allowed ? (
          <div
            id="inspect"
            className="flex scroll-mt-24 flex-col gap-3 rounded-card border border-st-progress/25 bg-st-progress/[0.06] p-3.5"
          >
            <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-st-progress">
              <ShieldCheck className="h-4 w-4" />
              Independent Repair Inspection
            </p>
            {inspectionDraftLoaded ? (
              <p className="rounded-card border border-st-open/25 bg-st-open/[0.08] px-3 py-2 text-[12px] leading-relaxed text-st-open">
                <strong className="font-semibold">Your note from the inspection helper.</strong> Read
                it and change anything you like. Then choose Approve or Reject yourself. Nothing is
                decided until you press a button.
              </p>
            ) : null}
            {latestAttempt ? (
              <div className="rounded-card bg-white/85 p-2.5 text-[11.5px] text-ink-2">
                <p className="font-semibold text-ink">
                  Attempt #{latestAttempt.attemptNumber} by {latestAttempt.submittedBy.name} (
                  {formatDate(latestAttempt.completionDate)})
                </p>
                <p className="mt-0.5">“{latestAttempt.resolutionNotes}”</p>
              </div>
            ) : null}

            <input
              type="text"
              value={inspectionEvidenceTitle}
              onChange={(e) => setInspectionEvidenceTitle(e.target.value)}
              placeholder="Inspection sign-off document title…"
              className={fieldCls}
            />
            <textarea
              rows={inspectionDraftLoaded ? 9 : 2}
              value={inspectionNotes}
              onChange={(e) => setInspectionNotes(e.target.value)}
              placeholder="Mandatory field inspection observations & verification decision…"
              className={fieldCls}
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy || preparingPhoto}
                onClick={() =>
                  void sendPatch(
                    {
                      action: "inspect_repair",
                      decision: "approved",
                      notes: inspectionNotes,
                      evidenceTitle: inspectionEvidenceTitle,
                    },
                    "Repair certified! Issue marked Verified Resolved."
                  )
                }
                className="inline-flex items-center justify-center gap-1 rounded-full bg-st-fixed px-3 py-2 text-[12px] font-semibold text-white hover:bg-st-fixed disabled:opacity-60 cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approve Repair
              </button>
              <button
                type="button"
                disabled={busy || preparingPhoto}
                onClick={() =>
                  void sendPatch(
                    {
                      action: "inspect_repair",
                      decision: "rejected",
                      notes: inspectionNotes,
                      evidenceTitle: inspectionEvidenceTitle,
                    },
                    "Repair rejected — issue reopened and flagged in AI Investigation."
                  )
                }
                className="inline-flex items-center justify-center gap-1 rounded-full bg-gap px-3 py-2 text-[12px] font-semibold text-white hover:bg-gap disabled:opacity-60 cursor-pointer"
              >
                <XCircle className="h-3.5 w-3.5" />
                Reject Repair
              </button>
            </div>
          </div>
        ) : (
          <PermissionLockBanner
            title="Independent Verification Required"
            reason={
              inspectPerm.reason ??
              "Only Civic Verifiers can certify municipal repair outcomes."
            }
            requiredRole="verifier"
            demoEnabled={demoEnabled}
            isGuest={!currentUser}
            loginNext={`/civic-issues/${issue.id}`}
          />
        )
      ) : null}

      {/* ---------------- STAGE 5: RESOLVED -> RECURRENCE REQUEST & VERIFIER REVIEW ---------------- */}
      {issue.status === "resolved" ? (
        <div className="flex flex-col gap-3">
          <div className="rounded-card border border-black/[0.06] bg-paper p-3 text-[12px]">
            <p className="font-semibold text-ink">
              {issue.resolutionVerification === "verified" ? (
                <span className="inline-flex items-center gap-1 text-st-fixed">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Independently Verified Resolution
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-ink-3">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Legacy Historical Resolution (Unverified)
                </span>
              )}
            </p>
          </div>

          {pendingRecurrence ? (
            <div className="rounded-card border border-st-open/25 bg-st-open/[0.07] p-3.5 text-[12px]">
              <p className="font-semibold text-st-open">
                Pending Recurrence Request ({pendingRecurrence.requestedBy.name})
              </p>
              <p className="mt-1 text-ink-2">“{pendingRecurrence.reason}”</p>
              {recurrenceReviewPerm.allowed ? (
                <div className="mt-2.5 flex flex-col gap-2">
                  <input
                    type="text"
                    value={recurrenceReviewNote}
                    onChange={(e) => setRecurrenceReviewNote(e.target.value)}
                    placeholder="Inspection decision note…"
                    className={fieldCls}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy || preparingPhoto}
                      onClick={() =>
                        void sendPatch(
                          {
                            action: "review_recurrence",
                            requestId: pendingRecurrence.id,
                            decision: "approved",
                            reviewNotes: recurrenceReviewNote,
                          },
                          "Recurrence substantiated — issue reopened."
                        )
                      }
                      className="rounded-full bg-gap px-3 py-1.5 text-[11.5px] font-semibold text-white cursor-pointer"
                    >
                      Substantiate &amp; Reopen
                    </button>
                    <button
                      type="button"
                      disabled={busy || preparingPhoto}
                      onClick={() =>
                        void sendPatch(
                          {
                            action: "review_recurrence",
                            requestId: pendingRecurrence.id,
                            decision: "rejected",
                            reviewNotes: recurrenceReviewNote,
                          },
                          "Recurrence request declined."
                        )
                      }
                      className="rounded-full border border-black/[0.1] bg-white px-3 py-1.5 text-[11.5px] font-semibold text-ink cursor-pointer"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-2.5">
                  <PermissionLockBanner
                    title="Verifier Recurrence Review Pending"
                    reason="A Civic Verifier must confirm recurrence before reopening official status."
                    requiredRole="verifier"
                    demoEnabled={demoEnabled}
                    isGuest={!currentUser}
                    loginNext={`/civic-issues/${issue.id}`}
                  />
                </div>
              )}
            </div>
          ) : null}

          {recurrenceSubmitPerm.allowed ? (
            <div className="rounded-card border border-black/[0.07] bg-white p-3">
              <p className="flex items-center gap-1.5 text-[12px] font-semibold text-ink">
                <RefreshCw className="h-3.5 w-3.5 text-st-open" />
                Problem Returned? Submit Recurrence Report
              </p>
              <textarea
                rows={2}
                value={recurrenceReason}
                onChange={(e) => setRecurrenceReason(e.target.value)}
                placeholder="Describe how the problem returned after completion…"
                className={`${fieldCls} mt-2`}
              />
              <button
                type="button"
                disabled={busy || preparingPhoto}
                onClick={() =>
                  void sendPatch(
                    { action: "submit_recurrence", reason: recurrenceReason },
                    "Recurrence request filed for independent Civic Verifier review."
                  )
                }
                className="mt-2 w-full rounded-full border border-st-open/30 bg-st-open/[0.08] px-3.5 py-1.5 text-[12px] font-semibold text-st-open hover:bg-st-open/[0.15] cursor-pointer"
              >
                Submit Recurrence Request
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
