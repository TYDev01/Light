"""
Up NEPA? — web server
---------------------
Serves the dashboard and the JSON API it reads from Postgres:

  GET  /api/events[?limit=N]             -> { events: [{ at, event, duration }] }
                                            oldest first; limit keeps the newest N
  GET  /api/energy                       -> { latest: { at, watts, volts, amps } | null,
                                              hours: [{ at, kwh }], total_kwh, since }
                                            hours covers the last 32 days
  GET  /api/voltage                      -> { slots: [{ at, avg, min, max }], low, high }
                                            last 24 hours, one slot per 15 minutes with readings
  GET  /api/health                       -> { last_ok, stale } (is the worker still checking?)
  GET  /api/purchases   (X-Pin header)   -> { ok, purchases: [...], tariff }
  POST /api/purchases   (X-Pin header)   -> same, after saving { date, amount }
"""

from datetime import date
from pathlib import Path
import hmac
import os

from dotenv import load_dotenv
from flask import Flask, jsonify, request, send_from_directory
import psycopg

load_dotenv()


def env(key):
    val = os.environ.get(key)
    if not val:
        raise SystemExit(f"Missing required environment variable: {key}")
    return val


DATABASE_URL = env("DATABASE_URL")
SPEND_PIN    = env("SPEND_PIN")
TARIFF       = float(os.environ.get("TARIFF", "67.5"))  # price per electricity unit
STALE_SECS   = max(300, 3 * int(os.environ.get("POLL_INTERVAL", "60")))
VOLT_LOW     = float(os.environ.get("VOLT_LOW", "198"))   # normal voltage range
VOLT_HIGH    = float(os.environ.get("VOLT_HIGH", "253"))
MAX_AMOUNT   = 1_000_000_000
DASHBOARD    = Path(__file__).resolve().parent.parent / "dashboard"

app = Flask(__name__, static_folder=None)


@app.after_request
def no_store(response):
    if request.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/")
def dashboard():
    return send_from_directory(DASHBOARD, "index.html")


@app.get("/api/events")
def events():
    limit = request.args.get("limit", type=int)  # None = no limit
    if limit is not None and limit < 1:
        return jsonify(error="bad_limit"), 400
    with psycopg.connect(DATABASE_URL) as conn:
        rows = conn.execute(
            "SELECT occurred_at, event, duration_mins FROM power_events"
            " ORDER BY occurred_at DESC, id DESC LIMIT %s",
            (limit,),
        ).fetchall()
    return jsonify(events=[
        {"at": at.isoformat(), "event": event, "duration": float(mins)}
        for at, event, mins in reversed(rows)
    ])


@app.get("/api/energy")
def energy():
    def num(value):
        return None if value is None else float(value)

    with psycopg.connect(DATABASE_URL) as conn:
        latest = conn.execute(
            "SELECT last_ok, watts, volts, amps FROM tracker_status WHERE watts IS NOT NULL"
        ).fetchone()
        hours = conn.execute(
            "SELECT date_trunc('hour', read_at) AS hour, sum(wh) / 1000 FROM energy_readings"
            " WHERE read_at > now() - interval '32 days' GROUP BY hour ORDER BY hour"
        ).fetchall()
        total, since = conn.execute(
            "SELECT coalesce(sum(wh), 0) / 1000, min(read_at) FROM energy_readings"
        ).fetchone()
    return jsonify(
        latest=latest and {
            "at": latest[0].isoformat(), "watts": num(latest[1]),
            "volts": num(latest[2]), "amps": num(latest[3]),
        },
        hours=[{"at": at.isoformat(), "kwh": float(kwh)} for at, kwh in hours],
        total_kwh=float(total),
        since=since and since.isoformat(),
    )


@app.get("/api/voltage")
def voltage():
    with psycopg.connect(DATABASE_URL) as conn:
        rows = conn.execute(
            "SELECT date_bin('15 minutes', read_at, 'epoch'::timestamptz) AS slot,"
            " avg(volts), min(volts), max(volts) FROM energy_readings"
            " WHERE read_at > now() - interval '24 hours' AND volts IS NOT NULL"
            " GROUP BY slot ORDER BY slot"
        ).fetchall()
    return jsonify(low=VOLT_LOW, high=VOLT_HIGH, slots=[
        {"at": at.isoformat(), "avg": round(float(avg), 1), "min": float(low), "max": float(high)}
        for at, avg, low, high in rows
    ])


@app.get("/api/health")
def health():
    with psycopg.connect(DATABASE_URL) as conn:
        row = conn.execute(
            "SELECT last_ok, now() - last_ok > make_interval(secs => %s) FROM tracker_status",
            (STALE_SECS,),
        ).fetchone()
    last_ok, stale = row or (None, True)
    return jsonify(last_ok=last_ok and last_ok.isoformat(), stale=stale)


def pin_ok():
    return hmac.compare_digest(request.headers.get("X-Pin", "").encode(), SPEND_PIN.encode())


def purchases_json(conn):
    rows = conn.execute(
        "SELECT purchased_on, amount, units FROM purchases ORDER BY purchased_on, id"
    ).fetchall()
    return jsonify(ok=True, tariff=TARIFF, purchases=[
        {"date": day.isoformat(), "amount": float(amount), "units": float(units)}
        for day, amount, units in rows
    ])


@app.get("/api/purchases")
def list_purchases():
    if not pin_ok():
        return jsonify(ok=False, error="bad_pin"), 401
    with psycopg.connect(DATABASE_URL) as conn:
        return purchases_json(conn)


@app.post("/api/purchases")
def add_purchase():
    if not pin_ok():
        return jsonify(ok=False, error="bad_pin"), 401
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify(ok=False, error="bad_request"), 400
    try:
        amount = round(float(body.get("amount")), 2)
    except (TypeError, ValueError, OverflowError):
        amount = 0
    if not 0 < amount <= MAX_AMOUNT:
        return jsonify(ok=False, error="bad_amount"), 400
    try:
        day = date.fromisoformat(body.get("date"))
    except (TypeError, ValueError):
        return jsonify(ok=False, error="bad_date"), 400
    with psycopg.connect(DATABASE_URL) as conn:
        conn.execute(
            "INSERT INTO purchases (purchased_on, amount, units) VALUES (%s, %s, %s)",
            (day, amount, amount / TARIFF),
        )
        return purchases_json(conn)


if __name__ == "__main__":
    app.run(host=os.environ.get("HOST", "127.0.0.1"), port=int(os.environ.get("PORT", "8000")))
