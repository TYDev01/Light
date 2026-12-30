import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/LoginForm";
import { COOKIE, signedIn } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (signedIn((await cookies()).get(COOKIE)?.value)) redirect("/");
  return <LoginForm />;
}
