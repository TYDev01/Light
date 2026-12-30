import { query } from "@/lib/db";
import { handle, json } from "@/lib/http";
import type { EventsResponse, PowerEvent } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Oldest first. ?limit=N keeps the newest N. */
export function GET(request: Request) {
  return handle(request, async () => {
    const raw = new URL(request.url).searchParams.get("limit");
    const limit = raw !== null && /^-?\d+$/.test(raw) ? Number(raw) : null;
    if (limit !== null && (limit < 1 || !Number.isSafeInteger(limit))) return json({ error: "bad_limit" }, 400);
    const rows = await query<{ occurred_at: Date; event: PowerEvent["event"]; duration_mins: string }>(
      `SELECT occurred_at, event, duration_mins FROM power_events
       ORDER BY occurred_at DESC, id DESC LIMIT $1`,
      [limit],
    );
    return json<EventsResponse>({
      events: rows.reverse().map((row) => ({
        at: row.occurred_at.toISOString(),
        event: row.event,
        duration: Number(row.duration_mins),
      })),
    });
  }, { widget: true });
}
