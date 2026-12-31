"""
Up NEPA? — database migrations
------------------------------
Runs each file in migrations/ once, in order, and remembers which are done. The worker
does this whenever it starts. By hand:  .venv/bin/python tracker/migrate.py
"""

import os
from pathlib import Path

import psycopg

import db

FOLDER = Path(__file__).resolve().parent.parent / "migrations"
LOCK = 736_372_001  # any fixed number: stops two copies migrating at once


def apply(database_url, folder=FOLDER):
    """Apply what's new and return the names. A failure undoes that file and is raised."""
    files = sorted(folder.glob("*.sql"))
    if not files:
        raise RuntimeError(f"No migrations found in {folder}")
    applied = []
    with psycopg.connect(
        database_url, autocommit=True, options="-c client_min_messages=warning", **db.address(database_url)
    ) as conn:
        conn.execute("SELECT pg_advisory_lock(%s)", (LOCK,))  # released when the connection closes
        conn.execute(
            "CREATE TABLE IF NOT EXISTS schema_migrations ("
            " name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())"
        )
        done = {name for (name,) in conn.execute("SELECT name FROM schema_migrations")}
        for file in files:
            if file.name in done:
                continue
            with conn.transaction():
                conn.execute(file.read_text(encoding="utf-8"))
                conn.execute("INSERT INTO schema_migrations (name) VALUES (%s)", (file.name,))
            print(f"[DB] Applied {file.name}")
            applied.append(file.name)
    return applied


if __name__ == "__main__":
    from dotenv import load_dotenv

    load_dotenv()
    if not os.environ.get("DATABASE_URL"):
        raise SystemExit("Missing required environment variable: DATABASE_URL")
    if not apply(os.environ["DATABASE_URL"]):
        print("The database is up to date.")
