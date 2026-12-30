import "server-only";
import { sessionCookie, signedIn, widgetOk } from "./auth";

/** JSON that browsers and proxies must not keep. */
export function json<T>(body: T, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** Turns a failure into a plain 500, with the details only in the server log. */
export async function safely(route: () => Promise<Response>): Promise<Response> {
  try {
    return await route();
  } catch (error) {
    console.error(error);
    return json({ ok: false, error: "server_error" }, 500);
  }
}

/** Runs a data route for someone who is signed in, or for the widget where that's allowed. */
export function handle(request: Request, route: () => Promise<Response>, { widget = false } = {}): Promise<Response> {
  return safely(async () => {
    if (signedIn(sessionCookie(request)) || (widget && widgetOk(request))) return route();
    return json({ ok: false, error: "signed_out" }, 401);
  });
}
