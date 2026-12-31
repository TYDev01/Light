"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { addPurchase, getPurchases } from "@/lib/api";
import { CONFIG } from "@/lib/config";
import { dayKey, money, shortDate } from "@/lib/format";
import { computeSpend } from "@/lib/spend";
import type { Purchase } from "@/lib/types";
import { SecretInput } from "./SecretInput";
import { Empty, Note, Panel, Tile } from "./ui";

/** Set once the right PIN has been entered. */
export type Unlocked = { pin: string; tariff: number; purchases: Purchase[] };

function Locked({ onUnlock }: { onUnlock: (unlocked: Unlocked) => void }) {
  const [pin, setPin] = useState("");
  const [message, setMessage] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function unlock(e: FormEvent) {
    e.preventDefault();
    const entered = pin.trim();
    if (!entered) return;
    setMessage("Checking…");
    const result = await getPurchases(entered);
    if (result.ok) return onUnlock({ pin: entered, tariff: result.tariff, purchases: result.purchases });
    if (result.error === "bad_pin") {
      setMessage("Wrong PIN — try again.");
      setPin("");
      input.current?.focus();
    } else {
      setMessage(result.error === "too_many" ? "Too many wrong tries. Wait 15 minutes."
        : "Could not reach the server. Try again.");
    }
  }

  return (
    <Panel title="Electricity Spend" className="spend-card locked" action={<div className="spend-lockpill">Private</div>}>
      {/* Made-up figures behind the blur; the real ones never leave the server without the PIN. */}
      <div className="spend-grid" aria-hidden="true">
        <Tile label="Spent · 30 days" value={money(48500)} />
        <Tile label="Per day" value={money(1610)} />
        <Tile label="Per grid-hour" value={money(138)} />
        <Tile label="Avg draw" value="0.9" unit="kW" />
      </div>
      <div className="lock-overlay">
        <div className="lock-glyph" aria-hidden="true">🔒</div>
        <div className="lock-title">Spend is private</div>
        <div className="lock-sub">Enter your PIN to view and log top-ups</div>
        <form className="pin-row" onSubmit={unlock}>
          <SecretInput name="PIN" ref={input} className="pin-input" inputMode="numeric" maxLength={6} placeholder="PIN"
            aria-label="PIN" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} />
          <button className="btn" type="submit">Unlock</button>
        </form>
        <div className="pin-err" role="status">{message}</div>
      </div>
    </Panel>
  );
}

function TopUpDialog({ unlocked, onSaved, onClose }: {
  unlocked: Unlocked; onSaved: (unlocked: Unlocked) => void; onClose: () => void;
}) {
  const [date, setDate] = useState(() => dayKey(new Date()));
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const value = Number(amount) || 0;

  useEffect(() => {
    const close = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    addEventListener("keydown", close);
    return () => removeEventListener("keydown", close);
  }, [onClose]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!date) return setError("Pick a date.");
    if (value <= 0) return setError("Enter a valid amount.");
    setSaving(true);
    setError("");
    const result = await addPurchase(unlocked.pin, date, value);
    setSaving(false);
    if (!result.ok) return setError("Could not confirm the save. Check your connection and try again.");
    onSaved({ ...unlocked, tariff: result.tariff, purchases: result.purchases });
    onClose();
  }

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="modal" role="dialog" aria-modal="true" aria-labelledby="topup-title" onSubmit={save} noValidate>
        <div className="modal-title" id="topup-title">Log a top-up</div>
        <label className="modal-label" htmlFor="topup-date">Date</label>
        <input id="topup-date" type="date" className="modal-input" value={date} onChange={(e) => setDate(e.target.value)} />
        <label className="modal-label" htmlFor="topup-amount">Amount ({CONFIG.currency})</label>
        <input id="topup-amount" type="number" inputMode="numeric" min="0" step="50" className="modal-input" autoFocus
          placeholder="e.g. 20000" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <div className="modal-units">
          {value > 0
            ? `≈ ${(value / unlocked.tariff).toFixed(1)} units  (@ ${CONFIG.currency}${unlocked.tariff}/unit)`
            : "≈ — units"}
        </div>
        <div className="modal-err" role="alert">{error}</div>
        <div className="modal-btns">
          <button className="btn-ghost" type="button" onClick={onClose}>Cancel</button>
          <button className="btn" type="submit" disabled={saving}>{saving ? "Saving…" : "Save top-up"}</button>
        </div>
      </form>
    </div>
  );
}

function Summary({ unlocked, daily, now }: { unlocked: Unlocked; daily: Record<string, number>; now: Date }) {
  const s = computeSpend(unlocked.purchases, unlocked.tariff, daily, now);
  const nepa = s.gridHoursPerDay.toFixed(1);
  return (
    <>
      <div className="spend-grid">
        <Tile label="Spent · 30 days" value={money(s.spend30)}
          note={<Note tone="dim">{s.count30} top-up{s.count30 === 1 ? "" : "s"}</Note>} />
        {s.perDay !== null && s.lastsDays !== null
          ? <Tile label="Per day" value={money(s.perDay)}
              note={<Note tone="blue">{CONFIG.currency}{Math.round(CONFIG.refTopup / 1000)}k ≈ {Math.round(s.lastsDays)}d</Note>} />
          : <Tile label="Per day" value="—" note={<Note tone="dim">A few more top-ups</Note>} />}
        {s.perGridHour !== null
          ? <Tile label="Per grid-hour" value={money(s.perGridHour)} note={<Note tone="dim">~{nepa}h NEPA/day</Note>} />
          : <Tile label="Per grid-hour" value="—"
              note={<Note tone="dim">{s.spend30 > 0 ? "Collecting…" : "No recent top-ups"}</Note>} />}
        {s.avgDrawKw !== null
          ? <Tile label="Avg draw" value={s.avgDrawKw.toFixed(1)} unit="kW" note={<Note tone="green">while power&apos;s on</Note>} />
          : <Tile label="Avg draw" value="—" note={<Note tone="dim">Collecting…</Note>} />}
      </div>
      <div className="spend-narr">
        Over the last 30 days you&apos;ve topped up <strong>{money(s.spend30)}</strong> — about{" "}
        <strong>{Math.round(s.units30)} units</strong>.
        {s.perGridHour !== null && (
          <> NEPA ran roughly <strong>{nepa} h/day</strong> in that window, so each real hour of grid power costs you
            about <strong>{money(s.perGridHour)}</strong>.</>
        )}
        {s.lastsDays !== null && (
          <> At this pace, a <strong>{money(CONFIG.refTopup)}</strong> top-up lasts about{" "}
            <strong>{Math.round(s.lastsDays)} days</strong>.</>
        )}
      </div>
      <div className="spend-recent">
        {s.recent.map((p, i) => (
          <div className="spend-recent-row" key={i}>
            <span><strong>{shortDate(p.day)}</strong></span>
            <span>{money(p.amount)} · {Math.round(p.units)} units</span>
          </div>
        ))}
      </div>
    </>
  );
}

export function Spend({ unlocked, onChange, daily, now }: {
  unlocked: Unlocked | null;
  onChange: (unlocked: Unlocked | null) => void;
  daily: Record<string, number>;
  now: Date;
}) {
  const [adding, setAdding] = useState(false);
  if (!unlocked) return <Locked onUnlock={onChange} />;
  return (
    <>
      <Panel title="Electricity Spend" className="spend-card" action={
        <div className="spend-actions">
          <button className="btn" type="button" onClick={() => setAdding(true)}>+ Log a top-up</button>
          <button className="btn-ghost" type="button" onClick={() => { setAdding(false); onChange(null); }}>Hide</button>
        </div>
      }>
        {unlocked.purchases.length > 0
          ? <Summary unlocked={unlocked} daily={daily} now={now} />
          : <Empty>No top-ups logged yet. Tap “Log a top-up” to add your first one — insights appear here once there&apos;s data.</Empty>}
      </Panel>
      {adding && <TopUpDialog unlocked={unlocked} onSaved={onChange} onClose={() => setAdding(false)} />}
    </>
  );
}
