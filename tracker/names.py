"""
Up NEPA? — finding internet addresses when the router can't
-----------------------------------------------------------
Some routers fail to look up certain names, such as api.telegram.org, while the
internet itself works. After install(), a failed lookup is asked again from
Cloudflare, then Google.
"""

import ipaddress
import socket
import time

import requests

SERVERS = ("https://1.1.1.1/dns-query", "https://8.8.8.8/resolve")
KEEP_SECS = 600  # use the answer this long before trying the router again

_system_lookup = socket.getaddrinfo
_answers = {}  # name: (addresses, good until)


def _ask(name):
    for server in SERVERS:
        try:
            reply = requests.get(server, params={"name": name, "type": "A"},
                                 headers={"Accept": "application/dns-json"}, timeout=5).json()
            found = [answer["data"] for answer in reply.get("Answer", []) if answer["type"] == 1]
            if found:
                return [str(ipaddress.IPv4Address(address)) for address in found]
        except (requests.RequestException, ValueError, KeyError, TypeError, AttributeError):
            continue
    return []


def _lookup(host, port, family=0, type=0, proto=0, flags=0):
    addresses, until = _answers.get(host, ([], 0))
    if time.monotonic() >= until:
        try:
            return _system_lookup(host, port, family, type, proto, flags)
        except socket.gaierror:
            # Only names on the internet, and only IPv4 answers.
            if not isinstance(host, str) or "." not in host or host.endswith(".local") or family == socket.AF_INET6:
                raise
            addresses = _ask(host)
            if not addresses:
                raise
            print(f"[DNS] The router couldn't find {host}, so another server was asked")
            _answers[host] = addresses, time.monotonic() + KEEP_SECS
    return [found for address in addresses
            for found in _system_lookup(address, port, socket.AF_INET, type, proto, 0)]


def install():
    socket.getaddrinfo = _lookup


def fallback_address(host):
    """The address to use for `host` when the router can't find it, otherwise None.

    For Postgres, which does its own lookups and so doesn't go through install().
    """
    try:
        _lookup(host, None, type=socket.SOCK_STREAM)
    except OSError:
        return None
    addresses, until = _answers.get(host, ([], 0))
    return addresses[0] if time.monotonic() < until else None
