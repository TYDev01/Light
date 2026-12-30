import { DAYS, dayKey } from "./format";
import type { EnergyResponse, Reading } from "./types";

const LIVE_FOR_MS = 5 * 60_000;

/** The current reading, or null if it's too old to call current. */
export function liveReading(energy: EnergyResponse | null, now: Date): Reading | null {
  const latest = energy?.latest;
  return latest && now.getTime() - Date.parse(latest.at) < LIVE_FOR_MS ? latest : null;
}

export function computeEnergy(energy: EnergyResponse, now: Date) {
  const daily: Record<string, number> = {};
  let month = 0;
  for (const hour of energy.hours) {
    const at = new Date(hour.at);
    daily[dayKey(at)] = (daily[dayKey(at)] ?? 0) + hour.kwh;
    if (at.getFullYear() === now.getFullYear() && at.getMonth() === now.getMonth()) month += hour.kwh;
  }
  const last7 = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - i));
    return { label: i === 6 ? "Today" : DAYS[day.getDay()], kwh: daily[dayKey(day)] ?? 0 };
  });
  return { today: last7[6].kwh, month, last7 };
}
