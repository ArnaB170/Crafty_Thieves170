import type { Metadata } from "next";
import Link from "next/link";
import { ResetPasswordForm } from "@/components/auth/PasswordForms";
import { getCurrentSession } from "@/lib/auth-store";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Choose a new password · CityTrace" };

/** Reached from the reset email (which signs the person in) or from their profile. */
export default async function ResetPasswordPage() {
  const session = await getCurrentSession();
  if (!session || session.suspended) {
    return (
      <div className="border-2 border-ink bg-surface p-6 sm:p-8">
        <h1 className="font-display text-[2rem] leading-tight font-medium">This link has expired</h1>
        <p className="mt-3 text-[1.0625rem] text-ink-2">Reset links work once and expire after an hour.</p>
        <Link href="/forgot-password" className="mt-6 inline-flex min-h-13 items-center rounded-ctl bg-ink px-6 text-[1.0625rem] font-semibold text-paper hover:bg-ink-2">
          Send a new link
        </Link>
      </div>
    );
  }
  return <ResetPasswordForm email={session.email} />;
}
