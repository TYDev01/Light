"""
Up NEPA? — reads the plug directly over your Wi-Fi
--------------------------------------------------
Answers in milliseconds and doesn't use up Tuya's monthly API calls. The worker needs to be
on the same network as the plug; if it isn't, the worker falls back to Tuya's cloud.
"""

import socket
import struct
import subprocess
from datetime import timedelta

import tinytuya

# How long the plug must be silent before it counts as offline.
OFFLINE_AFTER = timedelta(seconds=10)
# While it's offline, how often to search the network in case its address changed.
SEARCH_EVERY = timedelta(minutes=5)


class NetworkDown(Exception):
    """This computer can't reach the router, so it can't tell whether the plug has power."""


def router_reachable():
    try:
        with open("/proc/net/route") as routes:
            gateway = next(
                socket.inet_ntoa(struct.pack("<L", int(fields[2], 16)))
                for fields in map(str.split, list(routes)[1:])
                if fields[1] == "00000000"
            )
        return subprocess.run(["ping", "-c1", "-W2", gateway], capture_output=True, timeout=5).returncode == 0
    except (OSError, StopIteration, ValueError, subprocess.SubprocessError):
        return False


def search(device_id):
    """{'ip', 'version'} from the plug's own broadcasts, or None."""
    try:
        found = tinytuya.find_device(device_id)
    except OSError:
        return None
    return found if found and found.get("ip") else None


def connect(device_id, ip, key, version):
    plug = tinytuya.Device(device_id, ip, key, version=float(version))
    plug.set_socketPersistent(True)
    plug.set_socketTimeout(3)
    plug.set_socketRetryLimit(1)
    return plug


class LocalPlug:
    def __init__(self, device_id, key, codes):
        self.device_id, self.key = device_id, key
        self.codes = codes            # {'22': 'cur_power', ...}
        self.plug = None
        self.ready = False            # True once it has answered: from then on, silence means no power
        self.refused = False          # on the network but won't talk to us, e.g. re-paired so the key changed
        self.values = {}
        self.silent_since = self.searched = None

    def _ask(self):
        """Read the plug. False if it doesn't answer."""
        if self.plug is None:
            return False
        try:
            reply = self.plug.status() or {}
            if not reply.get("dps"):
                self.plug.close()
                return False
            self.values.update(reply["dps"])  # a reply may hold only what changed
            # Ask it to measure again, ready for the next read.
            measured = [int(dp) for dp, code in self.codes.items() if code.startswith("cur_")]
            if measured:
                self.plug.updatedps(measured, nowait=True)
            return True
        except Exception:  # tinytuya can raise almost anything on a dropped connection
            self.plug.close()
            return False

    def _find(self, now):
        self.searched = now
        found = search(self.device_id)
        if not found:
            return False
        if self.plug is not None:
            self.plug.close()
        self.plug = connect(self.device_id, found["ip"], self.key, found["version"])
        return True

    def _online(self):
        self.ready, self.refused, self.silent_since, self.searched = True, False, None, None
        return {
            "online": True,
            "status": [{"code": self.codes[dp], "value": v} for dp, v in self.values.items() if dp in self.codes],
        }

    def read(self, now):
        """The plug's details in the same shape as Tuya's cloud gives them.

        None means "not sure yet". When offline, 'since' says when it went silent.
        """
        if self._ask():
            return self._online()
        self.silent_since = self.silent_since or now
        if self.ready and now - self.silent_since < OFFLINE_AFTER:
            return None
        if self.searched is None or now - self.searched >= SEARCH_EVERY:
            if self._find(now):  # it's broadcasting, so it has power
                if self._ask():
                    return self._online()
                self.ready, self.refused = False, True
        if not self.ready:
            return None
        if not router_reachable():
            raise NetworkDown("Can't reach the router")
        self.values = {}
        return {"online": False, "status": [], "since": self.silent_since}
