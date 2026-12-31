import { query } from "@/lib/db";
import { env } from "@/lib/env";
import { handle, json } from "@/lib/http";
import type { HealthResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Is the tracker still checking the plug? */
export function GET(request: Request) {
  return handle(request, async () => {
    const [row] = await query<{ last_ok: Date; stale: boolean }>(
      "SELECT last_ok, now() - last_ok > make_interval(secs => $1) AS stale FROM tracker_status",
      [env.staleSecs],
    );
    return json<HealthResponse>({ last_ok: row?.last_ok.toISOString() ?? null, stale: row?.stale ?? true, version: env.version });
  });
}
