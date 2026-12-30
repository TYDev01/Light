"use client";

import ChartJS, { type ChartConfiguration, type ChartType } from "chart.js/auto";
import { memo, useEffect, useRef } from "react";
import type { VoltageResponse } from "@/lib/types";
import { clock } from "@/lib/format";

type Colors = { line: string; dim: string; text: string; grid: string };

/** Draws a chart once, then updates it in place so hovering survives a refresh. */
function useChart<T extends ChartType>(label: string, build: (colors: Colors) => ChartConfiguration<T, (number | null)[]>) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const chart = useRef<ChartJS<T, (number | null)[]> | null>(null);

  useEffect(() => {
    if (!canvas.current) return;
    // Read the theme from the CSS, so colours are defined in one place.
    const css = getComputedStyle(canvas.current);
    const color = (name: string) => css.getPropertyValue(name).trim();
    ChartJS.defaults.color = color("--text-2");
    ChartJS.defaults.font.family = "'Syne', sans-serif";
    ChartJS.defaults.font.size = 11;
    const config = build({
      line: color("--accent"), dim: color("--accent-dim"), text: color("--text-2"), grid: color("--border"),
    });
    if (chart.current) {
      chart.current.data = config.data;
      if (config.options) chart.current.options = config.options;
      chart.current.update("none");
    } else {
      chart.current = new ChartJS(canvas.current, config);
    }
  });

  useEffect(() => {
    // Canvas text doesn't redraw by itself when the web font arrives.
    document.fonts.load("11px Syne").then(() => chart.current?.update("none")).catch(() => {});
    return () => {
      chart.current?.destroy();
      chart.current = null;
    };
  }, []);

  return <div className="chart-box"><canvas ref={canvas} role="img" aria-label={label} /></div>;
}

/** Skips a redraw when a refresh brought the same data. */
const sameProps = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b);

type BarProps = {
  label: string;
  labels: string[];
  values: number[];
  /** Index of the bar to stand out. */
  highlight: number;
  unit: string;
  tooltipSuffix?: string;
  horizontal?: boolean;
  suggestedMax?: number;
  /** Not drawn; a change of accent colour has to redraw the chart. */
  isOn: boolean;
};

export const BarChart = memo(function BarChart(props: BarProps) {
  const { label, labels, values, highlight, unit, tooltipSuffix = "", horizontal = false, suggestedMax } = props;
  return useChart<"bar">(label, ({ line, dim, grid }) => {
    const valueAxis = {
      grid: { color: grid },
      border: { display: false },
      ticks: { callback: (v: string | number) => `${v}${unit}` },
      min: 0,
      suggestedMax,
    };
    const nameAxis = { grid: { display: false }, border: { display: false } };
    return {
      type: "bar",
      data: {
        labels,
        datasets: [{
          data: values,
          backgroundColor: values.map((_, i) => (i === highlight ? line : dim)),
          borderRadius: horizontal ? 6 : 7,
          borderSkipped: false,
        }],
      },
      options: {
        indexAxis: horizontal ? "y" : "x",
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (c) => ` ${c.raw}${unit}${tooltipSuffix}` } },
        },
        scales: horizontal ? { x: valueAxis, y: nameAxis } : { x: nameAxis, y: valueAxis },
      },
    };
  });
}, sameProps);

const SLOT_MS = 15 * 60_000;

/** `end` is the start of the current 15-minute slot. */
export const VoltageChart = memo(function VoltageChart({ voltage, end }: {
  voltage: VoltageResponse; end: number; isOn: boolean;
}) {
  return useChart<"line">("Voltage over the last 24 hours", ({ line, dim, text, grid }) => {
    const bySlot = new Map(voltage.slots.map((slot) => [Date.parse(slot.at), slot]));
    const times = Array.from({ length: 97 }, (_, i) => end - (96 - i) * SLOT_MS);
    const points = times.map((t) => bySlot.get(t));
    const column = (key: "avg" | "min" | "max") => points.map((p) => p?.[key] ?? null);
    const plain = { pointRadius: 0, pointHoverRadius: 0, borderWidth: 0 };
    const limit = (volts: number) => ({
      ...plain, data: times.map(() => volts), borderColor: text, borderWidth: 1, borderDash: [5, 5],
    });
    return {
      type: "line",
      data: {
        labels: times.map((t) => clock(new Date(t))),
        datasets: [
          {
            ...plain,
            data: column("avg"),
            borderColor: line,
            backgroundColor: line,
            borderWidth: 2,
            pointHoverRadius: 4,
            tension: 0.25,
            // A slot with no neighbours has no line to sit on, so give it a dot.
            pointRadius: ({ dataIndex: i }) => (points[i] && !points[i - 1] && !points[i + 1] ? 3 : 0),
          },
          { ...plain, data: column("max"), backgroundColor: dim, fill: "+1" },
          { ...plain, data: column("min") },
          limit(voltage.low),
          limit(voltage.high),
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            displayColors: false,
            filter: (item) => item.datasetIndex === 0 && !!points[item.dataIndex],
            callbacks: {
              label: (c) => {
                const p = points[c.dataIndex];
                return p ? [`Average ${p.avg} V`, `Range ${p.min}–${p.max} V`] : "";
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: { maxTicksLimit: 9, maxRotation: 0, autoSkipPadding: 18 },
          },
          y: {
            grid: { color: grid },
            border: { display: false },
            suggestedMin: voltage.low - 8,
            suggestedMax: voltage.high + 7,
            ticks: { callback: (v) => `${v} V`, maxTicksLimit: 6 },
          },
        },
      },
    };
  });
}, sameProps);

export const currentSlot = (now: Date) => Math.floor(now.getTime() / SLOT_MS) * SLOT_MS;
