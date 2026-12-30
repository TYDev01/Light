import { CONFIG } from "./config";

export const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Local calendar day, e.g. 2026-12-30. */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Midday on a dayKey, in local time: safe to compare and to name the weekday. */
export function fromDayKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

export const hour12 = (h: number) => `${h % 12 || 12}${h % 24 >= 12 ? "pm" : "am"}`;

export function duration(mins: number): string {
  const total = Math.round(mins);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export const shortDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
export const longDate = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
export const clock = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
export const dateTime = (d: Date) => `${shortDate(d)} · ${clock(d)}`;
export const money = (n: number) => CONFIG.currency + Math.round(n).toLocaleString("en-GB");
