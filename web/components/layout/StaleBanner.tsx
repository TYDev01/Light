import { dateTime } from "@/lib/format";
import type { HealthResponse } from "@/lib/types";

export function StaleBanner({ health }: { health: HealthResponse | null }) {
  if (!health?.stale) return null;
  return (
    <div className="stale" role="status">
      The tracker isn&apos;t running or can&apos;t reach the plug.
      {health.last_ok && <> It last checked the plug at <strong>{dateTime(new Date(health.last_ok))}</strong>.</>}
      {" "}The status below may be out of date.
    </div>
  );
}
