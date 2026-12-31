import { DAYS, dayKey, fromDayKey } from "./format";
import type { PowerEvent } from "./types";

export type PowerStats = ReturnType<typeof computePower>;

/** Everything the dashboard shows about when the light was on. All times in minutes. */
export function computePower(events: PowerEvent[], now: Date) {
  const last = events.at(-1);
  const isOn = last?.event === "ON";
  const sinceMins = last ? (now.getTime() - Date.parse(last.at)) / 60000 : 0;

  // Each spell of power is split at every hour, so one that runs past midnight counts towards both days.
  const daily: Record<string, number> = {};
  const hourMins = Array<number>(24).fill(0);
  const addSpell = (start: number, end: number) => {
    for (let at = start; at < end; ) {
      const d = new Date(at);
      const nextHour = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime();
      const until = Math.min(nextHour > at ? nextHour : at + 3600_000, end);
      const mins = (until - at) / 60000;
      const key = dayKey(d);
      daily[key] = (daily[key] ?? 0) + mins;
      hourMins[d.getHours()] += mins;
      at = until;
    }
  };
  // An OFF event closes a spell and says how long it lasted.
  for (const e of events) {
    if (e.event === "OFF" && e.duration > 0) addSpell(Date.parse(e.at) - e.duration * 60000, Date.parse(e.at));
  }
  if (isOn && last) addSpell(Date.parse(last.at), now.getTime());
  const today = dayKey(now);

  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const byDay = Object.entries(daily).map(([key, mins]) => ({ day: fromDayKey(key), mins }));
  const sum = (from: Date) => byDay.reduce((total, d) => (d.day >= from ? total + d.mins : total), 0);

  const active = byDay.filter((d) => d.mins > 0);
  const avgMins = active.length ? active.reduce((total, d) => total + d.mins, 0) / active.length : 0;

  const last7 = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - i));
    return { label: i === 6 ? "Today" : DAYS[day.getDay()], mins: daily[dayKey(day)] ?? 0 };
  });

  const weekdayAvg = DAYS.map((_, weekday) => {
    const days = byDay.filter((d) => d.day.getDay() === weekday);
    return days.length ? days.reduce((total, d) => total + d.mins, 0) / days.length : 0;
  });

  return {
    isOn,
    sinceMins,
    daily,
    todayMins: daily[today] ?? 0,
    weekMins: sum(monday),
    monthMins: sum(monthStart),
    avgMins,
    last7,
    weekdayAvg,
    bestWeekday: weekdayAvg.indexOf(Math.max(...weekdayAvg)),
    hourMins,
    peakHour: hourMins.some((m) => m > 0) ? hourMins.indexOf(Math.max(...hourMins)) : null,
  };
}
