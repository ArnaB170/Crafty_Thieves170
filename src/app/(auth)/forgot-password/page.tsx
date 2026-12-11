import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/auth/PasswordForms";

export const metadata: Metadata = { title: "Forgot password · CityTrace" };

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}
