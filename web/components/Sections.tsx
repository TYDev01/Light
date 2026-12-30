import { hour12, clock, dateTime, duration, longDate, money, DAYS } from "@/lib/format";
import { computeEnergy, liveReading } from "@/lib/energy";
import type { PowerStats } from "@/lib/power";
import type { EnergyResponse, HealthResponse, PowerEvent, VoltageResponse } from "@/lib/types";
import { BarChart, VoltageChart, currentSlot } from "./Chart";
import { Empty, Note, Panel, StatCard, Tile } from "./ui";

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

export function Overview({ power }: { power: PowerStats }) {
  const { isOn, sinceMins, todayMins, weekMins, monthMins, avgMins } = power;
  const hours = (mins: number) => Math.floor(mins / 60);
  const minutes = (mins: number) => `h ${Math.floor(mins % 60)}m`;
  const avgHours = avgMins / 60;
  return (
    <>
      <section className="hero" id="overview">
        <div className="hero-display">
          {isOn ? "Light is" : "No light"} <span className="ital">{isOn ? "on." : "right now."}</span>
        </div>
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

export function Trends({ power }: { power: PowerStats }) {
  const toHours = (mins: number) => Number((mins / 60).toFixed(1));
  return (
    <div className="charts-row" id="trends">
      <div className="card chart-card">
        <div className="card-label">Last 7 Days — Hours of Power</div>
        <BarChart label="Hours of power per day over the last 7 days" unit="h" highlight={6} isOn={power.isOn}
          labels={power.last7.map((d) => d.label)} values={power.last7.map((d) => toHours(d.mins))} />
      </div>
      <div className="card chart-card">
        <div className="card-label">Average by Day of Week</div>
        <BarChart label="Average hours of power by day of the week" unit="h" tooltipSuffix=" avg" horizontal
          highlight={power.bestWeekday} isOn={power.isOn} labels={DAYS} values={power.weekdayAvg.map(toHours)} />
      </div>
    </div>
  );
}

export function Hours({ power }: { power: PowerStats }) {
  const max = Math.max(...power.hourMins, 1);
  const { peakHour } = power;
  return (
    <div className="card hour-card" id="hours">
      <div className="hour-header">
        <div className="card-label flush">Power by Hour of Day</div>
        <div className="hour-insight">
          {peakHour === null ? "Check back soon"
            : <>Usually peaks <strong>{hour12(peakHour)}–{hour12(peakHour + 1)}</strong></>}
        </div>
      </div>
      <div className="hour-track">
        {power.hourMins.map((mins, hour) => {
          const share = mins / max;
          return (
            <div className="hour-col" key={hour}>
              <div className="hour-fill"
                style={{ height: Math.max(3, Math.round(share * 58)), opacity: Number((0.18 + share * 0.82).toFixed(2)) }} />
              <div className="hour-tick">{hour % 6 === 0 ? hour12(hour) : ""}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** `tariff` is null while spending is locked, which also hides costs here. */
export function Energy({ energy, tariff, now, isOn }: {
  energy: EnergyResponse | null; tariff: number | null; now: Date; isOn: boolean;
}) {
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

export function Voltage({ voltage, energy, now, isOn }: {
  voltage: VoltageResponse | null; energy: EnergyResponse | null; now: Date; isOn: boolean;
}) {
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

export function Events({ events }: { events: PowerEvent[] }) {
  return (
    <div className="card events-card" id="events">
      <div className="events-header">
        <div className="card-label flush">Recent Events</div>
        <div className="events-count">{events.length} total logged</div>
      </div>
      {events.length === 0 && <div className="no-events">No events yet.</div>}
      {events.slice(-10).reverse().map((e) => {
        const on = e.event === "ON";
        return (
          <div className="event-row" key={`${e.at}-${e.event}`}>
            <div className={`event-pip ${on ? "pip-on" : "pip-off"}`} />
            <div className="event-label">{on ? "Light came on" : "Light went off"}</div>
            <div className="event-time">{dateTime(new Date(e.at))}</div>
            <div className="event-dur">
              {e.duration > 0 ? <>Was {on ? "off" : "on"} for <strong>{duration(e.duration)}</strong></> : "—"}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export const updatedAt = (at: Date) => `Updated ${clock(at)}`;
