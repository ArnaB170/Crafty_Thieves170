import Link from "next/link";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { Panel } from "@/components/ui/Panel";
import { ROLE_COPY, roleHome } from "@/lib/role-home";
import { USER_ROLE_LABELS, type PublicUser, type UserRole } from "@/types/citytrace";

/**
 * Friendly "this room is for someone else" screen. Public pages stay open to
 * everyone; only the working areas for verifiers and officials are gated.
 */
export default function RoleGate({
  need,
  user,
  next,
}: {
  need: UserRole;
  user: PublicUser | null;
  /** Where to come back to after signing in. */
  next: string;
}) {
  const copy = ROLE_COPY[need];
  const label = USER_ROLE_LABELS[need];

  return (
    <Panel glow className="mx-auto mt-6 max-w-xl p-6 text-center sm:p-9">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-ink/[0.09] text-ink ring-1 ring-ink/15">
        <LockKeyhole className="h-6 w-6" aria-hidden="true" />
      </span>
      <h1 className="mt-4 text-[22px] font-semibold tracking-[-0.025em] text-ink">
        This area is for {label.toLowerCase()}s
      </h1>
      <p className="mx-auto mt-2 max-w-md text-[14.5px] leading-relaxed text-ink-2">
        {user
          ? `You are signed in as ${USER_ROLE_LABELS[user.role].toLowerCase()}. This page is the working room for people who say: “${copy.oneLine}”`
          : `This is the working room for people who say: “${copy.oneLine}”`}{" "}
        Everything else on CityTrace is open to you.
      </p>

      <div className="mt-6 flex flex-col items-stretch justify-center gap-2.5 sm:flex-row sm:items-center">
        {user ? (
          <Link
            href={roleHome(user.role)}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-ink px-6 text-[14.5px] font-semibold text-white transition-colors hover:bg-ink-2"
          >
            Go to {ROLE_COPY[user.role].homeLabel}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        ) : (
          <Link
            href={`/login?next=${encodeURIComponent(next)}`}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-ink px-6 text-[14.5px] font-semibold text-white transition-colors hover:bg-ink-2"
          >
            Sign in
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
        <Link
          href="/"
          className="inline-flex min-h-[46px] items-center justify-center rounded-full border border-black/[0.08] bg-white px-6 text-[14.5px] font-medium text-ink transition-colors hover:bg-paper-2"
        >
          Back to the overview
        </Link>
      </div>
      <p className="mt-4 text-[12.5px] text-ink-3">
        Trying the demo? Use the role buttons at the bottom of the left menu.
      </p>
    </Panel>
  );
}
