import { COOKIE } from "@/lib/auth";
import { json } from "@/lib/http";

export function POST() {
  const response = json({ ok: true });
  response.headers.set("Set-Cookie", `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  return response;
}
