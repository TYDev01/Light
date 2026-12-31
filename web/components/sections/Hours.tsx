"use client";

import { hour12 } from "@/lib/format";
import { useDashboard } from "../layout/DashboardProvider";

export function Hours() {
  const { power } = useDashboard();
  const max = Math.max(...power.hourMins, 1);
  const { peakHour } = power;
  return (
    <div className="card hour-card">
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
