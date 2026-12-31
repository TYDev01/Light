"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getJson, getPurchases, signOut } from "@/lib/api";
import { CONFIG } from "@/lib/config";
import { clock } from "@/lib/format";
import { computePower, type PowerStats } from "@/lib/power";
import type { EnergyResponse, EventsResponse, HealthResponse, PowerEvent, Purchase, VoltageResponse } from "@/lib/types";
import { useAutoReload } from "@/lib/use-auto-reload";
import { Shell } from "./Shell";
import { StaleBanner } from "./StaleBanner";

type Data = {
  at: Date;
  events: PowerEvent[];
  energy: EnergyResponse | null;
  voltage: VoltageResponse | null;
  health: HealthResponse | null;
};

/** Set once the right PIN has been entered. */
export type Unlocked = { pin: string; tariff: number; purchases: Purchase[] };

type Dashboard = Omit<Data, "at"> & {
  now: Date;
  power: PowerStats;
  unlocked: Unlocked | null;
  changeUnlocked: (next: Unlocked | null) => void;
};

const DashboardContext = createContext<Dashboard | null>(null);

/** The live data, for anything shown on a dashboard page. */
export function useDashboard(): Dashboard {
  const value = useContext(DashboardContext);
  if (!value) throw new Error("useDashboard needs a DashboardProvider above it");
  return value;
}

const PIN_KEY = "np_pin"; // kept for this browser tab only

function storePin(pin: string | null) {
  try {
    if (pin) sessionStorage.setItem(PIN_KEY, pin);
    else sessionStorage.removeItem(PIN_KEY);
  } catch { /* storage can be blocked; the PIN is then asked for again after a reload */ }
}

function storedPin(): string | null {
  try { return sessionStorage.getItem(PIN_KEY); } catch { return null; }
}

/** Fetches everything now and every few seconds. Keeps the last good data through a failure. */
function useLiveData() {
  const [data, setData] = useState<Data | null>(null);
  const [failing, setFailing] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    async function load() {
      const [events, energy, voltage, health] = await Promise.all([
        getJson<EventsResponse>("events"),
        getJson<EnergyResponse>("energy"),
        getJson<VoltageResponse>("voltage"),
        getJson<HealthResponse>("health"),
      ]);
      if (stopped) return;
      setFailing(!events);
      if (events) setData({ at: new Date(), events: events.events, energy, voltage, health });
      timer = setTimeout(load, CONFIG.refreshMs);
    }
    load();
    return () => { stopped = true; clearTimeout(timer); };
  }, []);
  return { data, failing };
}

/** Keeps the data and the unlocked PIN while moving between pages, and draws the frame around them. */
export function DashboardProvider({ canSignOut, version, children }: {
  canSignOut: boolean; version: string; children: ReactNode;
}) {
  const { data, failing } = useLiveData();
  useAutoReload(version, data?.health?.version, data?.at);
  const [unlocked, setUnlocked] = useState<Unlocked | null>(null);
  const pin = useRef<string | null>(null);

  const changeUnlocked = useCallback((next: Unlocked | null) => {
    pin.current = next?.pin ?? null;
    storePin(pin.current);
    setUnlocked(next);
  }, []);

  // Unlock again after a reload, and pick up top-ups logged on another device.
  useEffect(() => {
    pin.current = storedPin();
    async function refresh() {
      const used = pin.current;
      if (!used) return;
      const result = await getPurchases(used);
      if (pin.current !== used) return; // hidden or changed meanwhile
      if (result.ok) setUnlocked({ pin: used, tariff: result.tariff, purchases: result.purchases });
      else if (result.error === "bad_pin") changeUnlocked(null);
    }
    refresh();
    const timer = setInterval(refresh, 60_000);
    return () => clearInterval(timer);
  }, [changeUnlocked]);

  const onSignOut = canSignOut ? () => { storePin(null); void signOut(); } : undefined;
  const power = useMemo(() => data && computePower(data.events, data.at), [data]);
  if (!data || !power) {
    return (
      <Shell onSignOut={onSignOut} isOn={null} updated="Updating…" status={failing ? "Connection lost · trying again" : "Live"}>
        <div className="loading">
          {failing
            ? <div>Couldn&apos;t reach the data. Trying again…</div>
            : <><div className="spinner" /><div>Checking the light situation…</div></>}
        </div>
      </Shell>
    );
  }

  const { at: now, ...rest } = data;
  return (
    <Shell onSignOut={onSignOut} isOn={power.isOn} updated={`Updated ${clock(now)}`}
      status={failing ? "Connection lost · trying again" : `Live · updates every ${CONFIG.refreshMs / 1000} seconds`}>
      <StaleBanner health={data.health} />
      <DashboardContext value={{ ...rest, now, power, unlocked, changeUnlocked }}>{children}</DashboardContext>
    </Shell>
  );
}
