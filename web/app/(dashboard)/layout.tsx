import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { DashboardProvider } from "@/components/layout/DashboardProvider";
import { COOKIE, signedIn } from "@/lib/auth";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  if (!signedIn((await cookies()).get(COOKIE)?.value)) redirect("/login");
  return <DashboardProvider canSignOut={!!env.password} version={env.version}>{children}</DashboardProvider>;
}
