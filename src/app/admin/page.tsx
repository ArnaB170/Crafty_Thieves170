import { redirect } from "next/navigation";
import AdminConsole from "@/components/admin/AdminConsole";
import { checkAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const check = await checkAdmin();
  if (!check.ok) {
    if (check.code === "ACCOUNT_SUSPENDED") {
      return (
        <div className="mx-auto max-w-xl border-2 border-ink bg-surface p-7">
          <h1 className="font-display text-[2rem] font-medium">This account is suspended</h1>
          <p className="mt-3 text-[1.0625rem] text-ink-2">Suspended accounts can&apos;t use the admin console.</p>
        </div>
      );
    }
    redirect("/admin/login");
  }
  const params = await searchParams;
  const tab = typeof params.tab === "string" ? params.tab : "overview";
  return <AdminConsole adminName={check.context.session.user.name} initialTab={tab} />;
}
