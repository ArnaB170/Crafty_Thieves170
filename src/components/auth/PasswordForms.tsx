"use client";

import { useState } from "react";
import Link from "next/link";

/** Ask for a reset link, and choose a new password. Same plain style as sign-in. */

const fieldClass =
  "block w-full min-h-13 rounded-ctl border-2 border-ink bg-surface px-4 text-[1.0625rem] text-ink placeholder:text-ink-3 aria-[invalid=true]:border-gap";
const buttonClass =
  "inline-flex min-h-13 w-full items-center justify-center rounded-ctl bg-ink px-6 text-[1.0625rem] font-semibold text-paper hover:bg-ink-2 disabled:opacity-60 sm:w-auto";

function Card({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <div className="border-2 border-ink bg-surface p-6 sm:p-8">
      <h1 className="font-display text-[2rem] leading-tight font-medium">{title}</h1>
      {intro ? <p className="mt-2 text-[1.0625rem] text-ink-2">{intro}</p> : null}
      {children}
    </div>
  );
}

function Alert({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className="mt-6 border-l-4 border-gap bg-gap-soft px-4 py-3 text-[1.0625rem] font-semibold text-ink">
      {children}
    </div>
  );
}

async function postJson(url: string, body: unknown): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, data };
  } catch {
    return { ok: false, data: { error: "Could not reach CityTrace. Check your connection and try again." } };
  }
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  if (sent) {
    return (
      <Card title="Check your email">
        <p role="status" className="mt-3 text-[1.0625rem] leading-relaxed text-ink-2">{sent}</p>
        <p className="mt-3 text-[15px] text-ink-3">The link works once and expires after an hour. Look in your spam folder if nothing arrives.</p>
        <Link href="/login" className="ct-link mt-6 inline-block text-[1.0625rem]">Back to sign in</Link>
      </Card>
    );
  }

  return (
    <Card title="Forgot your password?" intro="Enter the email you signed up with. We'll send a link to choose a new password.">
      {error ? <Alert>{error}</Alert> : null}
      <form
        noValidate
        className="mt-7 flex flex-col gap-6"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          const { ok, data } = await postJson("/api/auth/forgot-password", { email });
          setBusy(false);
          if (ok) setSent(String(data.message ?? "Check your email."));
          else setError(String(data.error ?? "Something went wrong. Try again."));
        }}
      >
        <div>
          <label htmlFor="forgot-email" className="mb-1.5 block text-[1.0625rem] font-semibold">Email</label>
          <input id="forgot-email" type="email" inputMode="email" autoComplete="email" required className={fieldClass} value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <button type="submit" disabled={busy} className={buttonClass}>{busy ? "Sending…" : "Send reset link"}</button>
        </div>
      </form>
      <Link href="/login" className="ct-link mt-7 inline-block text-[15px]">Back to sign in</Link>
    </Card>
  );
}

export function ResetPasswordForm({ email, nextHref = "/profile" }: { email: string; nextHref?: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <Card title="Password changed">
        <p role="status" className="mt-3 text-[1.0625rem] text-ink-2">Use your new password next time you sign in.</p>
        <Link href={nextHref} className="mt-6 inline-flex min-h-13 items-center rounded-ctl bg-ink px-6 text-[1.0625rem] font-semibold text-paper hover:bg-ink-2">Continue</Link>
      </Card>
    );
  }

  const mismatch = confirm.length > 0 && confirm !== password;
  return (
    <Card title="Choose a new password" intro={`For ${email}.`}>
      {error ? <Alert>{error}</Alert> : null}
      <form
        noValidate
        className="mt-7 flex flex-col gap-6"
        onSubmit={async (e) => {
          e.preventDefault();
          if (password !== confirm) {
            setError("The two passwords don't match.");
            return;
          }
          setBusy(true);
          setError(null);
          const { ok, data } = await postJson("/api/auth/reset-password", { password });
          setBusy(false);
          if (ok) setDone(true);
          else setError(String(data.error ?? "Your password could not be changed."));
        }}
      >
        <div>
          <label htmlFor="new-password" className="mb-1.5 block text-[1.0625rem] font-semibold">New password</label>
          <p id="new-password-hint" className="mb-1.5 text-[15px] text-ink-2">At least 8 characters, with a letter and a number.</p>
          <div className="relative">
            <input id="new-password" type={show ? "text" : "password"} autoComplete="new-password" aria-describedby="new-password-hint" className={`${fieldClass} pr-24`} value={password} onChange={(e) => setPassword(e.target.value)} />
            <button type="button" onClick={() => setShow((v) => !v)} aria-pressed={show} className="absolute inset-y-0 right-2 my-auto h-9 rounded-ctl px-3 text-[15px] font-semibold text-ink hover:bg-paper-2">{show ? "Hide" : "Show"}</button>
          </div>
        </div>
        <div>
          <label htmlFor="confirm-password" className="mb-1.5 block text-[1.0625rem] font-semibold">Type it again</label>
          <input id="confirm-password" type={show ? "text" : "password"} autoComplete="new-password" aria-invalid={mismatch} aria-describedby={mismatch ? "confirm-password-error" : undefined} className={fieldClass} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          {mismatch ? <p id="confirm-password-error" className="mt-1.5 text-[15px] font-semibold text-gap">The two passwords don&apos;t match.</p> : null}
        </div>
        <div>
          <button type="submit" disabled={busy} className={buttonClass}>{busy ? "Saving…" : "Change password"}</button>
        </div>
      </form>
    </Card>
  );
}
