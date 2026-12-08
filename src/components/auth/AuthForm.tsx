"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  Info,
  Loader2,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import { SECTORS } from "@/data";
import { safeNextPath } from "@/lib/auth-helpers";
import { DEPARTMENTS } from "@/lib/departments";
import { ROLE_COPY, roleHome } from "@/lib/role-home";
import type { PublicUser, UserRole } from "@/types/citytrace";
import { RolePill, UserAvatar } from "@/components/ui/UserAvatar";
import SignOutButton from "./SignOutButton";

const ROLE_OPTIONS: {
  value: UserRole;
  title: string;
  subtitle: string;
  icon: typeof Users;
}[] = [
  {
    value: "citizen",
    title: ROLE_COPY.citizen.title,
    subtitle: ROLE_COPY.citizen.oneLine,
    icon: Users,
  },
  {
    value: "verifier",
    title: ROLE_COPY.verifier.title,
    subtitle: ROLE_COPY.verifier.oneLine,
    icon: ShieldCheck,
  },
  {
    value: "official",
    title: ROLE_COPY.official.title,
    subtitle: ROLE_COPY.official.oneLine,
    icon: Building2,
  },
];

const DEMO_ACCOUNTS: {
  email: string;
  name: string;
  initials: string;
  color: string;
  role: UserRole;
  sectorLabel: string;
}[] = [
  {
    email: "farhana@citytrace.demo",
    name: "Farhana Rahman",
    initials: "FR",
    color: "#007AFF",
    role: "citizen",
    sectorLabel: "S04 · Citizen",
  },
  {
    email: "nusrat@citytrace.demo",
    name: "Nusrat Jahan",
    initials: "NJ",
    color: "#AF52DE",
    role: "verifier",
    sectorLabel: "S06 · Verifier",
  },
  {
    email: "mahmudul@citytrace.demo",
    name: "Engr. Mahmudul Hasan",
    initials: "MH",
    color: "#FF9500",
    role: "official",
    sectorLabel: "Roads & Safety",
  },
  {
    email: "rafiqul@citytrace.demo",
    name: "Engr. Rafiqul Islam",
    initials: "RI",
    color: "#E67E22",
    role: "official",
    sectorLabel: "Drainage & Water",
  },
];

function passwordStrength(password: string): {
  level: 0 | 1 | 2 | 3;
  label: string;
  color: string;
} {
  if (!password) return { level: 0, label: "", color: "bg-black/[0.08]" };
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 10) score += 1;
  if (/[A-Z]/.test(password) && /[0-9!@#$%^&*]/.test(password)) score += 1;
  if (score <= 1) return { level: 1, label: "Weak", color: "bg-gap" };
  if (score === 2) return { level: 2, label: "Fair", color: "bg-st-open" };
  return { level: 3, label: "Strong", color: "bg-st-fixed" };
}

export default function AuthForm({
  mode,
  initialNext,
  currentUser,
}: {
  mode: "login" | "register";
  initialNext?: string;
  currentUser: PublicUser | null;
}) {
  // With no explicit "next" page, every role lands on its own home.
  const destinationFor = (user: PublicUser) =>
    initialNext ? safeNextPath(initialNext) : roleHome(user.role);
  const nextQuery = initialNext ? `?next=${encodeURIComponent(safeNextPath(initialNext))}` : "";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>("citizen");
  const [sectorId, setSectorId] = useState(SECTORS[0].id);
  const [departmentId, setDepartmentId] = useState(DEPARTMENTS[0].id);
  const [organization, setOrganization] = useState("");
  const [registrationNo, setRegistrationNo] = useState("");
  const [designation, setDesignation] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [demoBusyEmail, setDemoBusyEmail] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  if (currentUser) {
    return (
      <div className="ct-glass ct-fade-up rounded-card p-6 sm:p-8">
        <div className="flex items-center gap-3.5 border-b border-black/[0.06] pb-5">
          <UserAvatar
            initials={currentUser.initials}
            color={currentUser.avatarColor}
            size="lg"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-[17px] font-semibold text-ink">
                {currentUser.name}
              </p>
              <RolePill role={currentUser.role} />
            </div>
            <p className="mt-0.5 truncate text-[13px] text-ink-3">
              {currentUser.email}
            </p>
          </div>
        </div>

        <p className="mt-5 text-[14px] leading-relaxed text-ink-2">
          Your civic session is active. Every complaint you file, confirmation vote you cast,
          and status note you submit is attributed to your public identity.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-2.5">
          <Link
            href={roleHome(currentUser.role)}
            className="inline-flex items-center gap-1.5 rounded-full bg-ink px-5 py-2.5 text-[13.5px] font-semibold text-white transition-all hover:bg-ink-2 active:scale-[0.98]"
          >
            <UserCheck className="h-4 w-4" />
            Go to {ROLE_COPY[currentUser.role].homeLabel}
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-4 py-2.5 text-[13.5px] font-medium text-ink transition-colors hover:bg-paper-2"
          >
            Dashboard
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <SignOutButton label="Switch account" />
        </div>
      </div>
    );
  }

  const strength = passwordStrength(password);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setFormError(null);

    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const body =
        mode === "login"
          ? { email, password }
          : {
              name,
              email,
              password,
              role,
              sectorId,
              ...(role === "official" ? { departmentId, designation } : {}),
              ...(role === "verifier" ? { organization, registrationNo } : {}),
            };

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const payload = (await response.json()) as {
        user?: PublicUser;
        error?: string;
        fields?: Record<string, string>;
      };

      if (!response.ok || !payload.user) {
        setFieldErrors(payload.fields ?? {});
        setFormError(payload.error ?? `Request failed with HTTP ${response.status}.`);
        return;
      }

      window.location.assign(destinationFor(payload.user));
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "Network error.");
    } finally {
      setSubmitting(false);
    }
  };

  const signInDemo = async (demoEmail: string) => {
    setDemoBusyEmail(demoEmail);
    setFormError(null);
    setFieldErrors({});
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: demoEmail, password: "citytrace123" }),
      });
      const payload = (await response.json()) as { user?: PublicUser; error?: string };
      if (!response.ok || !payload.user) {
        setFormError(payload.error ?? "Demo sign-in failed.");
        return;
      }
      window.location.assign(destinationFor(payload.user));
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "Network error.");
    } finally {
      setDemoBusyEmail(null);
    }
  };

  const inputClasses =
    "w-full rounded-card border border-black/[0.08] bg-paper-2/90 px-3.5 py-2.5 text-[14px] text-ink placeholder:text-ink-3 transition-all focus:border-ink focus:bg-white focus:outline-none focus:ring-3 focus:ring-ink/12";

  return (
    <div className="ct-glass ct-fade-up rounded-card p-6 sm:p-8">
      {/* Mode switcher */}
      <div className="flex items-center justify-between gap-3">
        <div className="ct-segmented">
          <Link
            href={`/login${nextQuery}`}
            aria-current={mode === "login" ? "page" : undefined}
            className="ct-segmented-item px-4"
          >
            Sign in
          </Link>
          <Link
            href={`/register${nextQuery}`}
            aria-current={mode === "register" ? "page" : undefined}
            className="ct-segmented-item px-4"
          >
            Create account
          </Link>
        </div>
        <span className="hidden text-[11.5px] font-medium text-ink-3 sm:inline">
          Attributed civic access
        </span>
      </div>

      <div className="mt-5">
        <h1 className="text-[24px] font-semibold tracking-[-0.03em] text-ink">
          {mode === "login" ? "Welcome back" : "Join CityTrace"}
        </h1>
        <p className="mt-1 text-[13.5px] leading-relaxed text-ink-3">
          {mode === "login"
            ? "Sign in to report problems, follow places, or do your work."
            : "You only need an account to report a problem or to do official work. Just looking around? You don't need one."}
        </p>
      </div>

      <Link
        href="/"
        className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink hover:underline"
      >
        Just looking around? Browse without signing in
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>

      <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
        {mode === "register" ? (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="auth-name" className="text-[12.5px] font-medium text-ink">
              Full name *
            </label>
            <input
              id="auth-name"
              type="text"
              required
              autoComplete="name"
              maxLength={60}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Amina Karim"
              className={inputClasses}
            />
            {fieldErrors.name ? (
              <span className="text-[12px] text-gap">{fieldErrors.name}</span>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-col gap-1.5">
          <label htmlFor="auth-email" className="text-[12.5px] font-medium text-ink">
            Email address *
          </label>
          <input
            id="auth-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@example.com"
            className={inputClasses}
          />
          {fieldErrors.email ? (
            <span className="text-[12px] text-gap">{fieldErrors.email}</span>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="auth-password" className="text-[12.5px] font-medium text-ink">
            Password *
          </label>
          <div className="relative">
            <input
              id="auth-password"
              type={showPassword ? "text" : "password"}
              required
              minLength={mode === "register" ? 6 : 1}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={mode === "register" ? "At least 6 characters" : "Enter your password"}
              className={`${inputClasses} pr-10`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1.5 text-ink-3 transition-colors hover:bg-black/[0.06] hover:text-ink cursor-pointer"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          {mode === "register" && password.length > 0 ? (
            <div className="mt-1 flex items-center gap-2">
              <div className="grid flex-1 grid-cols-3 gap-1">
                {[1, 2, 3].map((step) => (
                  <span
                    key={step}
                    className={`h-1 rounded-full transition-colors ${
                      strength.level >= step ? strength.color : "bg-black/[0.08]"
                    }`}
                  />
                ))}
              </div>
              <span className="text-[11px] font-medium text-ink-3">{strength.label}</span>
            </div>
          ) : null}

          {fieldErrors.password ? (
            <span className="text-[12px] text-gap">{fieldErrors.password}</span>
          ) : null}
        </div>

        {mode === "register" ? (
          <>
            <div className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-medium text-ink">Who are you?</span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {ROLE_OPTIONS.map((option) => {
                  const Icon = option.icon;
                  const active = role === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setRole(option.value)}
                      aria-pressed={active}
                      className={`flex flex-col items-start rounded-card border p-3 text-left transition-all cursor-pointer ${
                        active
                          ? "border-ink bg-ink/[0.08]"
                          : "border-black/[0.07] bg-white/75 hover:border-black/[0.15] hover:bg-white"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 ${active ? "text-ink" : "text-ink-3"}`}
                      />
                      <span className="mt-1.5 text-[12.5px] font-semibold text-ink">
                        {option.title}
                      </span>
                      <span className="mt-0.5 text-[11px] leading-snug text-ink-3">
                        {option.subtitle}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="auth-sector" className="text-[12.5px] font-medium text-ink">
                Home sector
              </label>
              <select
                id="auth-sector"
                value={sectorId}
                onChange={(event) => setSectorId(event.target.value)}
                className={inputClasses}
              >
                {SECTORS.map((sector) => (
                  <option key={sector.id} value={sector.id}>
                    {sector.code} — {sector.name} ({sector.ward})
                  </option>
                ))}
              </select>
            </div>

            <ul className="flex flex-wrap gap-1.5 text-[11.5px] text-ink-2">
              {ROLE_COPY[role].canDo.map((item) => (
                <li key={item} className="rounded-full bg-ink/[0.08] px-2.5 py-1">
                  {item}
                </li>
              ))}
            </ul>

            {role === "verifier" ? (
              <>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="auth-org" className="text-[12.5px] font-medium text-ink">
                    Your organisation *
                  </label>
                  <input
                    id="auth-org"
                    type="text"
                    required
                    maxLength={80}
                    value={organization}
                    onChange={(event) => setOrganization(event.target.value)}
                    placeholder="e.g. Dhaka Civic Watch"
                    className={inputClasses}
                  />
                  {fieldErrors.organization ? (
                    <span className="text-[12px] text-gap">{fieldErrors.organization}</span>
                  ) : null}
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="auth-reg" className="text-[12.5px] font-medium text-ink">
                    Registration number <span className="font-normal text-ink-3">(optional)</span>
                  </label>
                  <input
                    id="auth-reg"
                    type="text"
                    maxLength={40}
                    value={registrationNo}
                    onChange={(event) => setRegistrationNo(event.target.value)}
                    placeholder="Your organisation's registration number"
                    className={inputClasses}
                  />
                </div>
              </>
            ) : null}

            {role === "official" ? (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="auth-title" className="text-[12.5px] font-medium text-ink">
                  Your job title *
                </label>
                <input
                  id="auth-title"
                  type="text"
                  required
                  maxLength={60}
                  value={designation}
                  onChange={(event) => setDesignation(event.target.value)}
                  placeholder="e.g. Executive Engineer"
                  className={inputClasses}
                />
                {fieldErrors.designation ? (
                  <span className="text-[12px] text-gap">{fieldErrors.designation}</span>
                ) : null}
              </div>
            ) : null}

            {role !== "citizen" ? (
              <p className="flex items-start gap-2 rounded-card border border-st-open/25 bg-st-open/[0.08] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-st-open">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  <strong className="font-semibold">Demo note:</strong> in this demo we do not
                  check these details. In the real service, verifiers and officials would be
                  approved before they get access.
                </span>
              </p>
            ) : null}

            {role === "official" ? (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="auth-dept" className="text-[12.5px] font-medium text-ink">
                  Your department
                </label>
                <select
                  id="auth-dept"
                  value={departmentId}
                  onChange={(event) => setDepartmentId(event.target.value)}
                  className={inputClasses}
                >
                  {DEPARTMENTS.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.code} — {dept.shortName}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </>
        ) : null}

        {formError ? (
          <p className="flex items-start gap-2 rounded-card border border-gap/20 bg-gap/[0.08] px-3.5 py-2.5 text-[13px] text-gap">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {formError}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={submitting || demoBusyEmail !== null}
          className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink px-5 py-2.5 text-[14px] font-semibold text-white transition-all hover:bg-ink-2 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              {mode === "login" ? "Signing in…" : "Creating account…"}
            </>
          ) : (
            <>
              {mode === "login" ? "Sign in to CityTrace" : "Create Civic Account"}
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </form>

      {mode === "login" ? (
        <div className="mt-6 border-t border-black/[0.06] pt-5">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[12px] font-semibold text-ink">
              <Sparkles className="h-3.5 w-3.5 text-ink" />
              Quick Demo Access
            </p>
            <span className="text-[11px] text-ink-3 tabular-nums">
              Pass: citytrace123
            </span>
          </div>

          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {DEMO_ACCOUNTS.map((demo) => {
              const busy = demoBusyEmail === demo.email;
              return (
                <button
                  key={demo.email}
                  type="button"
                  disabled={submitting || demoBusyEmail !== null}
                  onClick={() => void signInDemo(demo.email)}
                  className="group flex items-center gap-2.5 rounded-card border border-black/[0.07] bg-white/85 px-3 py-2.5 text-left transition-all hover:-translate-y-[1px] hover:border-ink/30 hover:bg-white disabled:opacity-60 cursor-pointer"
                >
                  <UserAvatar
                    initials={demo.initials}
                    color={demo.color}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[12.5px] font-semibold text-ink">
                        {demo.name}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <RolePill role={demo.role} />
                      <span className="truncate text-[10.5px] text-ink-3">
                        {demo.sectorLabel}
                      </span>
                    </div>
                  </div>
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-ink" />
                  ) : (
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
