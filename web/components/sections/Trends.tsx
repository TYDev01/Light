"use client";

import { DAYS } from "@/lib/format";
import { useDashboard } from "../layout/DashboardProvider";
import { BarChart } from "../ui/Chart";

export function Trends() {
  const { power } = useDashboard();
  const toHours = (mins: number) => Number((mins / 60).toFixed(1));
  return (
    <div className="charts-row">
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
