"use client";

import { useState } from "react";
import Link from "next/link";
import { SECTORS } from "@/data";
import { safeNextPath } from "@/lib/auth-helpers";
import { ROLE_COPY, roleHome } from "@/lib/role-home";
import { USER_ROLE_LABELS, type PublicUser, type UserRole } from "@/types/citytrace";
import SignOutButton from "./SignOutButton";

/**
 * Sign in and create an account, in the plain public-service style: big
 * labels, big fields, one action per screen.
 *
 * Creating an account never asks for a role. Everyone starts as a citizen;
 * verifiers and officials apply afterwards and an administrator approves.
 */

export interface DemoAccountOption {
  id: string;
  name: string;
  role: UserRole;
  detail: string;
}

const fieldClass =
  "block w-full min-h-13 rounded-ctl border-2 border-ink bg-surface px-4 text-[1.0625rem] text-ink placeholder:text-ink-3 aria-[invalid=true]:border-gap";

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 text-[15px] font-semibold text-gap">
      {message}
    </p>
  );
}

export default function AuthForm({
  mode,
  initialNext,
  currentUser,
  demoAccounts = [],
  linkError = false,
}: {
  mode: "login" | "register";
  initialNext?: string;
  currentUser: PublicUser | null;
  /** One-click demo accounts; empty when the site has them switched off. */
  demoAccounts?: DemoAccountOption[];
  /** An email link (confirmation or reset) was expired or already used. */
  linkError?: boolean;
}) {
  const destinationFor = (user: PublicUser) => (initialNext ? safeNextPath(initialNext) : roleHome(user.role));
  const nextQuery = initialNext ? `?next=${encodeURIComponent(safeNextPath(initialNext))}` : "";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [sectorId, setSectorId] = useState(SECTORS[0].id);
  const [submitting, setSubmitting] = useState(false);
  const [demoBusy, setDemoBusy] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(
    linkError ? "That email link has expired or was already used. Sign in, or ask for a new link." : null
  );
  const [checkEmail, setCheckEmail] = useState<string | null>(null);

  if (currentUser) {
    return (
      <div className="border-2 border-ink bg-surface p-7">
        <h1 className="font-display text-[2rem] leading-tight font-medium">You are signed in</h1>
        <p className="mt-2 text-[1.0625rem] text-ink-2">
          As <strong className="font-semibold text-ink">{currentUser.name}</strong> ({USER_ROLE_LABELS[currentUser.role]}).
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Link
            href={roleHome(currentUser.role)}
            className="inline-flex min-h-13 items-center rounded-ctl bg-ink px-6 text-[1.0625rem] font-semibold text-paper hover:bg-ink-2"
          >
            Go to {ROLE_COPY[currentUser.role].homeLabel}
          </Link>
          <SignOutButton />
        </div>
      </div>
    );
  }

  if (checkEmail) {
    return (
      <div className="border-2 border-ink bg-surface p-7" role="status">
        <h1 className="font-display text-[2rem] leading-tight font-medium">Check your email</h1>
        <p className="mt-3 text-[1.0625rem] leading-relaxed text-ink-2">{checkEmail}</p>
        <p className="mt-3 text-[15px] text-ink-3">The link works once. If nothing arrives in a few minutes, look in your spam folder.</p>
        <Link href={`/login${nextQuery}`} className="ct-link mt-6 inline-block text-[1.0625rem]">
          Go to sign in
        </Link>
      </div>
    );
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setFormError(null);
    try {
      const response = await fetch(mode === "login" ? "/api/auth/login" : "/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "login" ? { email, password } : { name, email, password, sectorId }),
      });
      const payload = (await response.json()) as {
        user?: PublicUser;
        status?: "signed_in" | "check_email";
        message?: string;
        error?: string;
        fields?: Record<string, string>;
      };
      if (!response.ok) {
        setFieldErrors(payload.fields ?? {});
        setFormError(payload.error ?? `Something went wrong (HTTP ${response.status}).`);
        return;
      }
      if (payload.status === "check_email") {
        setCheckEmail(payload.message ?? "We sent you a confirmation link.");
        return;
      }
      window.location.assign(payload.user ? destinationFor(payload.user) : initialNext ? safeNextPath(initialNext) : "/my");
    } catch {
      setFormError("Could not reach CityTrace. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const signInDemo = async (account: DemoAccountOption) => {
    setDemoBusy(account.id);
    setFormError(null);
    try {
      const response = await fetch("/api/auth/demo-switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: account.id }),
      });
      const payload = (await response.json()) as { user?: PublicUser | null; error?: string };
      if (!response.ok || !payload.user) {
        setFormError(payload.error ?? "Demo sign-in failed.");
        return;
      }
      window.location.assign(destinationFor(payload.user));
    } catch {
      setFormError("Could not reach CityTrace. Check your connection and try again.");
    } finally {
      setDemoBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-10">
      <div className="border-2 border-ink bg-surface p-6 sm:p-8">
        <nav aria-label="Sign in or create an account" className="mb-7 flex gap-6 border-b border-rule text-[1.0625rem] font-semibold">
          <Link
            href={`/login${nextQuery}`}
            aria-current={mode === "login" ? "page" : undefined}
            className="-mb-px border-b-2 border-transparent pb-3 text-ink-3 aria-[current=page]:border-ink aria-[current=page]:text-ink"
          >
            Sign in
          </Link>
          <Link
            href={`/register${nextQuery}`}
            aria-current={mode === "register" ? "page" : undefined}
            className="-mb-px border-b-2 border-transparent pb-3 text-ink-3 aria-[current=page]:border-ink aria-[current=page]:text-ink"
          >
            Create an account
          </Link>
        </nav>

        <h1 className="font-display text-[2rem] leading-tight font-medium">
          {mode === "login" ? "Sign in" : "Create your account"}
        </h1>
        {mode === "register" ? (
          <p className="mt-2 text-[1.0625rem] text-ink-2">It&apos;s free. Every new account is a citizen account.</p>
        ) : null}

        {formError ? (
          <div role="alert" className="mt-6 border-l-4 border-gap bg-gap-soft px-4 py-3 text-[1.0625rem] font-semibold text-ink">
            {formError}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="mt-7 flex flex-col gap-6">
          {mode === "register" ? (
            <div>
              <label htmlFor="auth-name" className="mb-1.5 block text-[1.0625rem] font-semibold">
                Your name
              </label>
              <input
                id="auth-name"
                className={fieldClass}
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                required
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? "auth-name-error" : undefined}
              />
              <FieldError id="auth-name-error" message={fieldErrors.name} />
            </div>
          ) : null}

          <div>
            <label htmlFor="auth-email" className="mb-1.5 block text-[1.0625rem] font-semibold">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              className={fieldClass}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              inputMode="email"
              required
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? "auth-email-error" : undefined}
            />
            <FieldError id="auth-email-error" message={fieldErrors.email} />
          </div>

          <div>
            <label htmlFor="auth-password" className="mb-1.5 block text-[1.0625rem] font-semibold">
              Password
            </label>
            {mode === "register" ? (
              <p id="auth-password-hint" className="mb-1.5 text-[15px] text-ink-2">
                At least 8 characters, with a letter and a number.
              </p>
            ) : null}
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                className={`${fieldClass} pr-24`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                required
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={
                  [mode === "register" ? "auth-password-hint" : "", fieldErrors.password ? "auth-password-error" : ""]
                    .filter(Boolean)
                    .join(" ") || undefined
                }
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute inset-y-0 right-2 my-auto h-9 rounded-ctl px-3 text-[15px] font-semibold text-ink hover:bg-paper-2"
                aria-pressed={showPassword}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            <FieldError id="auth-password-error" message={fieldErrors.password} />
            {mode === "login" ? (
              <Link href="/forgot-password" className="ct-link mt-2 inline-block text-[15px]">
                Forgot your password?
              </Link>
            ) : null}
          </div>

          {mode === "register" ? (
            <div>
              <label htmlFor="auth-sector" className="mb-1.5 block text-[1.0625rem] font-semibold">
                Your neighbourhood
              </label>
              <p id="auth-sector-hint" className="mb-1.5 text-[15px] text-ink-2">
                We use this to show you problems near you. You can change it later.
              </p>
              <select
                id="auth-sector"
                className={fieldClass}
                value={sectorId}
                onChange={(e) => setSectorId(e.target.value)}
                aria-describedby="auth-sector-hint"
              >
                {SECTORS.map((sector) => (
                  <option key={sector.id} value={sector.id}>
                    {sector.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-13 w-full items-center justify-center rounded-ctl bg-ink px-6 text-[1.0625rem] font-semibold text-paper hover:bg-ink-2 disabled:opacity-60 sm:w-auto"
            >
              {submitting ? (mode === "login" ? "Signing in…" : "Creating your account…") : mode === "login" ? "Sign in" : "Create account"}
            </button>
          </div>
        </form>

        {mode === "register" ? (
          <p className="mt-7 border-t border-rule pt-5 text-[15px] leading-relaxed text-ink-2">
            Work for a civic organisation or the city? Create your account first, then apply for a verifier or
            official role from your profile. An administrator checks every application.
          </p>
        ) : null}
      </div>

      {mode === "login" && demoAccounts.length > 0 ? (
        <section aria-labelledby="demo-title">
          <h2 id="demo-title" className="font-display text-[1.5rem] font-medium">
            Try a demo account
          </h2>
          <p className="mt-1 text-[15px] text-ink-2">
            Ready-made accounts for each role, with made-up records. One click signs you in.
          </p>
          <ul className="mt-4 border-t border-ink">
            {demoAccounts.map((account) => (
              <li key={account.id} className="border-b border-rule">
                <button
                  type="button"
                  onClick={() => signInDemo(account)}
                  disabled={demoBusy !== null}
                  className="group grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-4 text-left disabled:opacity-60"
                >
                  <span>
                    <span className="block text-[1.0625rem] font-semibold group-hover:underline">
                      {USER_ROLE_LABELS[account.role]}: {account.name}
                    </span>
                    <span className="block text-[15px] text-ink-3">{account.detail}</span>
                  </span>
                  <span className="text-[15px] font-semibold text-ink">
                    {demoBusy === account.id ? "Signing in…" : "Sign in"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
