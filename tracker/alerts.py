"""
Up NEPA? — Telegram alerts (optional)
-------------------------------------
Off unless TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are both set in .env.

Run this file to set it up:  .venv/bin/python tracker/alerts.py
"""

import json
import os
import time
from pathlib import Path

import requests
from dotenv import load_dotenv

import names

load_dotenv()
names.install()

TOKEN   = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
CHAT_ID = os.environ.get("TELEGRAM_CHAT_ID", "").strip()

RETRY_SECS = 30  # after a failed send, wait this long before trying again

_retry_at = 0
_pending = []  # messages not delivered yet, oldest first
_file = None   # where they are also kept, so a restart doesn't lose them


def remember(path):
    """Keep undelivered messages in this file, starting with any left from last time."""
    global _file
    _file = Path(path).expanduser()
    try:
        _pending[:0] = [text for text in json.loads(_file.read_text()) if isinstance(text, str)]
    except FileNotFoundError:
        pass
    except (OSError, ValueError, TypeError) as e:
        print(f"[ALERT] Could not read the unsent alerts ({type(e).__name__})")


def _save():
    if not _file:
        return
    try:
        _file.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        partial = _file.with_suffix(".partial")
        partial.write_text(json.dumps(_pending, ensure_ascii=False))
        partial.replace(_file)
    except OSError as e:  # never let this stop the tracker
        print(f"[ALERT] Could not save the unsent alerts ({type(e).__name__})")


def _call(method, **params):
    """Telegram's 'result', or None on failure. Never prints the URL: it contains the token."""
    try:
        reply = requests.post(f"https://api.telegram.org/bot{TOKEN}/{method}", json=params, timeout=10).json()
    except (requests.RequestException, ValueError) as e:
        print(f"[ALERT] Telegram not reachable ({type(e).__name__})")
        return None
    if not reply.get("ok"):
        print(f"[ALERT] Telegram refused: {reply.get('description')}")
        return None
    return reply["result"]


def queue(text):
    if TOKEN and CHAT_ID:
        _pending.append(text)
        del _pending[:-50]
        _save()


def cancel(text):
    """Drop a message that hasn't gone out yet. False if it was already sent."""
    if text in _pending:
        _pending.remove(text)
        _save()
        return True
    return False


def flush():
    """Send what's waiting. Anything that fails stays queued."""
    global _retry_at
    if time.monotonic() < _retry_at:
        return
    while _pending:
        if _call("sendMessage", chat_id=CHAT_ID, text=_pending[0]) is None:
            _retry_at = time.monotonic() + RETRY_SECS
            return
        _pending.pop(0)
        _save()


def setup():
    if not TOKEN:
        raise SystemExit("Set TELEGRAM_BOT_TOKEN in .env first (message @BotFather on Telegram, send /newbot).")
    if CHAT_ID:
        sent = _call("sendMessage", chat_id=CHAT_ID, text="✅ Up NEPA? alerts are working.")
        raise SystemExit("Test message sent." if sent else "Test message failed.")
    chats = {}
    for update in _call("getUpdates") or []:
        chat = (update.get("message") or {}).get("chat")
        if chat:
            chats[chat["id"]] = chat.get("title") or chat.get("first_name") or ""
    if not chats:
        raise SystemExit("No messages found. Send your bot any message on Telegram, then run this again.")
    print("Put the right one in .env, then run this again to send a test:")
    for chat_id, name in chats.items():
        print(f"  TELEGRAM_CHAT_ID={chat_id}   ({name})")


if __name__ == "__main__":
    setup()
