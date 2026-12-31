"use client";

import { dateTime, duration } from "@/lib/format";
import { useDashboard } from "../layout/DashboardProvider";

export function Events() {
  const { events } = useDashboard();
  return (
    <div className="card events-card">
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
