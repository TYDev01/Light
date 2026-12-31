"""
Up NEPA? — database backup
--------------------------
Saves a copy of the database to BACKUP_DIR and keeps the newest BACKUP_KEEP copies.
service/install.sh runs it every day. To run it now:  .venv/bin/python tracker/backup.py

Restore a copy:  pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" FILE
"""

import os
import shutil
import subprocess
import time
from datetime import datetime
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

import alerts  # after load_dotenv, so it sees the settings
from psycopg.conninfo import conninfo_to_dict

FOLDER = Path(os.environ.get("BACKUP_DIR") or "~/.local/share/nepa-backups/daily").expanduser()
KEEP = max(1, int(os.environ.get("BACKUP_KEEP") or 30))
RETRY_SECS = 600
ALERT_AFTER = 6         # failed tries before a Telegram alert (about an hour)
ALERT_EVERY = 144       # then again after this many more (about a day)


def program(name):
    """The newest installed version: pg_dump refuses to copy a database newer than itself."""
    found = sorted(Path("/usr/lib/postgresql").glob(f"*/bin/{name}"), key=lambda p: float(p.parts[-3]))
    path = str(found[-1]) if found else shutil.which(name)
    if not path:
        raise RuntimeError(f"{name} isn't installed")
    return path


def run(*command, env=None):
    done = subprocess.run(command, env=env, capture_output=True, text=True, timeout=600)
    if done.returncode:
        raise RuntimeError(done.stderr.strip() or f"{command[0]} failed")
    return done.stdout


def connection_env():
    """The database address as environment variables, so the password never shows in the process list."""
    names = {"dbname": "PGDATABASE", "sslmode": "PGSSLMODE", "host": "PGHOST", "port": "PGPORT",
             "user": "PGUSER", "password": "PGPASSWORD"}
    parts = conninfo_to_dict(os.environ["DATABASE_URL"])
    return {**os.environ, "PGCONNECT_TIMEOUT": "15", **{names[k]: str(v) for k, v in parts.items() if k in names}}


def backup():
    FOLDER.mkdir(parents=True, exist_ok=True, mode=0o700)
    target = FOLDER / f"nepa-{datetime.now():%Y%m%d-%H%M%S}.dump"
    partial = target.with_suffix(".partial")
    try:
        partial.touch(mode=0o600)
        run(program("pg_dump"), "-Fc", "--no-owner", "--no-acl", "-f", str(partial), env=connection_env())
        # Read the whole copy back, so a damaged one never counts as a backup.
        run(program("pg_restore"), "-f", os.devnull, str(partial))
        if "TABLE DATA public power_events" not in run(program("pg_restore"), "--list", str(partial)):
            raise RuntimeError("the copy has no power history in it")
        partial.rename(target)
    finally:
        partial.unlink(missing_ok=True)
    # Only after a good copy, so failures never use up the old ones.
    for old in sorted(FOLDER.glob("nepa-*.dump"))[:-KEEP]:
        old.unlink()
    return target


def main():
    if not os.environ.get("DATABASE_URL"):
        raise SystemExit("Missing required environment variable: DATABASE_URL")
    tries = 0
    while True:
        try:
            saved = backup()
        except (RuntimeError, OSError, subprocess.SubprocessError) as e:
            tries += 1
            print(f"Backup failed, trying again in {RETRY_SECS // 60} minutes: {e}")
            if tries >= ALERT_AFTER and (tries - ALERT_AFTER) % ALERT_EVERY == 0:
                alerts.queue("⚠️ Up NEPA? hasn't been able to back up its database. It keeps trying. "
                             "Details: journalctl --user -u nepa-backup")
            alerts.flush()
            time.sleep(RETRY_SECS)
            continue
        print(f"Saved {saved} ({saved.stat().st_size / 1024:.0f} KB)")
        if tries >= ALERT_AFTER:
            alerts.queue("✅ Up NEPA? backups are working again.")
            alerts.flush()
        return


if __name__ == "__main__":
    main()
