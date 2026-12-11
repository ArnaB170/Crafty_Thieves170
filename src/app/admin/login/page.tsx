import { redirect } from "next/navigation";
import AdminLogin from "@/components/admin/AdminLogin";
import { checkAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  const check = await checkAdmin();
  if (check.ok) redirect("/admin");
  // A signed-in administrator who still needs the code goes straight to that step.
  const initialStep = !check.ok && check.code === "MFA_REQUIRED" ? "challenge" : !check.ok && check.code === "MFA_ENROLL_REQUIRED" ? "enroll" : "password";
  return <AdminLogin initialStep={initialStep} />;
}
