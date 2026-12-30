"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getJson, getPurchases, signOut } from "@/lib/api";
import { CONFIG } from "@/lib/config";
import { computePower } from "@/lib/power";
import type { EnergyResponse, EventsResponse, HealthResponse, PowerEvent, VoltageResponse } from "@/lib/types";
import { Energy, Events, Hours, Overview, StaleBanner, Trends, Voltage, updatedAt } from "./Sections";
import { Shell } from "./Shell";
import { Spend, type Unlocked } from "./Spend";

type Data = {
  at: Date;
  events: PowerEvent[];
  energy: EnergyResponse | null;
  voltage: VoltageResponse | null;
  health: HealthResponse | null;
};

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

export function Dashboard({ canSignOut }: { canSignOut: boolean }) {
  const { data, failing } = useLiveData();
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

  const { at: now, events, energy, voltage, health } = data;
  const { isOn } = power;
  return (
    <Shell onSignOut={onSignOut} isOn={isOn} updated={updatedAt(now)}
      status={failing ? "Connection lost · trying again" : `Live · updates every ${CONFIG.refreshMs / 1000} seconds`}>
      <StaleBanner health={health} />
      <Overview power={power} />
      <Trends power={power} />
      <Hours power={power} />
      <section id="energy"><Energy energy={energy} tariff={unlocked?.tariff ?? null} now={now} isOn={isOn} /></section>
      <section id="voltage"><Voltage voltage={voltage} energy={energy} now={now} isOn={isOn} /></section>
      <section id="spend"><Spend unlocked={unlocked} onChange={changeUnlocked} daily={power.daily} now={now} /></section>
      <Events events={events} />
    </Shell>
  );
}
