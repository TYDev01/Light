import { query } from "@/lib/db";
import { handle, json } from "@/lib/http";
import type { EnergyResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

const num = (value: string | null) => (value === null ? null : Number(value));

/** The live reading, hourly use for the last 32 days, and the all-time total. */
export function GET(request: Request) {
  return handle(request, async () => {
    const [latest, hours, totals] = await Promise.all([
      query<{ last_ok: Date; watts: string; volts: string | null; amps: string | null }>(
        "SELECT last_ok, watts, volts, amps FROM tracker_status WHERE watts IS NOT NULL",
      ),
      query<{ hour: Date; kwh: string }>(
        `SELECT date_trunc('hour', read_at) AS hour, sum(wh) / 1000 AS kwh FROM energy_readings
         WHERE read_at > now() - interval '32 days' GROUP BY hour ORDER BY hour`,
      ),
      query<{ total: string; since: Date | null }>(
        "SELECT coalesce(sum(wh), 0) / 1000 AS total, min(read_at) AS since FROM energy_readings",
      ),
    ]);
    const now = latest[0];
    return json<EnergyResponse>({
      latest: now
        ? { at: now.last_ok.toISOString(), watts: Number(now.watts), volts: num(now.volts), amps: num(now.amps) }
        : null,
      hours: hours.map((row) => ({ at: row.hour.toISOString(), kwh: Number(row.kwh) })),
      total_kwh: Number(totals[0].total),
      since: totals[0].since?.toISOString() ?? null,
    });
  });
}
