"""
Up NEPA? — power tracker (worker)
---------------------------------
Checks a Tuya smart plug every few seconds over your Wi-Fi (or every couple of
minutes through Tuya's cloud if it can't be reached that way) and logs each ON/OFF
change to Postgres. If the plug measures power, it also logs how much energy
the device plugged into it uses. Runs 24/7 on Railway (or any always-on host).

Nothing secret lives in this file. All credentials come from environment
variables — set them in your host's dashboard (see README + .env.example).
"""

from datetime import datetime, timezone, timedelta
from tuya_connector import TuyaOpenAPI
import json
import psycopg
import time
import os

# Load a local .env if one exists (for running on your own machine).
# Harmless on Railway, where variables are injected by the host.
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

import db
import local_plug
import migrate
import alerts  # after load_dotenv, so it sees the settings

# ── CONFIG (from environment — never hardcode secrets here) ──────────────
def env(key, default=None, required=False):
    val = os.environ.get(key, default)
    if required and not val:
        raise SystemExit(f"Missing required environment variable: {key}")
    return val

ACCESS_ID     = env("TUYA_ACCESS_ID", required=True)      # Tuya Cloud project Access ID
ACCESS_SECRET = env("TUYA_ACCESS_SECRET", required=True)  # Tuya Cloud project Access Secret
DEVICE_ID     = env("TUYA_DEVICE_ID", required=True)      # your smart plug's device id
ENDPOINT      = env("TUYA_ENDPOINT", "https://openapi.tuyaeu.com")  # data-center region
DATABASE_URL  = env("DATABASE_URL", required=True)        # Postgres connection string
POLL_INTERVAL = int(env("POLL_INTERVAL", "60"))          # seconds between saved readings

# Seconds between checks of the plug.
LOCAL_EVERY = 5
# Tuya's free plan allows about 26,000 API calls a month; every 60 s would need 43,000.
CLOUD_EVERY = max(POLL_INTERVAL, 120)
# With no successful check for this long, look in Tuya's log for changes that were missed.
GAP_SECS = 3 * max(POLL_INTERVAL, 60)
# While the plug looks offline locally, how often (minutes) to ask Tuya's cloud if it agrees.
CONFIRM_EVERY = 10
# When direct access isn't possible, how often (minutes) to try setting it up again.
LOCAL_RETRY_EVERY = 60

# Offset in hours for the times printed in the logs (Lagos = +1).
# The database stores exact instants, so this never affects the data.
TZ_OFFSET     = float(env("TZ_OFFSET_HOURS", "1"))

# Send an alert when checks have been failing for this many minutes.
FAILING_AFTER = 10

# Normal voltage range, and how many minutes it must stay outside (or back inside)
# before an alert goes out. The longer wait to recover avoids repeat messages.
VOLT_LOW          = float(env("VOLT_LOW", "198"))
VOLT_HIGH         = float(env("VOLT_HIGH", "253"))
VOLT_ALERT_AFTER  = 1
VOLT_NORMAL_AFTER = 5

# Cloud checks only: how often (minutes) to look in Tuya's log for quick off/on presses of
# the plug's own switch. Each look is one extra API call.
SWITCH_LOG_EVERY = 15
# ─────────────────────────────────────────────────────────────────────────

# Connect to Tuya
openapi = TuyaOpenAPI(ENDPOINT, ACCESS_ID, ACCESS_SECRET)
openapi.connect()


def get_device():
    """The plug's current details: 'online' (i.e. grid power is present) and 'status' readings."""
    response = openapi.get(f"/v1.0/devices/{DEVICE_ID}")
    # NOTE: if your Tuya IoT Core subscription lapses, 'result' goes missing
    # and this raises KeyError — that's the #1 silent failure. See README.
    return response["result"]


def find_local_plug():
    """Set up direct access to the plug, or None if Tuya won't share what's needed."""
    try:
        key = get_device()["local_key"]
        shadow = openapi.get(f"/v2.0/cloud/thing/{DEVICE_ID}/shadow/properties")
        codes = {str(item["dp_id"]): item["code"] for item in shadow["result"]["properties"]}
        return local_plug.LocalPlug(DEVICE_ID, key, codes)
    except Exception as e:
        print(f"[LOCAL] Can't check the plug over Wi-Fi ({type(e).__name__}), using Tuya's cloud")
        return None


class Source:
    """Checks the plug over Wi-Fi when it can, otherwise through Tuya's cloud."""

    def __init__(self):
        self.local = find_local_plug()
        self.local_tried = None
        self.asked_cloud = None
        self.interval = LOCAL_EVERY

    def _cloud_due(self, now, seconds):
        # A second of slack, so a check isn't put off for arriving a moment early.
        if self.asked_cloud and (now - self.asked_cloud).total_seconds() < seconds - 1:
            return False
        self.asked_cloud = now
        return True

    def read(self, now):
        """(device, live), where device is None if there's nothing new to say."""
        self.interval = LOCAL_EVERY
        self.local_tried = self.local_tried or now
        if (not self.local or self.local.refused) and now - self.local_tried >= timedelta(minutes=LOCAL_RETRY_EVERY):
            self.local_tried = now
            self.local = find_local_plug()
        if self.local:
            device = self.local.read(now)
            if self.local.ready:
                if device is None or device["online"]:
                    self.asked_cloud = None
                    return device, True
                # Offline. If Tuya still hears from the plug much later, the fault is on our side.
                if self.asked_cloud is None:
                    self.asked_cloud = now
                elif self._cloud_due(now, CONFIRM_EVERY * 60):
                    try:
                        if get_device()["online"]:
                            print("[LOCAL] Tuya says the plug is online: using the cloud until Wi-Fi works again")
                            self.local.ready = False
                            self.asked_cloud = None
                    except Exception as e:  # no internet: the local answer stands
                        print(f"[LOCAL] Could not confirm with Tuya ({type(e).__name__})")
                if self.local.ready:
                    return device, True
        else:
            self.interval = CLOUD_EVERY
        if not self._cloud_due(now, CLOUD_EVERY):
            return None, False
        return get_device(), False


_scales = None


def get_scales():
    """How many decimal places each reading has, e.g. cur_power 605 with scale 1 = 60.5 W."""
    global _scales
    if _scales is None:
        response = openapi.get(f"/v1.0/devices/{DEVICE_ID}/specifications")
        _scales = {
            item["code"]: json.loads(item["values"]).get("scale", 0)
            for item in response["result"]["status"]
            if item["type"] == "Integer"
        }
    return _scales


def read_energy(device):
    """(watts, volts, amps) right now, or None if the plug doesn't measure power."""
    raw = {item["code"]: item["value"] for item in device.get("status") or []}
    if raw.get("cur_power") is None:
        return None
    scales = get_scales()

    def value(code):
        return None if raw.get(code) is None else raw[code] / 10 ** scales.get(code, 0)

    milliamps = value("cur_current")
    return value("cur_power"), value("cur_voltage"), None if milliamps is None else milliamps / 1000


def energy_since(previous, now, watts):
    """Watt-hours used since the previous (time, watts) reading.

    Gaps (power cut, worker stopped) count as zero rather than being guessed.
    """
    if previous is None:
        return 0.0
    then, watts_then = previous
    seconds = (now - then).total_seconds()
    if not 0 < seconds <= GAP_SECS:
        return 0.0
    return (watts_then + watts) / 2 * seconds / 3600


def log_energy(read_at, watts, volts, amps, wh):
    with db.connect(DATABASE_URL) as conn:
        conn.execute(
            "INSERT INTO energy_readings (read_at, watts, volts, amps, wh) VALUES (%s, %s, %s, %s, %s)",
            (read_at, watts, volts, amps, wh),
        )


def log_events(changes):
    """Save [(occurred_at, event, duration_mins)], all or none of them."""
    with db.connect(DATABASE_URL) as conn:
        for change in changes:
            conn.execute(
                "INSERT INTO power_events (occurred_at, event, duration_mins) VALUES (%s, %s, %s)", change
            )
    for _, event, duration_mins in changes:
        print(f"Logged: {event} | {duration_mins} mins")


def online_log(start, end):
    """[(time, is_online)] from Tuya's log, oldest first. Tuya keeps about a week."""
    found, row_key = [], None
    for _ in range(20):  # pages
        query = {
            "type": "1,2", "size": 100,  # 1 = came online, 2 = went offline
            "start_time": int(start.timestamp() * 1000) + 1, "end_time": int(end.timestamp() * 1000),
        }
        if row_key:
            query["start_row_key"] = row_key
        result = openapi.get(f"/v1.0/devices/{DEVICE_ID}/logs", query)["result"]
        found += [
            (datetime.fromtimestamp(item["event_time"] / 1000, end.tzinfo), item["event_id"] == 1)
            for item in result["logs"]
        ]
        row_key = result.get("next_row_key")
        if not result.get("has_next") or not row_key:
            break
    return sorted(set(found))


def missed_changes(log, state, since):
    """Turn Tuya's log into the [(occurred_at, event, duration_mins)] that follow on from `state`."""
    flips = []
    for at, is_online in log:
        if is_online != (flips[-1][1] if flips else state):
            flips.append((at, is_online))
    # Skip blips shorter than one check, as the live tracker would.
    i = 0
    while i + 1 < len(flips):
        if (flips[i + 1][0] - flips[i][0]).total_seconds() < POLL_INTERVAL:
            del flips[i:i + 2]
            i = max(i - 1, 0)
        else:
            i += 1
    changes = []
    for at, is_online in flips:
        changes.append((at, "ON" if is_online else "OFF", round((at - since).total_seconds() / 60, 1)))
        since = at
    return changes


def log_check(now, reading):
    """Lets the dashboard notice when the worker has stopped, and show the live reading."""
    with db.connect(DATABASE_URL) as conn:
        conn.execute(
            "INSERT INTO tracker_status (last_ok, watts, volts, amps) VALUES (%s, %s, %s, %s)"
            " ON CONFLICT (id) DO UPDATE SET last_ok = EXCLUDED.last_ok, watts = EXCLUDED.watts,"
            " volts = EXCLUDED.volts, amps = EXCLUDED.amps",
            (now, *(reading or (None, None, None))),
        )


def fmt_mins(mins):
    hours, mins = divmod(round(mins), 60)
    return f"{hours}h {mins}m" if hours else f"{mins}m"


def change_alert(now, event, duration_mins):
    when, lasted = now.strftime("%H:%M, %d %b"), fmt_mins(duration_mins)
    if event == "ON":
        return f"💡 NEPA is back: {when}\nIt was off for {lasted}."
    return f"🌑 NEPA has gone off: {when}\nIt was on for {lasted}."


def missed_alert(changes):
    if len(changes) == 1:
        return change_alert(*changes[0])
    lines = [f"{'💡 On' if event == 'ON' else '🌑 Off'}: {at:%H:%M, %d %b}" for at, event, _ in changes[-10:]]
    return f"📋 NEPA changed {len(changes)} times while the tracker couldn't check:\n" + "\n".join(lines)


def last_check():
    with db.connect(DATABASE_URL) as conn:
        row = conn.execute("SELECT last_ok FROM tracker_status").fetchone()
    return row and row[0]


class VoltageWatch:
    """Turns voltage readings into an alert when they stay too low, too high or recover."""

    def __init__(self):
        self.reset()

    def reset(self):
        self.reported = "normal"  # what the user was last told
        self.level = "normal"     # what the readings say now
        self.since = self.last = None

    def update(self, now, volts):
        """The message to send, or None."""
        level = "low" if volts < VOLT_LOW else "high" if volts > VOLT_HIGH else "normal"
        missed = self.last is None or (now - self.last).total_seconds() > GAP_SECS
        if level != self.level or missed:
            self.level, self.since = level, now
        self.last = now
        wait = VOLT_NORMAL_AFTER if level == "normal" else VOLT_ALERT_AFTER
        if level == self.reported or now - self.since < timedelta(minutes=wait):
            return None
        self.reported = level
        if level == "normal":
            return f"✅ Voltage is back to normal: {volts:.0f} V."
        return (
            f"⚠️ Voltage is too {level}: {volts:.0f} V, since {self.since:%H:%M}.\n"
            f"Normal is {VOLT_LOW:.0f}–{VOLT_HIGH:.0f} V. Consider unplugging sensitive appliances."
        )


class SwitchWatch:
    """Notices the plug's own switch (its button or the app) being turned off or on.

    This is not a power cut: the plug itself stays online.
    """

    def __init__(self):
        self.state = None      # last known: True = on
        self.seen = None       # time (ms) up to which Tuya's log has been read
        self.looked = None     # when it was last read
        self.waiting = False   # the switch changed but the log doesn't show it yet

    def _changes(self, code, now):
        """[(time, is_on)] from Tuya's log, oldest first, or None if it can't be read."""
        now_ms = int(now.timestamp() * 1000)
        try:
            response = openapi.get(f"/v1.0/devices/{DEVICE_ID}/logs", {
                "type": "7", "codes": code, "size": 100,
                "start_time": max(self.seen + 1, now_ms - 24 * 3600 * 1000), "end_time": now_ms,
            })
            logs = sorted(response["result"]["logs"], key=lambda item: item["event_time"])
        except Exception as e:
            print(f"[SWITCH] Could not read Tuya's log ({type(e).__name__})")
            return None
        if logs:
            self.seen = logs[-1]["event_time"]
        return [
            (datetime.fromtimestamp(item["event_time"] / 1000, now.tzinfo), str(item["value"]).lower() == "true")
            for item in logs if item["code"] == code
        ]

    def update(self, now, device, live):
        """The messages to send, oldest first. `live`: read from the plug itself just now."""
        switches = [s for s in device.get("status") or []
                    if s["code"] in ("switch_1", "switch") and isinstance(s["value"], bool)]
        if not switches:
            return []
        code, is_on = switches[0]["code"], switches[0]["value"]
        if self.state is None:  # just started: nothing to compare with yet
            self.state, self.looked, self.seen = is_on, now, int(now.timestamp() * 1000)
            return []
        if live:
            changed, self.state, self.waiting = is_on != self.state, is_on, False
            self.looked, self.seen = now, int(now.timestamp() * 1000)
            return [self._message(now, is_on)] if changed else []
        if is_on == self.state and now - self.looked < timedelta(minutes=SWITCH_LOG_EVERY):
            return []

        changes = self._changes(code, now)
        self.looked = now
        messages = []
        for at, on in changes or []:
            if on != self.state:
                self.state = on
                messages.append(self._message(at, on))
        if self.state == is_on:
            self.waiting = False
        elif changes is None or self.waiting:  # no log to go by: report it as of now
            self.state, self.waiting = is_on, False
            messages.append(self._message(now, is_on))
        else:
            self.waiting = True  # give the log one more check to catch up
        return messages

    @staticmethod
    def _message(at, on):
        if on:
            return f"🔌 The plug was switched on: {at:%H:%M, %d %b}."
        return f"🔌 The plug was switched off: {at:%H:%M, %d %b}.\nThis isn't a power cut: only what's plugged into it has no power."


def recover_state():
    """Read the last event so state survives a restart/redeploy.

    A database error here stops the worker on purpose: carrying on without the
    last state would silently miss a change.
    """
    with db.connect(DATABASE_URL) as conn:
        row = conn.execute(
            "SELECT event, occurred_at FROM power_events ORDER BY occurred_at DESC, id DESC LIMIT 1"
        ).fetchone()
    if row is None:
        return None, None
    event, occurred_at = row
    print(f"Recovered state: {event} since {occurred_at}")
    return event == "ON", occurred_at


def main():
    print("NEPA Tracker running...")
    alerts.remember("~/.local/share/nepa-tracker/unsent-alerts.json")
    migrate.apply(DATABASE_URL)
    last_state, last_change_time = recover_state()
    last_ok = last_check()
    caught_up, log_failures = False, 0  # have changes missed before now been filled in?
    last_reading = None  # (time, watts)
    source = Source()
    unsaved_wh, saved_at = 0.0, None  # energy is added up between saved readings
    printed_at = None
    voltage = VoltageWatch()
    switch = SwitchWatch()
    failing_since = failing_alert = None
    local_tz = timezone(timedelta(hours=TZ_OFFSET))

    while True:
        try:
            now = datetime.now(local_tz)
            device, live = source.read(now)
            if device is None:
                alerts.flush()
                time.sleep(source.interval)
                continue
            is_online = device["online"]
            now = datetime.now(local_tz)
            timestamp = now.strftime("%Y-%m-%d %H:%M:%S")

            if last_ok and (now - last_ok).total_seconds() > GAP_SECS:
                caught_up = False
            if not caught_up and last_state is not None:
                try:
                    # Start a little early in case Tuya was slow to show a change.
                    start = max(last_change_time, (last_ok or last_change_time) - timedelta(minutes=5))
                    missed = missed_changes(online_log(start, now), last_state, last_change_time)
                except Exception as e:
                    log_failures += 1
                    if log_failures < 3:
                        raise RuntimeError(f"Could not read Tuya's log, will retry ({type(e).__name__})") from e
                    print("[GAP] Giving up on Tuya's log: changes during the gap may be missing")
                    missed = []
                if missed:
                    print(f"[GAP] Filling in {len(missed)} missed change(s) from Tuya's log")
                    log_events(missed)
                    alerts.queue(missed_alert(missed))
                    last_change_time, last_state = missed[-1][0], missed[-1][1] == "ON"
            caught_up, log_failures = True, 0

            if last_state is None:
                last_state = is_online
                last_change_time = now
                label = "ONLINE (NEPA ON)" if is_online else "OFFLINE (NEPA OFF)"
                print(f"[{timestamp}] Initial state: {label}")

            elif is_online != last_state:
                at = max(device.get("since", now), last_change_time)
                duration_mins = round((at - last_change_time).total_seconds() / 60, 1)
                event = "ON" if is_online else "OFF"
                prev = "OFF" if is_online else "ON"
                print(f"\n[{timestamp}] NEPA {event} — previous {prev} phase: {duration_mins} mins\n")
                log_events([(at, event, duration_mins)])
                alerts.queue(change_alert(at, event, duration_mins))
                last_state = is_online
                last_change_time = at

            elif printed_at is None or (now - printed_at).total_seconds() >= POLL_INTERVAL - 1:
                printed_at = now
                print(f"[{timestamp}] {'ONLINE' if is_online else 'OFFLINE'} — no change")

            # When the plug is offline, Tuya keeps returning its last readings, so skip them.
            reading = read_energy(device) if is_online else None
            log_check(now, reading)
            last_ok = now

            if is_online:
                for message in switch.update(now, device, live):
                    alerts.queue(message)

            if reading is None:
                if unsaved_wh:  # used just before the power went
                    log_energy(*last_reading, None, None, unsaved_wh)
                    unsaved_wh = 0.0
                last_reading = saved_at = None
                voltage.reset()
            else:
                watts, volts, amps = reading
                message = None if volts is None else voltage.update(now, volts)
                if message:
                    alerts.queue(message)
                unsaved_wh += energy_since(last_reading, now, watts)
                last_reading = (now, watts)
                if saved_at is None or (now - saved_at).total_seconds() >= POLL_INTERVAL - 1:
                    log_energy(now, watts, volts, amps, unsaved_wh)
                    unsaved_wh, saved_at = 0.0, now

            # If the failure alert never got out, the internet was down: no need to mention it now.
            if failing_alert and not alerts.cancel(failing_alert):
                alerts.queue("✅ The tracker is working again.")
            failing_since = failing_alert = None

        except Exception as e:
            print(f"[ERROR] {e}")
            now = datetime.now(local_tz)
            failing_since = failing_since or now
            if not failing_alert and now - failing_since >= timedelta(minutes=FAILING_AFTER):
                failing_alert = (
                    f"⚠️ The tracker has had errors since {failing_since:%H:%M, %d %b}."
                    " Power changes may not be recorded. Check its log."
                )
                alerts.queue(failing_alert)

            alerts.flush()
            time.sleep(15 if isinstance(e, (local_plug.NetworkDown, psycopg.OperationalError)) else POLL_INTERVAL)
            continue

        alerts.flush()
        time.sleep(source.interval)


if __name__ == "__main__":
    main()
