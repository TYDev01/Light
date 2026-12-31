"use client";

import { computeEnergy, liveReading } from "@/lib/energy";
import { longDate, money } from "@/lib/format";
import { useDashboard } from "../layout/DashboardProvider";
import { BarChart } from "../ui/Chart";
import { Empty, Note, Panel, Tile } from "../ui/cards";

export function Energy() {
  const { energy, now, unlocked, power: { isOn } } = useDashboard();
  const tariff = unlocked?.tariff ?? null; // costs stay hidden while spending is locked
  const title = "Energy Used by Plugged-in Device";
  if (!energy) return <Panel title={title}><Empty>Couldn&apos;t load the energy readings. Trying again…</Empty></Panel>;
  if (!energy.since) {
    return (
      <Panel title={title}>
        <Empty>
          No energy readings yet. They appear once the tracker is running and the plug is online. The plug has to be
          one that measures power.
        </Empty>
      </Panel>
    );
  }
  const live = liveReading(energy, now);
  const { today, month, last7 } = computeEnergy(energy, now);
  const kwh = (n: number) => n.toFixed(n >= 100 ? 0 : n >= 1 ? 1 : n > 0 ? 3 : 0);
  const cost = (n: number) => tariff !== null && <Note tone="dim">≈ {money(n * tariff)}</Note>;
  const detail = live && [
    live.volts !== null && `${Math.round(live.volts)} V`,
    live.amps !== null && `${live.amps.toFixed(2)} A`,
  ].filter(Boolean).join(" · ");
  return (
    <Panel title={title}>
      <div className="spend-grid">
        {live
          ? <Tile label="Right now" value={live.watts.toLocaleString("en-GB", { maximumFractionDigits: 1 })} unit=" W"
              note={live.watts > 0 ? <Note tone="green">{detail || "In use"}</Note>
                : <Note tone="dim">Nothing drawing power</Note>} />
          : <Tile label="Right now" value="—" note={<Note tone="dim">No live reading</Note>} />}
        <Tile label="Today" value={kwh(today)} unit=" kWh" note={cost(today)} />
        <Tile label="This month" value={kwh(month)} unit=" kWh" note={cost(month)} />
        <Tile label="All time" value={kwh(energy.total_kwh)} unit=" kWh"
          note={<Note tone="dim">Since {longDate(new Date(energy.since))}</Note>} />
      </div>
      <BarChart label="Energy used per day over the last 7 days, in kWh" unit=" kWh" highlight={6} suggestedMax={0.1}
        isOn={isOn} labels={last7.map((d) => d.label)} values={last7.map((d) => Number(d.kwh.toFixed(3)))} />
    </Panel>
  );
}
