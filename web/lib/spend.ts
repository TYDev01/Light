import { CONFIG } from "./config";
import { fromDayKey } from "./format";
import type { Purchase } from "./types";

const DAY_MS = 86_400_000;

/** Spending over the last 30 days, set against how much power there was. */
export function computeSpend(purchases: Purchase[], tariff: number, daily: Record<string, number>, now: Date) {
  const sorted = purchases
    .map((p) => ({ ...p, day: fromDayKey(p.date), units: p.units || p.amount / tariff }))
    .sort((a, b) => a.day.getTime() - b.day.getTime());
  const total = (list: typeof sorted, key: "amount" | "units") => list.reduce((sum, p) => sum + p[key], 0);

  const from = new Date(now);
  from.setDate(now.getDate() - 30);
  const recent30 = sorted.filter((p) => p.day >= from);
  const spend30 = total(recent30, "amount");

  const until = now.getTime() + DAY_MS;
  let powerMins30 = 0;
  let powerMins = 0;
  for (const [key, mins] of Object.entries(daily)) {
    const day = fromDayKey(key);
    powerMins += mins;
    if (day >= from && day.getTime() < until) powerMins30 += mins;
  }
  const powerHours30 = powerMins30 / 60;

  const spanDays = sorted.length ? Math.max(1, Math.round((now.getTime() - sorted[0].day.getTime()) / DAY_MS)) : 1;
  const perDay = spend30 / Math.min(30, spanDays);
  // Too few top-ups, or all in the last days, say nothing about the usual pace.
  const paceKnown = sorted.length >= 2 && spanDays >= 3 && perDay > 0;

  return {
    count30: recent30.length,
    spend30,
    units30: total(recent30, "units"),
    gridHoursPerDay: powerHours30 / 30,
    perDay: paceKnown ? perDay : null,
    lastsDays: paceKnown ? CONFIG.refTopup / perDay : null,
    perGridHour: spend30 > 0 && powerHours30 > 0.5 ? spend30 / powerHours30 : null,
    // Needs at least 30 hours of power on record.
    avgDrawKw: powerMins > 1800 && sorted.length >= 2 ? total(sorted, "units") / (powerMins / 60) : null,
    recent: sorted.slice(-4).reverse(),
  };
}
