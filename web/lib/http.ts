import "server-only";

/** JSON that browsers and proxies must not keep. */
export function json<T>(body: T, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** Runs a route and turns a failure into a plain 500, with the details only in the server log. */
export async function handle(route: () => Promise<Response>): Promise<Response> {
  try {
    return await route();
  } catch (error) {
    console.error(error);
    return json({ ok: false, error: "server_error" }, 500);
  }
}
