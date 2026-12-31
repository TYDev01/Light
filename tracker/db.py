"""One database connection, kept open between checks: opening one over the internet is slow."""

from contextlib import contextmanager

import psycopg
from psycopg.conninfo import conninfo_to_dict

import names

_conn = None


def address(url):
    """Extra connection settings for when the router can't find the database's address."""
    found = names.fallback_address(conninfo_to_dict(url).get("host") or "localhost")
    return {"hostaddr": found} if found else {}


@contextmanager
def connect(url):
    """A transaction: saved at the end of the block, or undone if it fails."""
    global _conn
    if _conn is None or _conn.closed:
        # Give up quickly when the internet drops, instead of hanging for minutes.
        _conn = psycopg.connect(
            url, autocommit=True, connect_timeout=10,
            keepalives_idle=20, keepalives_interval=5, keepalives_count=3, tcp_user_timeout=15000,
            **address(url),
        )
    try:
        with _conn.transaction():
            yield _conn
    except psycopg.OperationalError:
        if _conn is not None:
            _conn.close()
        _conn = None
        raise
