import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { env } from "./env";

export const COOKIE = "nepa_session";
export const SESSION_DAYS = 30;

const digest = (text: string) => createHash("sha256").update(text).digest();
/** Compares without giving away how much matched. */
export const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

// Both go into the key, so changing the password signs everyone out.
const sign = (expires: string) =>
  createHmac("sha256", `${env.sessionSecret}\n${env.password}`).update(expires).digest("base64url");

export function newSession(now = Date.now()): string {
  const expires = String(now + SESSION_DAYS * 86_400_000);
  return `${expires}.${sign(expires)}`;
}

/** True when no password is set (at home) or the session cookie is good. */
export function signedIn(cookie: string | undefined, now = Date.now()): boolean {
  if (!env.password) return true;
  const [expires, signature, extra] = (cookie ?? "").split(".");
  if (!expires || !signature || extra !== undefined || !/^\d+$/.test(expires)) return false;
  return same(signature, sign(expires)) && Number(expires) > now;
}

export function sessionCookie(request: Request): string | undefined {
  const cookies = (request.headers.get("cookie") ?? "").split(/;\s*/);
  return cookies.find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
}

/** The iPhone widget can't sign in, so it sends a token that only reads events. */
export function widgetOk(request: Request): boolean {
  const token = env.widgetToken;
  return !!token && same(request.headers.get("authorization") ?? "", `Bearer ${token}`);
}
