import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Dashboard } from "@/components/Dashboard";
import { COOKIE, signedIn } from "@/lib/auth";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function Page() {
  if (!signedIn((await cookies()).get(COOKIE)?.value)) redirect("/login");
  return <Dashboard canSignOut={!!env.password} />;
}
