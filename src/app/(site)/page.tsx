import type { Metadata } from "next";
import { HomePage } from "@/components/home/HomePage";
import { getCurrentUser } from "@/lib/auth-store";
import { buildHomeData } from "@/lib/home-data";
import { listIssues } from "@/lib/issue-store";

export const metadata: Metadata = {
  title: "CityTrace: where the money for your street went",
  description:
    "A public record of street problems and the money spent fixing them, so anyone can see where the two don’t match.",
};

export const dynamic = "force-dynamic";

/** The public front page. It has its own header and footer, not the app sidebar. */
export default async function Home() {
  const [issues, currentUser] = await Promise.all([listIssues(), getCurrentUser()]);
  return <HomePage data={buildHomeData(issues)} user={currentUser ? { role: currentUser.role, name: currentUser.name } : null} />;
}
