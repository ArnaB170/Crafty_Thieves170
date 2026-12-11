import type { Metadata } from "next";
import AuthForm, { type DemoAccountOption } from "@/components/auth/AuthForm";
import { DEMO_SWITCH_ACCOUNTS, getCurrentUser, isDemoModeEnabled } from "@/lib/auth-store";
import { getDepartment } from "@/lib/departments";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in · CityTrace",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  const currentUser = await getCurrentUser();
  const demoAccounts: DemoAccountOption[] = isDemoModeEnabled()
    ? DEMO_SWITCH_ACCOUNTS.map((u) => ({
        id: u.id,
        name: u.name,
        role: u.role,
        detail:
          u.role === "official"
            ? (u.designation ?? getDepartment(u.departmentId)?.shortName ?? "City official")
            : u.role === "verifier"
              ? (u.organization ?? "Civic organisation")
              : "Lives in the area and reports problems",
      }))
    : [];
  return (
    <AuthForm
      mode="login"
      initialNext={next}
      currentUser={currentUser}
      demoAccounts={demoAccounts}
      linkError={params.error === "link"}
    />
  );
}
