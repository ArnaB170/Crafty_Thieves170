"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SECTORS } from "@/data";
import { DEPARTMENTS } from "@/lib/departments";
import type { UserRole } from "@/types/citytrace";

/**
 * "Your account" on the profile page: change your name and neighbourhood,
 * change your password, and apply to be a verifier or an official.
 * Nothing here can change your role: an administrator decides applications.
 */

export interface RoleRequestView {
  id: string;
  requestedRole: "verifier" | "official";
  requestedDepartment?: string;
  organization?: string;
  status: "pending" | "approved" | "rejected" | "withdrawn";
  createdAt: string;
  reviewedAt?: string;
  reviewerName?: string;
  decisionNotes?: string;
  hasDocument: boolean;
}

const field =
  "block w-full min-h-12 rounded-ctl border-2 border-ink bg-surface px-4 text-[1.0625rem] text-ink placeholder:text-ink-3 aria-[invalid=true]:border-gap";
const primary =
  "inline-flex min-h-12 items-center justify-center rounded-ctl bg-ink px-5 text-[1rem] font-semibold text-paper hover:bg-ink-2 disabled:opacity-60";
const secondary =
  "inline-flex min-h-12 items-center justify-center rounded-ctl border-2 border-ink px-5 text-[1rem] font-semibold text-ink hover:bg-paper-2 disabled:opacity-60";

const ROLE_WORD: Record<"verifier" | "official", string> = { verifier: "Civic verifier", official: "Government official" };
const STATUS_WORD: Record<RoleRequestView["status"], string> = {
  pending: "Waiting for review",
  approved: "Approved",
  rejected: "Not approved",
  withdrawn: "Withdrawn",
};

function FieldError({ id, text }: { id: string; text?: string }) {
  return text ? <p id={id} className="mt-1.5 text-[15px] font-semibold text-gap">{text}</p> : null;
}

function Message({ kind, children }: { kind: "error" | "ok"; children: React.ReactNode }) {
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={`border-l-4 px-4 py-3 text-[1rem] font-semibold text-ink ${kind === "error" ? "border-gap bg-gap-soft" : "border-ink bg-paper-2"}`}
    >
      {children}
    </div>
  );
}

function formatDay(iso: string) {
  try {
    return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return iso.slice(0, 10);
  }
}

function DetailsForm({ name: initialName, sectorId: initialSector }: { name: string; sectorId: string }) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [sectorId, setSectorId] = useState(initialSector);
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  const changed = name.trim() !== initialName || sectorId !== initialSector;

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        setFields({});
        try {
          const res = await fetch("/api/profile", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, sectorId }),
          });
          const data = (await res.json().catch(() => ({}))) as { error?: string; fields?: Record<string, string> };
          if (!res.ok) {
            setFields(data.fields ?? {});
            setMsg({ kind: "error", text: data.error ?? "Your changes could not be saved." });
          } else {
            setMsg({ kind: "ok", text: "Saved." });
            router.refresh();
          }
        } catch {
          setMsg({ kind: "error", text: "Could not reach CityTrace. Try again." });
        } finally {
          setBusy(false);
        }
      }}
    >
      {msg ? <Message kind={msg.kind}>{msg.text}</Message> : null}
      <div>
        <label htmlFor="acct-name" className="mb-1.5 block text-[1.0625rem] font-semibold">Your name</label>
        <input id="acct-name" className={field} value={name} autoComplete="name" onChange={(e) => setName(e.target.value)} aria-invalid={Boolean(fields.name)} aria-describedby={fields.name ? "acct-name-error" : undefined} />
        <FieldError id="acct-name-error" text={fields.name} />
      </div>
      <div>
        <label htmlFor="acct-sector" className="mb-1.5 block text-[1.0625rem] font-semibold">Your neighbourhood</label>
        <select id="acct-sector" className={field} value={sectorId} onChange={(e) => setSectorId(e.target.value)} aria-invalid={Boolean(fields.sectorId)}>
          {SECTORS.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <FieldError id="acct-sector-error" text={fields.sectorId} />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className={primary} disabled={busy || !changed}>{busy ? "Saving…" : "Save changes"}</button>
        <Link href="/reset-password" className="ct-link text-[1rem]">Change your password</Link>
      </div>
    </form>
  );
}

function ApplicationList({ requests }: { requests: RoleRequestView[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (requests.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      {error ? <Message kind="error">{error}</Message> : null}
      <ul className="border-t border-ink">
        {requests.map((r) => (
          <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 border-b border-rule py-4">
            <div className="min-w-0">
              <p className="text-[1.0625rem] font-semibold">
                {ROLE_WORD[r.requestedRole]}
                {r.requestedDepartment ? `: ${DEPARTMENTS.find((d) => d.id === r.requestedDepartment)?.shortName ?? r.requestedDepartment}` : ""}
                {r.organization ? `: ${r.organization}` : ""}
              </p>
              <p className="text-[15px] text-ink-2">
                <span className={r.status === "rejected" ? "font-semibold text-gap" : "font-semibold text-ink"}>{STATUS_WORD[r.status]}</span>
                {" · "}sent {formatDay(r.createdAt)}
                {r.reviewedAt ? ` · decided ${formatDay(r.reviewedAt)}${r.reviewerName ? ` by ${r.reviewerName}` : ""}` : ""}
              </p>
              {r.decisionNotes ? <p className="mt-1 text-[15px] text-ink-2">Note: {r.decisionNotes}</p> : null}
            </div>
            <div className="flex flex-wrap gap-3">
              {r.hasDocument ? (
                <button
                  type="button"
                  className="ct-link text-[15px]"
                  onClick={async () => {
                    const res = await fetch(`/api/role-requests/${r.id}`);
                    const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
                    if (data.url) window.open(data.url, "_blank", "noopener,noreferrer");
                    else setError(data.error ?? "The document could not be opened.");
                  }}
                >
                  Open document
                </button>
              ) : null}
              {r.status === "pending" ? (
                <button
                  type="button"
                  className={secondary}
                  disabled={busy === r.id}
                  onClick={async () => {
                    if (!window.confirm("Withdraw this application? You can apply again afterwards.")) return;
                    setBusy(r.id);
                    setError(null);
                    const res = await fetch(`/api/role-requests/${r.id}`, {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "withdraw" }),
                    });
                    const data = (await res.json().catch(() => ({}))) as { error?: string };
                    setBusy(null);
                    if (!res.ok) setError(data.error ?? "The application could not be withdrawn.");
                    else router.refresh();
                  }}
                >
                  {busy === r.id ? "Withdrawing…" : "Withdraw"}
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ApplyForm() {
  const router = useRouter();
  const [role, setRole] = useState<"verifier" | "official">("verifier");
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  if (sent) return <Message kind="ok">Application sent. An administrator will review it, and you&apos;ll get a notification with the decision.</Message>;

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        form.set("requestedRole", role);
        const file = form.get("document");
        if (file instanceof File && file.size === 0) form.delete("document");
        setBusy(true);
        setError(null);
        setFields({});
        try {
          const res = await fetch("/api/role-requests", { method: "POST", body: form });
          const data = (await res.json().catch(() => ({}))) as { error?: string; fields?: Record<string, string> };
          if (!res.ok) {
            setFields(data.fields ?? {});
            setError(data.error ?? "Your application could not be sent.");
          } else {
            setSent(true);
            router.refresh();
          }
        } catch {
          setError("Could not reach CityTrace. Try again.");
        } finally {
          setBusy(false);
        }
      }}
    >
      {error ? <Message kind="error">{error}</Message> : null}
      <fieldset>
        <legend className="mb-2 text-[1.0625rem] font-semibold">I want to be a</legend>
        <div className="flex flex-col gap-2 sm:flex-row sm:gap-6">
          {(["verifier", "official"] as const).map((r) => (
            <label key={r} className="flex min-h-11 cursor-pointer items-center gap-3 text-[1.0625rem]">
              <input type="radio" name="role-choice" value={r} checked={role === r} onChange={() => setRole(r)} className="h-5 w-5 accent-ink" />
              <span>
                <span className="font-semibold">{ROLE_WORD[r]}</span>
                <span className="block text-[15px] text-ink-2">{r === "verifier" ? "I check repairs for an independent group" : "I work for the city and do the repairs"}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {role === "official" ? (
        <div>
          <label htmlFor="apply-dept" className="mb-1.5 block text-[1.0625rem] font-semibold">Your department</label>
          <select id="apply-dept" name="requestedDepartment" className={field} defaultValue="" aria-invalid={Boolean(fields.requestedDepartment)}>
            <option value="" disabled>Choose a department</option>
            {DEPARTMENTS.map((d) => (
              <option key={d.id} value={d.id}>{d.shortName}</option>
            ))}
          </select>
          <FieldError id="apply-dept-error" text={fields.requestedDepartment} />
        </div>
      ) : (
        <>
          <div>
            <label htmlFor="apply-org" className="mb-1.5 block text-[1.0625rem] font-semibold">Your organisation</label>
            <input id="apply-org" name="organization" className={field} maxLength={120} aria-invalid={Boolean(fields.organization)} />
            <FieldError id="apply-org-error" text={fields.organization} />
          </div>
          <div>
            <label htmlFor="apply-reg" className="mb-1.5 block text-[1.0625rem] font-semibold">Registration number <span className="font-normal text-ink-2">(optional)</span></label>
            <input id="apply-reg" name="registrationNo" className={field} maxLength={60} />
          </div>
        </>
      )}

      <div>
        <label htmlFor="apply-title" className="mb-1.5 block text-[1.0625rem] font-semibold">Job title <span className="font-normal text-ink-2">(optional)</span></label>
        <input id="apply-title" name="designation" className={field} maxLength={80} />
      </div>
      <div>
        <label htmlFor="apply-why" className="mb-1.5 block text-[1.0625rem] font-semibold">Why you need this role</label>
        <p id="apply-why-hint" className="mb-1.5 text-[15px] text-ink-2">What you do and how the administrator can check it. 15 to 1,500 characters.</p>
        <textarea id="apply-why" name="justification" rows={4} maxLength={1500} className={`${field} py-3`} aria-describedby="apply-why-hint" aria-invalid={Boolean(fields.justification)} />
        <FieldError id="apply-why-error" text={fields.justification} />
      </div>
      <div>
        <label htmlFor="apply-info" className="mb-1.5 block text-[1.0625rem] font-semibold">Anything else <span className="font-normal text-ink-2">(optional)</span></label>
        <textarea id="apply-info" name="supportingInfo" rows={2} maxLength={600} className={`${field} py-3`} aria-invalid={Boolean(fields.supportingInfo)} />
        <FieldError id="apply-info-error" text={fields.supportingInfo} />
      </div>
      <div>
        <label htmlFor="apply-doc" className="mb-1.5 block text-[1.0625rem] font-semibold">Proof, such as an ID card or letter <span className="font-normal text-ink-2">(optional)</span></label>
        <p id="apply-doc-hint" className="mb-1.5 text-[15px] text-ink-2">PDF, JPEG, PNG or WebP, under 5 MB. Only you and administrators can open it.</p>
        <input id="apply-doc" name="document" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" aria-describedby="apply-doc-hint" className="block text-[1rem]" />
        <FieldError id="apply-doc-error" text={fields.document} />
      </div>
      <div>
        <button type="submit" className={primary} disabled={busy}>{busy ? "Sending…" : "Send application"}</button>
      </div>
    </form>
  );
}

export default function AccountPanel({
  name,
  sectorId,
  role,
  isAdmin,
  emailConfirmed,
  requests,
}: {
  name: string;
  sectorId: string;
  role: UserRole;
  isAdmin: boolean;
  emailConfirmed: boolean;
  requests: RoleRequestView[];
}) {
  const hasPending = requests.some((r) => r.status === "pending");
  return (
    <section aria-labelledby="account-title" className="border-t-2 border-ink pt-5">
      <h2 id="account-title" className="font-display text-[1.75rem] font-medium">Your account</h2>
      <div className="mt-6 grid gap-10 lg:grid-cols-2">
        <div>
          <h3 className="mb-4 text-[1.125rem] font-semibold">Details</h3>
          <DetailsForm name={name} sectorId={sectorId} />
        </div>
        <div className="flex flex-col gap-5">
          <h3 className="text-[1.125rem] font-semibold">Your role</h3>
          {isAdmin ? (
            <p className="text-[1rem] text-ink-2">
              You&apos;re an administrator. Manage accounts and applications in the{" "}
              <Link href="/admin" className="ct-link">admin console</Link>.
            </p>
          ) : role !== "citizen" ? (
            <p className="text-[1rem] text-ink-2">
              You&apos;re a {role === "official" ? "government official" : "civic verifier"}. Only an administrator can change your role.
            </p>
          ) : !emailConfirmed ? (
            <p className="text-[1rem] text-ink-2">Confirm your email address to apply for a verifier or official role.</p>
          ) : hasPending ? (
            <p className="text-[1rem] text-ink-2">Your application is waiting for an administrator. You can withdraw it below.</p>
          ) : (
            <>
              <p className="text-[1rem] text-ink-2">
                You have a citizen account. If you check repairs for an independent group, or work for the city, you can apply for that role. An administrator checks every application.
              </p>
              <ApplyForm />
            </>
          )}
          <ApplicationList requests={requests} />
        </div>
      </div>
    </section>
  );
}
