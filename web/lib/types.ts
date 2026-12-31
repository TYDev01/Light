/** What the API routes return. The iPhone widget reads these too, so keep the shapes stable. */

export type PowerEvent = { at: string; event: "ON" | "OFF"; duration: number };
export type EventsResponse = { events: PowerEvent[] };

export type Reading = { at: string; watts: number; volts: number | null; amps: number | null };
export type EnergyResponse = {
  latest: Reading | null;
  hours: { at: string; kwh: number }[];
  total_kwh: number;
  since: string | null;
};

export type VoltageSlot = { at: string; avg: number; min: number; max: number };
export type VoltageResponse = { slots: VoltageSlot[]; low: number; high: number };

export type HealthResponse = { last_ok: string | null; stale: boolean; version: string };

export type Purchase = { date: string; amount: number; units: number };
export type PurchasesResponse =
  | { ok: true; tariff: number; purchases: Purchase[] }
  | { ok: false; error: string };
