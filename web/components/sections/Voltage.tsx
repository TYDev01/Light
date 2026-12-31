"use client";

import { liveReading } from "@/lib/energy";
import { useDashboard } from "../layout/DashboardProvider";
import { VoltageChart, currentSlot } from "../ui/Chart";
import { Empty, Note, Panel, Tile } from "../ui/cards";

export function Voltage() {
  const { voltage, energy, now, power: { isOn } } = useDashboard();
  const title = "Voltage — Last 24 Hours";
  if (!voltage) return <Panel title={title}><Empty>Couldn&apos;t load the voltage readings. Trying again…</Empty></Panel>;
  const { slots, low, high } = voltage;
  if (!slots.length) {
    return (
      <Panel title={title}>
        <Empty>No voltage readings in the last 24 hours. They are recorded while the plug has power.</Empty>
      </Panel>
    );
  }
  const tile = (label: string, volts: number | null) => volts === null
    ? <Tile label={label} value="—" note={<Note tone="dim">No live reading</Note>} />
    : <Tile label={label} value={Math.round(volts)} unit=" V" note={
        volts < low ? <Note tone="red">Too low</Note>
          : volts > high ? <Note tone="red">Too high</Note>
          : <Note tone="green">Normal</Note>
      } />;
  return (
    <Panel title={title}>
      <div className="spend-grid">
        {tile("Right now", liveReading(energy, now)?.volts ?? null)}
        {tile("Lowest", Math.min(...slots.map((s) => s.min)))}
        {tile("Highest", Math.max(...slots.map((s) => s.max)))}
        {tile("Average", slots.reduce((sum, s) => sum + s.avg, 0) / slots.length)}
      </div>
      <VoltageChart voltage={voltage} end={currentSlot(now)} isOn={isOn} />
      <div className="chart-key">
        Line: 15-minute average. Shading: lowest to highest. Dashed lines: normal range, {low}–{high} V. Gaps: no
        readings.
      </div>
    </Panel>
  );
}
