import { query } from "@/lib/db";
import { env } from "@/lib/env";
import { handle, json } from "@/lib/http";
import type { VoltageResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

/** The last 24 hours, one slot per 15 minutes that has readings. */
export function GET(request: Request) {
  return handle(request, async () => {
    const rows = await query<{ slot: Date; avg: string; min: string; max: string }>(
      `SELECT date_bin('15 minutes', read_at, 'epoch'::timestamptz) AS slot,
              round(avg(volts), 1) AS avg, min(volts) AS min, max(volts) AS max
       FROM energy_readings
       WHERE read_at > now() - interval '24 hours' AND volts IS NOT NULL
       GROUP BY slot ORDER BY slot`,
    );
    return json<VoltageResponse>({
      low: env.voltLow,
      high: env.voltHigh,
      slots: rows.map((row) => ({
        at: row.slot.toISOString(),
        avg: Number(row.avg),
        min: Number(row.min),
        max: Number(row.max),
      })),
    });
  });
}
