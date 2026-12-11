"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { SECTORS } from "@/data";
import { DEPARTMENTS } from "@/lib/departments";

/**
 * The admin console. Every action calls an /api/admin route, which checks the
 * administrator and the two-factor session again on the server; role changes
 * go through the logged database functions. Nothing here is trusted on its own.
 */

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "applications", label: "Applications" },
  { id: "users", label: "People" },
  { id: "reports", label: "Reports" },
  { id: "audit", label: "Audit log" },
  { id: "system", label: "System" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const field = "block w-full min-h-11 rounded-ctl border-2 border-ink bg-surface px-3 text-[1rem] text-ink";
const primary = "inline-flex min-h-11 items-center justify-center rounded-ctl bg-ink px-4 text-[15px] font-semibold text-paper hover:bg-ink-2 disabled:opacity-50";
const secondary = "inline-flex min-h-11 items-center justify-center rounded-ctl border-2 border-ink px-4 text-[15px] font-semibold text-ink hover:bg-paper-2 disabled:opacity-50";

const ROLE_WORD: Record<string, string> = { citizen: "Citizen", verifier: "Civic verifier", official: "Government official", admin: "Administrator" };
const deptName = (id?: string | null) => (id ? (DEPARTMENTS.find((d) => d.id === id)?.shortName ?? id) : "");
const sectorName = (id?: string | null) => (id ? (SECTORS.find((s) => s.id === id)?.name ?? id) : "");
const when = (iso: string) => {
  try {
    return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  } catch {
    return iso;
  }
};

type Json = Record<string, unknown>;

async function api(url: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: Json }> {
  try {
    const res = await fetch(url, { cache: "no-store", ...init, headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers } });
    const data = (await res.json().catch(() => ({}))) as Json;
    if (res.status === 401 || (res.status === 403 && (data.code === "MFA_REQUIRED" || data.code === "MFA_ENROLL_REQUIRED"))) {
      window.location.assign("/admin/login");
    }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "Could not reach CityTrace." } };
  }
}

function Alert({ kind = "error", children }: { kind?: "error" | "ok"; children: React.ReactNode }) {
  return (
    <div role={kind === "error" ? "alert" : "status"} className={`border-l-4 px-4 py-3 text-[15px] font-semibold text-ink ${kind === "error" ? "border-gap bg-gap-soft" : "border-ink bg-paper-2"}`}>
      {children}
    </div>
  );
}

function useLoad<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    void api(url).then((r) => {
      if (cancelled) return;
      setLoading(false);
      if (r.ok) {
        setData(r.data as T);
        setError(null);
      } else setError(String(r.data.error ?? "Could not load."));
    });
    return () => {
      cancelled = true;
    };
  }, [url, version]);
  const reload = useCallback(() => {
    setLoading(true);
    setVersion((v) => v + 1);
  }, []);
  return { data, error, loading, reload };
}

/* ---------------- Overview ---------------- */

interface AuditView {
  id: string;
  actorName: string;
  action: string;
  targetType: string;
  targetId: string;
  previousValues: Json | null;
  newValues: Json | null;
  reason: string | null;
  createdAt: string;
}

const ACTION_WORD: Record<string, string> = {
  role_request_approved: "Approved an application",
  role_request_rejected: "Rejected an application",
  user_role_updated: "Changed a role",
  user_suspended: "Suspended an account",
  user_reactivated: "Reactivated an account",
  operator_role_assigned: "Setup script set a role",
  admin_password_login: "Signed in with password",
  admin_mfa_verified: "Passed the two-factor check",
  admin_mfa_enrolled: "Set up an authenticator app",
  admin_mfa_locked: "Too many wrong codes",
  issue_moderated: "Moderated a report",
  role_document_viewed: "Opened a supporting document",
};

function AuditList({ logs }: { logs: AuditView[] }) {
  if (logs.length === 0) return <p className="text-[15px] text-ink-2">Nothing recorded yet.</p>;
  return (
    <ul className="border-t border-ink">
      {logs.map((l) => (
        <li key={l.id} className="grid gap-1 border-b border-rule py-3 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-6">
          <span className="text-[14px] text-ink-3 tabular-nums">{when(l.createdAt)}</span>
          <div className="min-w-0 text-[15px]">
            <p>
              <span className="font-semibold">{l.actorName}</span> · {ACTION_WORD[l.action] ?? l.action.replace(/_/g, " ")}
              <span className="text-ink-3"> ({l.targetType})</span>
            </p>
            {l.newValues ? (
              <p className="text-[14px] text-ink-2 break-words">
                {Object.entries(l.newValues)
                  .filter(([, v]) => v !== null && v !== undefined && v !== "")
                  .map(([k, v]) => `${k.replace(/_/g, " ")}: ${Array.isArray(v) ? v.join(", ") : String(v)}`)
                  .join(" · ")}
              </p>
            ) : null}
            {l.reason ? <p className="text-[14px] text-ink-2">Reason: {l.reason}</p> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

function Overview({ go }: { go: (t: TabId) => void }) {
  const { data, error } = useLoad<{ stats: Record<string, number>; recentActivity: AuditView[] }>("/api/admin/overview");
  if (error) return <Alert>{error}</Alert>;
  if (!data) return <p className="text-ink-2">Loading…</p>;
  const s = data.stats;
  const figures: Array<[string, number, TabId?]> = [
    ["Applications waiting", s.pendingApplications, "applications"],
    ["Accounts", s.totalUsers, "users"],
    ["Suspended", s.suspendedUsers, "users"],
    ["Open reports", s.openReports, "reports"],
  ];
  return (
    <div className="flex flex-col gap-10">
      <dl className="grid grid-cols-2 gap-px border-2 border-ink bg-ink lg:grid-cols-4">
        {figures.map(([label, value, tab]) => (
          <div key={label} className="bg-surface p-5">
            <dt className="text-[15px] text-ink-2">{label}</dt>
            <dd className="mt-1 font-display text-[2.5rem] leading-none font-medium tabular-nums">
              {tab ? (
                <button type="button" onClick={() => go(tab)} className="hover:underline">
                  {value}
                </button>
              ) : (
                value
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-[15px] text-ink-2">
        {s.citizens} citizens · {s.verifiers} verifiers · {s.officials} officials · {s.admins} administrators · {s.moderatedReports} moderated reports
      </p>
      <section>
        <h2 className="mb-3 font-display text-[1.5rem] font-medium">Recent admin activity</h2>
        <AuditList logs={data.recentActivity} />
      </section>
    </div>
  );
}

/* ---------------- Applications ---------------- */

interface Application {
  id: string;
  userId: string;
  applicantName?: string;
  applicantEmail?: string;
  requestedRole: "verifier" | "official";
  requestedDepartment?: string;
  designation?: string;
  organization?: string;
  registrationNo?: string;
  justification: string;
  supportingInfo?: string;
  hasDocument: boolean;
  status: string;
  createdAt: string;
  reviewedAt?: string;
  reviewerName?: string;
  decisionNotes?: string;
  isOwn?: boolean;
}

function ApplicationCard({ app, onDone }: { app: Application; onDone: () => void }) {
  const [notes, setNotes] = useState("");
  const [dept, setDept] = useState(app.requestedDepartment ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const decide = async (decision: "approved" | "rejected") => {
    if (notes.trim().length < 5) return setError("Write a note of at least 5 characters. The applicant sees it.");
    const roleWord = app.requestedRole === "official" ? "government official" : "civic verifier";
    if (decision === "approved" && !window.confirm(`Make ${app.applicantName ?? "this person"} a ${roleWord}?`)) return;
    setBusy(decision);
    setError(null);
    const r = await api(`/api/admin/role-requests/${app.id}`, {
      method: "POST",
      body: JSON.stringify({ decision, decisionNotes: notes, assignedDepartment: app.requestedRole === "official" ? dept : undefined }),
    });
    setBusy(null);
    if (r.ok) onDone();
    else setError(String(r.data.error ?? "The decision could not be saved."));
  };

  return (
    <li className="border-b border-rule py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[1.125rem] font-semibold">
          {app.applicantName ?? "Unknown"} wants to be a {app.requestedRole === "official" ? "government official" : "civic verifier"}
        </h3>
        <span className="text-[14px] text-ink-3">{when(app.createdAt)}</span>
      </div>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-[15px]">
        <dt className="text-ink-3">Email</dt>
        <dd>{app.applicantEmail ?? "—"}</dd>
        {app.requestedDepartment ? (
          <>
            <dt className="text-ink-3">Department</dt>
            <dd>{deptName(app.requestedDepartment)}</dd>
          </>
        ) : null}
        {app.organization ? (
          <>
            <dt className="text-ink-3">Organisation</dt>
            <dd>
              {app.organization}
              {app.registrationNo ? ` (reg. ${app.registrationNo})` : ""}
            </dd>
          </>
        ) : null}
        {app.designation ? (
          <>
            <dt className="text-ink-3">Job title</dt>
            <dd>{app.designation}</dd>
          </>
        ) : null}
      </dl>
      <p className="mt-3 max-w-[70ch] text-[15px] whitespace-pre-line">{app.justification}</p>
      {app.supportingInfo ? <p className="mt-2 max-w-[70ch] text-[15px] text-ink-2 whitespace-pre-line">{app.supportingInfo}</p> : null}
      {app.hasDocument ? (
        <button
          type="button"
          className="ct-link mt-2 text-[15px]"
          onClick={async () => {
            const r = await api(`/api/role-requests/${app.id}`);
            if (typeof r.data.url === "string") window.open(r.data.url, "_blank", "noopener,noreferrer");
            else setError(String(r.data.error ?? "The document could not be opened."));
          }}
        >
          Open the supporting document (link lasts 60 seconds)
        </button>
      ) : null}

      {app.status === "pending" ? (
        app.isOwn ? (
          <p className="mt-4 text-[15px] text-ink-2">This is your own application. Another administrator has to decide it.</p>
        ) : (
          <div className="mt-4 flex flex-col gap-3">
            {error ? <Alert>{error}</Alert> : null}
            {app.requestedRole === "official" ? (
              <div className="max-w-sm">
                <label htmlFor={`dept-${app.id}`} className="mb-1 block text-[15px] font-semibold">Department to assign</label>
                <select id={`dept-${app.id}`} className={field} value={dept} onChange={(e) => setDept(e.target.value)}>
                  {DEPARTMENTS.map((d) => (
                    <option key={d.id} value={d.id}>{d.shortName}</option>
                  ))}
                </select>
              </div>
            ) : null}
            <div className="max-w-xl">
              <label htmlFor={`notes-${app.id}`} className="mb-1 block text-[15px] font-semibold">Note to the applicant</label>
              <textarea id={`notes-${app.id}`} rows={2} maxLength={1000} className={`${field} py-2`} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="button" className={primary} disabled={busy !== null} onClick={() => decide("approved")}>
                {busy === "approved" ? "Approving…" : "Approve"}
              </button>
              <button type="button" className={secondary} disabled={busy !== null} onClick={() => decide("rejected")}>
                {busy === "rejected" ? "Rejecting…" : "Reject"}
              </button>
            </div>
          </div>
        )
      ) : (
        <p className="mt-3 text-[15px] text-ink-2">
          {app.status === "approved" ? "Approved" : app.status === "rejected" ? "Rejected" : "Withdrawn"}
          {app.reviewedAt ? ` ${when(app.reviewedAt)}` : ""}
          {app.reviewerName ? ` by ${app.reviewerName}` : ""}
          {app.decisionNotes ? `. Note: ${app.decisionNotes}` : ""}
        </p>
      )}
    </li>
  );
}

function Applications() {
  const [status, setStatus] = useState("pending");
  const { data, error, loading, reload } = useLoad<{ requests: Application[] }>(`/api/admin/role-requests?status=${status}`);
  return (
    <div className="flex flex-col gap-5">
      <div className="max-w-xs">
        <label htmlFor="app-status" className="mb-1 block text-[15px] font-semibold">Show</label>
        <select id="app-status" className={field} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="pending">Waiting for review</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="withdrawn">Withdrawn</option>
          <option value="all">All</option>
        </select>
      </div>
      {error ? <Alert>{error}</Alert> : null}
      {loading && !data ? <p className="text-ink-2">Loading…</p> : null}
      {data && data.requests.length === 0 ? <p className="text-[1rem] text-ink-2">No applications here.</p> : null}
      {data && data.requests.length > 0 ? (
        <ul className="border-t border-ink">
          {data.requests.map((a) => (
            <ApplicationCard key={a.id} app={a} onDone={reload} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/* ---------------- People ---------------- */

interface Person {
  id: string;
  authId: string;
  name: string;
  email: string;
  dbRole: string;
  accountStatus: string;
  departmentId?: string;
  organization?: string;
  designation?: string;
  sectorId: string;
  assignedSectorIds?: string[];
  joinedAt: string;
  isSelf: boolean;
  reportsFiled: number;
  votesCast: number;
}

function PersonEditor({ person, onDone }: { person: Person; onDone: () => void }) {
  const [role, setRole] = useState(person.dbRole === "admin" ? "admin" : person.dbRole);
  const [dept, setDept] = useState(person.departmentId ?? DEPARTMENTS[0].id);
  const [status, setStatus] = useState(person.accountStatus);
  const [sectors, setSectors] = useState<string[]>(person.assignedSectorIds ?? [person.sectorId]);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (person.isSelf) return <p className="text-[15px] text-ink-2">This is you. Another administrator has to change your account.</p>;

  const save = async () => {
    if (reason.trim().length < 5) return setError("Give a reason of at least 5 characters. It goes in the audit log.");
    const body: Json = { reason };
    if (role !== person.dbRole && role !== "admin") body.role = role;
    if (role === "official") body.departmentId = dept;
    if (role === "verifier") body.assignedSectorIds = sectors;
    if (status !== person.accountStatus) body.accountStatus = status;
    if (status === "suspended" && person.accountStatus !== "suspended" && !window.confirm(`Suspend ${person.name}? They won't be able to report, confirm or change anything.`)) return;
    setBusy(true);
    setError(null);
    const r = await api(`/api/admin/users/${person.authId}`, { method: "PATCH", body: JSON.stringify(body) });
    setBusy(false);
    if (r.ok) onDone();
    else setError(String(r.data.error ?? "The change could not be saved."));
  };

  return (
    <div className="mt-3 flex flex-col gap-4 border-l-4 border-ink bg-paper-2 p-4">
      {error ? <Alert>{error}</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`role-${person.authId}`} className="mb-1 block text-[15px] font-semibold">Role</label>
          <select id={`role-${person.authId}`} className={field} value={role} onChange={(e) => setRole(e.target.value)} disabled={person.dbRole === "admin"}>
            <option value="citizen">Citizen</option>
            <option value="verifier">Civic verifier</option>
            <option value="official">Government official</option>
            {person.dbRole === "admin" ? <option value="admin">Administrator (change with the setup script)</option> : null}
          </select>
        </div>
        <div>
          <label htmlFor={`status-${person.authId}`} className="mb-1 block text-[15px] font-semibold">Account</label>
          <select id={`status-${person.authId}`} className={field} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>
        {role === "official" ? (
          <div>
            <label htmlFor={`dept-${person.authId}`} className="mb-1 block text-[15px] font-semibold">Department</label>
            <select id={`dept-${person.authId}`} className={field} value={dept} onChange={(e) => setDept(e.target.value)}>
              {DEPARTMENTS.map((d) => (
                <option key={d.id} value={d.id}>{d.shortName}</option>
              ))}
            </select>
          </div>
        ) : null}
      </div>
      {role === "verifier" ? (
        <fieldset>
          <legend className="mb-1 text-[15px] font-semibold">Neighbourhoods this verifier inspects</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {SECTORS.map((s) => (
              <label key={s.id} className="flex min-h-10 items-center gap-2 text-[15px]">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-ink"
                  checked={sectors.includes(s.id)}
                  onChange={(e) => setSectors((cur) => (e.target.checked ? [...cur, s.id] : cur.filter((x) => x !== s.id)))}
                />
                {s.name}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <div>
        <label htmlFor={`reason-${person.authId}`} className="mb-1 block text-[15px] font-semibold">Reason (goes in the audit log)</label>
        <input id={`reason-${person.authId}`} className={field} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
      <div>
        <button type="button" className={primary} disabled={busy} onClick={save}>{busy ? "Saving…" : "Save change"}</button>
      </div>
    </div>
  );
}

function People() {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("all");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const url = `/api/admin/users?q=${encodeURIComponent(query)}&role=${role}&status=${status}&page=${page}`;
  const { data, error, loading, reload } = useLoad<{ users: Person[]; total: number; page: number; totalPages: number }>(url);

  return (
    <div className="flex flex-col gap-5">
      <form
        className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_1fr_1fr_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setQuery(q);
        }}
      >
        <div>
          <label htmlFor="people-q" className="mb-1 block text-[15px] font-semibold">Search name or email</label>
          <input id="people-q" className={field} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div>
          <label htmlFor="people-role" className="mb-1 block text-[15px] font-semibold">Role</label>
          <select id="people-role" className={field} value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}>
            <option value="all">All</option>
            <option value="citizen">Citizens</option>
            <option value="verifier">Verifiers</option>
            <option value="official">Officials</option>
            <option value="admin">Administrators</option>
          </select>
        </div>
        <div>
          <label htmlFor="people-status" className="mb-1 block text-[15px] font-semibold">Account</label>
          <select id="people-status" className={field} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="all">All</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>
        <button type="submit" className={secondary}>Search</button>
      </form>
      {error ? <Alert>{error}</Alert> : null}
      {loading && !data ? <p className="text-ink-2">Loading…</p> : null}
      {data ? (
        <>
          <p className="text-[15px] text-ink-2">{data.total} {data.total === 1 ? "person" : "people"}</p>
          <ul className="border-t border-ink">
            {data.users.map((p) => (
              <li key={p.authId} className="border-b border-rule py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[1.0625rem] font-semibold">
                      {p.name} {p.isSelf ? <span className="font-normal text-ink-3">(you)</span> : null}
                    </p>
                    <p className="text-[15px] text-ink-2 break-all">{p.email}</p>
                    <p className="text-[15px]">
                      {ROLE_WORD[p.dbRole] ?? p.dbRole}
                      {p.departmentId ? ` · ${deptName(p.departmentId)}` : ""}
                      {p.organization ? ` · ${p.organization}` : ""}
                      {" · "}
                      <span className={p.accountStatus === "suspended" ? "font-semibold text-gap" : ""}>{p.accountStatus === "suspended" ? "Suspended" : "Active"}</span>
                    </p>
                    <p className="text-[14px] text-ink-3">
                      {sectorName(p.sectorId)} · joined {p.joinedAt} · {p.reportsFiled} reports · {p.votesCast} confirmations
                    </p>
                  </div>
                  <button type="button" className={secondary} aria-expanded={open === p.authId} onClick={() => setOpen(open === p.authId ? null : p.authId)}>
                    {open === p.authId ? "Close" : "Change"}
                  </button>
                </div>
                {open === p.authId ? (
                  <PersonEditor
                    person={p}
                    onDone={() => {
                      setOpen(null);
                      reload();
                    }}
                  />
                ) : null}
              </li>
            ))}
          </ul>
          {data.totalPages > 1 ? (
            <div className="flex items-center gap-4">
              <button type="button" className={secondary} disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
              <span className="text-[15px]">Page {data.page} of {data.totalPages}</span>
              <button type="button" className={secondary} disabled={page >= data.totalPages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

/* ---------------- Reports ---------------- */

interface ReportRow {
  id: string;
  code: string;
  title: string;
  location: string;
  status: string;
  departmentId: string;
  reportedBy: string | null;
  reportedAt: string;
  version: number;
  moderation: { status: string; reason: string; duplicateOfIssueId?: string } | null;
}

const MOD_WORD: Record<string, string> = { active: "No moderation", flagged: "Flagged for checking", spam: "Spam", duplicate: "Duplicate", archived: "Archived" };

function ReportEditor({ report, onDone }: { report: ReportRow; onDone: () => void }) {
  const [mod, setMod] = useState(report.moderation?.status ?? "active");
  const [dept, setDept] = useState(report.departmentId);
  const [dup, setDup] = useState(report.moderation?.duplicateOfIssueId ?? "");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    const body: Json = { reason, expectedVersion: report.version };
    if (mod !== (report.moderation?.status ?? "active")) body.moderationStatus = mod;
    if (dept !== report.departmentId) body.departmentId = dept;
    if (mod === "duplicate") body.duplicateOfIssueId = dup;
    setBusy(true);
    setError(null);
    const r = await api(`/api/admin/issues/${report.id}`, { method: "PATCH", body: JSON.stringify(body) });
    setBusy(false);
    if (r.ok) onDone();
    else setError(String(r.data.error ?? "The change could not be saved."));
  };
  return (
    <div className="mt-3 flex flex-col gap-4 border-l-4 border-ink bg-paper-2 p-4">
      {error ? <Alert>{error}</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`mod-${report.id}`} className="mb-1 block text-[15px] font-semibold">Moderation</label>
          <select id={`mod-${report.id}`} className={field} value={mod} onChange={(e) => setMod(e.target.value)}>
            {Object.entries(MOD_WORD).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`rdept-${report.id}`} className="mb-1 block text-[15px] font-semibold">Department</label>
          <select id={`rdept-${report.id}`} className={field} value={dept} onChange={(e) => setDept(e.target.value)}>
            {DEPARTMENTS.map((d) => (
              <option key={d.id} value={d.id}>{d.shortName}</option>
            ))}
          </select>
        </div>
        {mod === "duplicate" ? (
          <div>
            <label htmlFor={`dup-${report.id}`} className="mb-1 block text-[15px] font-semibold">Original report ID (for example ISS-003)</label>
            <input id={`dup-${report.id}`} className={field} value={dup} onChange={(e) => setDup(e.target.value.trim())} />
          </div>
        ) : null}
      </div>
      <div>
        <label htmlFor={`rreason-${report.id}`} className="mb-1 block text-[15px] font-semibold">Reason (shown on the report and in the audit log)</label>
        <input id={`rreason-${report.id}`} className={field} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
      <div>
        <button type="button" className={primary} disabled={busy} onClick={save}>{busy ? "Saving…" : "Save change"}</button>
      </div>
    </div>
  );
}

function Reports() {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [mod, setMod] = useState("all");
  const [open, setOpen] = useState<string | null>(null);
  const { data, error, loading, reload } = useLoad<{ issues: ReportRow[]; total: number }>(`/api/admin/issues?q=${encodeURIComponent(query)}&moderation=${mod}`);
  return (
    <div className="flex flex-col gap-5">
      <form className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_1fr_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); setQuery(q); }}>
        <div>
          <label htmlFor="rep-q" className="mb-1 block text-[15px] font-semibold">Search reports</label>
          <input id="rep-q" className={field} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div>
          <label htmlFor="rep-mod" className="mb-1 block text-[15px] font-semibold">Moderation</label>
          <select id="rep-mod" className={field} value={mod} onChange={(e) => setMod(e.target.value)}>
            <option value="all">All</option>
            {Object.entries(MOD_WORD).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </div>
        <button type="submit" className={secondary}>Search</button>
      </form>
      {error ? <Alert>{error}</Alert> : null}
      {loading && !data ? <p className="text-ink-2">Loading…</p> : null}
      {data ? (
        <>
          <p className="text-[15px] text-ink-2">{data.total} reports</p>
          <ul className="border-t border-ink">
            {data.issues.map((r) => (
              <li key={r.id} className="border-b border-rule py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[1.0625rem] font-semibold">
                      <Link href={`/civic-issues/${r.id}`} className="hover:underline">{r.title}</Link>
                    </p>
                    <p className="text-[15px] text-ink-2">
                      {r.code} · {r.location} · {deptName(r.departmentId)} · {r.status}
                      {r.reportedBy ? ` · by ${r.reportedBy}` : ""}
                    </p>
                    {r.moderation && r.moderation.status !== "active" ? (
                      <p className="text-[15px] font-semibold text-gap">
                        {MOD_WORD[r.moderation.status]}: {r.moderation.reason}
                      </p>
                    ) : null}
                  </div>
                  <button type="button" className={secondary} aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>
                    {open === r.id ? "Close" : "Moderate"}
                  </button>
                </div>
                {open === r.id ? <ReportEditor report={r} onDone={() => { setOpen(null); reload(); }} /> : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}

/* ---------------- Audit log ---------------- */

function Audit() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState("all");
  const { data, error } = useLoad<{ logs: AuditView[]; total: number; page: number; totalPages: number }>(`/api/admin/audit-logs?page=${page}&action=${action}`);
  return (
    <div className="flex flex-col gap-5">
      <p className="max-w-[70ch] text-[15px] text-ink-2">
        Every role change, decision, moderation and admin sign-in. The database refuses edits and deletes to this log, even with the server key.
      </p>
      <div className="max-w-sm">
        <label htmlFor="audit-action" className="mb-1 block text-[15px] font-semibold">Show</label>
        <select id="audit-action" className={field} value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}>
          <option value="all">Everything</option>
          {Object.entries(ACTION_WORD).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </div>
      {error ? <Alert>{error}</Alert> : null}
      {data ? (
        <>
          <AuditList logs={data.logs} />
          {data.totalPages > 1 ? (
            <div className="flex items-center gap-4">
              <button type="button" className={secondary} disabled={page <= 1} onClick={() => setPage(page - 1)}>Newer</button>
              <span className="text-[15px]">Page {data.page} of {data.totalPages}</span>
              <button type="button" className={secondary} disabled={page >= data.totalPages} onClick={() => setPage(page + 1)}>Older</button>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

/* ---------------- System ---------------- */

function SystemHealth() {
  const { data, error, loading, reload } = useLoad<{ checkedAt: string; allOk: boolean; probes: Array<{ name: string; ok: boolean; latencyMs?: number; detail: string }> }>("/api/admin/health");
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" className={secondary} onClick={() => reload()} disabled={loading}>{loading ? "Checking…" : "Check again"}</button>
        {data ? <span className="text-[15px] text-ink-2">Checked {when(data.checkedAt)}</span> : null}
      </div>
      {error ? <Alert>{error}</Alert> : null}
      {data ? (
        <ul className="border-t border-ink">
          {data.probes.map((p) => (
            <li key={p.name} className="grid gap-1 border-b border-rule py-3 sm:grid-cols-[14rem_6rem_minmax(0,1fr)] sm:gap-6">
              <span className="font-semibold">{p.name}</span>
              <span className={p.ok ? "text-ink" : "font-semibold text-gap"}>{p.ok ? "Working" : "Problem"}</span>
              <span className="text-[15px] text-ink-2">
                {p.detail}
                {typeof p.latencyMs === "number" ? ` · ${p.latencyMs} ms` : ""}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/* ---------------- Shell ---------------- */

export default function AdminConsole({ adminName, initialTab }: { adminName: string; initialTab: string }) {
  const [tab, setTab] = useState<TabId>(TABS.some((t) => t.id === initialTab) ? (initialTab as TabId) : "overview");
  const go = (t: TabId) => {
    setTab(t);
    window.history.replaceState(null, "", t === "overview" ? "/admin" : `/admin?tab=${t}`);
  };
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(2rem,1.6rem+1.5vw,2.75rem)] leading-tight font-medium">Admin console</h1>
          <p className="mt-1 text-[1.0625rem] text-ink-2">Signed in as {adminName}, with two-factor check.</p>
        </div>
        <button
          type="button"
          className={secondary}
          onClick={async () => {
            await api("/api/auth/logout", { method: "POST" });
            window.location.assign("/");
          }}
        >
          Sign out
        </button>
      </div>
      <nav aria-label="Admin sections" className="flex flex-wrap gap-x-6 gap-y-1 border-b border-rule text-[1rem] font-semibold">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => go(t.id)}
            aria-current={tab === t.id ? "page" : undefined}
            className="-mb-px min-h-11 border-b-2 border-transparent text-ink-3 aria-[current=page]:border-ink aria-[current=page]:text-ink"
          >
            {t.label}
          </button>
        ))}
      </nav>
      {tab === "overview" ? <Overview go={go} /> : null}
      {tab === "applications" ? <Applications /> : null}
      {tab === "users" ? <People /> : null}
      {tab === "reports" ? <Reports /> : null}
      {tab === "audit" ? <Audit /> : null}
      {tab === "system" ? <SystemHealth /> : null}
    </div>
  );
}
