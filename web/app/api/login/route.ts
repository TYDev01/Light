import { COOKIE, SESSION_DAYS, newSession, same } from "@/lib/auth";
import { env } from "@/lib/env";
import { json, safely } from "@/lib/http";
import { clientAddress, createLimiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
const limiter = createLimiter(10);

export function POST(request: Request) {
  return safely(async () => {
    if (!env.password) return json({ ok: true });
    const who = clientAddress(request);
    if (limiter.blocked(who)) return json({ ok: false, error: "too_many" }, 429);
    const body = await request.json().catch(() => null);
    if (typeof body?.password !== "string" || !same(body.password, env.password)) {
      limiter.fail(who);
      return json({ ok: false, error: "bad_password" }, 401);
    }
    limiter.clear(who);
    const response = json({ ok: true });
    const secure = env.hosted ? "; Secure" : "";
    response.headers.set("Set-Cookie",
      `${COOKIE}=${newSession()}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`);
    return response;
  });
}
