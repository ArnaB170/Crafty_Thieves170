import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/ds";

export const metadata: Metadata = {
  title: "Admin · CityTrace",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="plain min-h-screen">
      <div className="mx-auto flex min-h-screen max-w-[1240px] flex-col px-5 py-6 sm:px-8 lg:px-12">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-5">
          <div className="flex items-center gap-4">
            <Logo />
            <span className="border-l border-rule pl-4 text-[15px] font-semibold text-ink-2">Admin</span>
          </div>
          <Link href="/" className="ct-link text-[14px]">
            Back to CityTrace
          </Link>
        </header>
        <main className="flex-1 py-10">{children}</main>
      </div>
    </div>
  );
}
