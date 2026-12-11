"use client";

import { useEffect, useState } from "react";

/**
 * Administrator sign-in: password, then a 6-digit code from an authenticator
 * app. The first time, the administrator scans a QR code to set the app up.
 */

type Step = "password" | "enroll" | "challenge";

const field =
  "block w-full min-h-13 rounded-ctl border-2 border-ink bg-surface px-4 text-[1.0625rem] text-ink placeholder:text-ink-3";
const primary =
  "inline-flex min-h-13 w-full items-center justify-center rounded-ctl bg-ink px-6 text-[1.0625rem] font-semibold text-paper hover:bg-ink-2 disabled:opacity-60 sm:w-auto";

async function post(url: string, body: unknown) {
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { ok: res.ok, data: (await res.json().catch(() => ({}))) as Record<string, unknown> };
  } catch {
    return { ok: false, data: { error: "Could not reach CityTrace. Check your connection." } };
  }
}

export default function AdminLogin({ initialStep = "password" }: { initialStep?: Step }) {
  const [step, setStep] = useState<Step>(initialStep);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [enrollment, setEnrollment] = useState<{ factorId: string; qr: string; secret: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyEnrollment = (ok: boolean, data: Record<string, unknown>) => {
    if (ok && typeof data.factorId === "string") {
      setEnrollment({ factorId: data.factorId, qr: String(data.qrCodeSvg ?? ""), secret: String(data.secret ?? "") });
    } else if (String(data.error ?? "").includes("already set up")) {
      setStep("challenge");
    } else {
      setError(String(data.error ?? "Set-up could not start."));
    }
  };

  const startEnrollment = async () => {
    setStep("enroll");
    setBusy(true);
    setError(null);
    const { ok, data } = await post("/api/admin/auth/mfa", { action: "enroll" });
    setBusy(false);
    applyEnrollment(ok, data);
  };

  // Arriving already signed in but without an authenticator: start set-up once.
  useEffect(() => {
    if (initialStep !== "enroll") return;
    let cancelled = false;
    void post("/api/admin/auth/mfa", { action: "enroll" }).then(({ ok, data }) => {
      if (!cancelled) applyEnrollment(ok, data);
    });
    return () => {
      cancelled = true;
    };
  }, [initialStep]);

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { ok, data } = await post("/api/admin/auth/mfa", { action: "verify", code, factorId: enrollment?.factorId });
    setBusy(false);
    if (ok) window.location.assign("/admin");
    else {
      setError(String(data.error ?? "That code didn't work."));
      setCode("");
    }
  };

  return (
    <div className="mx-auto max-w-xl border-2 border-ink bg-surface p-6 sm:p-8">
      <h1 className="font-display text-[2rem] leading-tight font-medium">
        {step === "password" ? "Administrator sign-in" : step === "enroll" ? "Set up your authenticator app" : "Enter your code"}
      </h1>
      <p className="mt-2 text-[1.0625rem] text-ink-2">
        {step === "password"
          ? "For people who manage CityTrace accounts. Everyone else signs in on the normal sign-in page."
          : step === "enroll"
            ? "The admin console needs a second step. Scan this code with an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password and others), then enter the 6-digit code it shows."
            : "Open your authenticator app and enter the 6-digit code for CityTrace."}
      </p>

      {error ? (
        <div role="alert" className="mt-6 border-l-4 border-gap bg-gap-soft px-4 py-3 text-[1.0625rem] font-semibold text-ink">
          {error}
        </div>
      ) : null}

      {step === "password" ? (
        <form
          noValidate
          className="mt-7 flex flex-col gap-6"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            const { ok, data } = await post("/api/admin/auth/login", { email, password });
            setBusy(false);
            setPassword("");
            if (!ok) return setError(String(data.error ?? "Sign-in failed."));
            if (data.mfaState === "verified") window.location.assign("/admin");
            else if (data.mfaState === "enroll_required") void startEnrollment();
            else setStep("challenge");
          }}
        >
          <div>
            <label htmlFor="admin-email" className="mb-1.5 block text-[1.0625rem] font-semibold">Email</label>
            <input id="admin-email" type="email" autoComplete="username" className={field} value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label htmlFor="admin-password" className="mb-1.5 block text-[1.0625rem] font-semibold">Password</label>
            <input id="admin-password" type="password" autoComplete="current-password" className={field} value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div>
            <button type="submit" disabled={busy} className={primary}>{busy ? "Signing in…" : "Continue"}</button>
          </div>
        </form>
      ) : (
        <form noValidate className="mt-7 flex flex-col gap-6" onSubmit={verify}>
          {step === "enroll" ? (
            enrollment ? (
              <div className="flex flex-col items-start gap-4 sm:flex-row">
                {enrollment.qr ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={enrollment.qr} alt="QR code to add CityTrace to your authenticator app" width={180} height={180} className="border border-rule bg-white p-2" />
                ) : null}
                <div className="text-[15px] text-ink-2">
                  <p>Can&apos;t scan? Type this key into the app instead:</p>
                  <p className="mt-2 font-mono text-[15px] break-all text-ink select-all">{enrollment.secret}</p>
                </div>
              </div>
            ) : (
              <p className="text-[1rem] text-ink-2">Preparing your QR code…</p>
            )
          ) : null}
          <div>
            <label htmlFor="admin-code" className="mb-1.5 block text-[1.0625rem] font-semibold">6-digit code</label>
            <input
              id="admin-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={6}
              className={`${field} max-w-[12rem] text-center font-mono text-[1.5rem] tracking-[0.3em]`}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            />
          </div>
          <div>
            <button type="submit" disabled={busy || code.length !== 6 || (step === "enroll" && !enrollment)} className={primary}>
              {busy ? "Checking…" : "Verify and open the console"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
