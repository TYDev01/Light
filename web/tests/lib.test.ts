import { beforeAll, describe, expect, it } from "vitest";
import { computeEnergy, liveReading } from "@/lib/energy";
import { duration, hour12 } from "@/lib/format";
import { computePower } from "@/lib/power";
import { parsePurchase } from "@/lib/purchase-input";
import { computeSpend } from "@/lib/spend";
import type { PowerEvent } from "@/lib/types";

beforeAll(() => { process.env.TZ = "Africa/Lagos"; });
const at = (text: string) => new Date(`${text}+01:00`);
const ev = (time: string, event: "ON" | "OFF", duration: number): PowerEvent =>
  ({ at: at(time).toISOString(), event, duration });
const total = (list: number[]) => list.reduce((a, b) => a + b, 0);

describe("computePower", () => {
  // Wednesday 30 December 2026
  const events = [
    ev("2026-12-30T03:00:00", "OFF", 60),
    ev("2026-12-30T17:00:00", "ON", 840),
    ev("2026-12-30T17:30:00", "OFF", 30),
    ev("2026-12-30T21:00:00", "ON", 210),
  ];
  it("adds the current spell to today", () => {
    const p = computePower(events, at("2026-12-30T22:15:00"));
    expect(p.isOn).toBe(true);
    expect(p.sinceMins).toBe(75);
    expect(p.todayMins).toBe(165);
    expect(p.last7[6]).toEqual({ label: "Today", mins: 165 });
    expect(p.last7[0].label).toBe("Thu");
    expect(p.weekdayAvg[3]).toBe(165);
    expect(p.hourMins[2]).toBe(60);
    expect(p.hourMins[17]).toBe(30);
    expect(p.hourMins[21]).toBe(60);
    expect(p.hourMins[22]).toBe(15);
    expect(total(p.hourMins)).toBe(165);
    expect(p.peakHour).toBe(2);
  });
  it("starts the week on Monday and the month on the 1st", () => {
    const p = computePower([
      ev("2026-11-30T10:00:00", "OFF", 5), ev("2026-12-01T10:00:00", "OFF", 10),
      ev("2026-12-27T10:00:00", "OFF", 20), ev("2026-12-28T10:00:00", "OFF", 40),
    ], at("2026-12-30T12:00:00"));
    expect(p.weekMins).toBe(40);
    expect(p.monthMins).toBe(70);
    expect(computePower([ev("2026-12-28T10:00:00", "OFF", 40)], at("2027-01-03T12:00:00")).weekMins).toBe(40); // a Sunday
  });
  it("copes with no events", () => {
    const p = computePower([], at("2026-12-30T12:00:00"));
    expect([p.isOn, p.sinceMins, p.avgMins, p.peakHour]).toEqual([false, 0, 0, null]);
  });
  it("splits a spell across midnight by hour", () => {
    const p = computePower([ev("2026-12-30T01:30:00", "OFF", 180)], at("2026-12-30T12:00:00"));
    expect([22, 23, 0, 1].map((h) => p.hourMins[h])).toEqual([30, 60, 60, 30]);
  });
  it("counts a spell across midnight towards both days", () => {
    const p = computePower([ev("2026-12-31T00:23:00", "OFF", 191)], at("2026-12-31T08:00:00"));
    expect(p.todayMins).toBe(23);
    expect(p.last7[5].mins).toBe(168);
    expect(p.weekMins).toBe(191);
    const on = computePower([ev("2026-12-28T23:00:00", "ON", 5)], at("2026-12-30T01:00:00")); // still on, two midnights later
    expect(on.last7.slice(4).map((d) => d.mins)).toEqual([60, 1440, 60]);
  });
  it("leaves out hours before Monday and before the 1st", () => {
    expect(computePower([ev("2026-12-28T01:00:00", "OFF", 180)], at("2026-12-30T12:00:00")).weekMins).toBe(60);
    expect(computePower([ev("2027-01-01T00:20:00", "OFF", 50)], at("2027-01-01T12:00:00")).monthMins).toBe(20);
  });
});

it("groups energy by local day and month", () => {
  const energy = {
    latest: { at: at("2026-12-30T21:58:00").toISOString(), watts: 100, volts: 210, amps: 0.5 },
    hours: [
      { at: "2026-11-30T22:00:00Z", kwh: 1 }, // 23:00 on 30 November in Lagos
      { at: "2026-11-30T23:00:00Z", kwh: 2 }, // midnight on 1 December
      { at: at("2026-12-30T08:00:00").toISOString(), kwh: 4 },
    ],
    total_kwh: 7, since: null,
  };
  const now = at("2026-12-30T22:00:00");
  expect(computeEnergy(energy, now)).toMatchObject({ today: 4, month: 6 });
  expect(liveReading(energy, now)?.watts).toBe(100);
  expect(liveReading(energy, at("2026-12-30T22:04:00"))).toBeNull();
});

it("works out spending", () => {
  const now = at("2026-12-30T12:00:00");
  const daily = { "2026-12-20": 1200, "2026-12-25": 1200, "2026-10-01": 600 };
  const s = computeSpend([
    { date: "2026-12-28", amount: 15000, units: 222.2 }, { date: "2026-12-10", amount: 25000, units: 370.4 },
  ], 67.5, daily, now);
  expect(s).toMatchObject({ count30: 2, spend30: 40000, perGridHour: 1000, perDay: 2000, lastsDays: 15 });
  expect(s.avgDrawKw).toBeCloseTo(592.6 / 50);
  expect(s.recent[0].date).toBe("2026-12-28");
  expect(computeSpend([{ date: "2026-12-30", amount: 5, units: 1 }], 67.5, {}, now))
    .toMatchObject({ perDay: null, perGridHour: null, avgDrawKw: null });
});

it("checks top-ups", () => {
  expect(parsePurchase({ date: "2026-12-30", amount: 20000 })).toEqual({ date: "2026-12-30", amount: 20000 });
  expect(parsePurchase({ date: "2026-12-30", amount: "1500.456" })).toEqual({ date: "2026-12-30", amount: 1500.46 });
  for (const amount of [0, -5, 0.001, 2e9, "abc", "", null, undefined, Infinity, [5]])
    expect(parsePurchase({ date: "2026-12-30", amount })).toEqual({ error: "bad_amount" });
  for (const date of ["2026-02-30", "30/12/2026", "", null, "0000-01-01"])
    expect(parsePurchase({ date, amount: 5 })).toEqual({ error: "bad_date" });
  for (const body of [null, [], "x", 5]) expect(parsePurchase(body)).toEqual({ error: "bad_request" });
});

it("formats durations and hours", () => {
  expect([0, 59.7, 60, 90, 1440].map(duration)).toEqual(["0m", "1h", "1h", "1h 30m", "24h"]);
  expect([0, 12, 23, 24].map(hour12)).toEqual(["12am", "12pm", "11pm", "12am"]);
});
