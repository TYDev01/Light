"use client";

import { duration } from "@/lib/format";
import { useDashboard } from "../layout/DashboardProvider";
import { Bulb } from "../ui/Bulb";
import { Note, StatCard } from "../ui/cards";

export function Overview() {
  const { isOn, sinceMins, todayMins, weekMins, monthMins, avgMins } = useDashboard().power;
  const hours = (mins: number) => Math.floor(mins / 60);
  const minutes = (mins: number) => `h ${Math.floor(mins % 60)}m`;
  const avgHours = avgMins / 60;
  return (
    <>
      <section className="hero">
        <Bulb lit={isOn} />
        <div className="hero-sub">{isOn ? "Power on for" : "No power for"} {duration(sinceMins)}</div>
      </section>
      <div className="stats-grid">
        <StatCard label="Today" value={hours(todayMins)} unit={minutes(todayMins)} note={
          avgMins === 0 ? <Note tone="dim">Early days</Note>
            : todayMins >= avgMins ? <Note tone="green">Above avg</Note>
            : <Note tone="red">Below avg</Note>
        } />
        <StatCard label="This Week" value={hours(weekMins)} unit="h" note={<Note tone="dim">Since Monday</Note>} />
        <StatCard label="This Month" value={hours(monthMins)} unit="h" note={<Note tone="dim">Month total</Note>} />
        <StatCard label="Daily Average" value={hours(avgMins)} unit={minutes(avgMins)} note={
          avgMins === 0 ? <Note tone="dim">Collecting…</Note>
            : avgHours >= 12 ? <Note tone="green">Good</Note>
            : avgHours >= 6 ? <Note tone="blue">Moderate</Note>
            : <Note tone="red">Low</Note>
        } />
      </div>
    </>
  );
}
