#!/usr/bin/env bash
# Runs the tracker and dashboard in the background, starts them with the computer, and
# backs up the database every day.
# Linux with systemd. Safe to run more than once.
#
#   service/install.sh                    Postgres already starts by itself
#   service/install.sh /path/to/pgdata    also start your own Postgres from that data folder
#
# Undo: systemctl --user disable --now nepa-tracker nepa-server nepa-db nepa-backup.timer
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
units="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
pgdata="${1:-}"
services=(nepa-server nepa-tracker)
after=""

[ -x "$root/.venv/bin/python" ] || { echo "No .venv found: do Step 3 of the README first." >&2; exit 1; }
[ -f "$root/.env" ] || { echo "No .env found: do Step 3 of the README first." >&2; exit 1; }
node="$(command -v node)" || { echo "Node.js not found: see the README." >&2; exit 1; }
[ -f "$root/web/.next/BUILD_ID" ] || { echo "The dashboard isn't built: do Step 5 of the README first." >&2; exit 1; }
mkdir -p "$units"

if [ -n "$pgdata" ]; then
  pgdata="$(cd "$pgdata" && pwd)"
  postgres="/usr/lib/postgresql/$(cat "$pgdata/PG_VERSION")/bin/postgres"
  [ -x "$postgres" ] || postgres="$(command -v postgres)"
  cat > "$units/nepa-db.service" <<UNIT
[Unit]
Description=Up NEPA? database
StartLimitIntervalSec=0

[Service]
Type=notify
ExecStart="$postgres" -D "$pgdata"
ExecReload=/bin/kill -HUP \$MAINPID
KillMode=mixed
KillSignal=SIGINT
TimeoutStopSec=60
Restart=on-failure
RestartSec=10

[Install]
WantedBy=default.target
UNIT
  services=(nepa-db "${services[@]}")
fi
[ -f "$units/nepa-db.service" ] && after=$'After=nepa-db.service\nWants=nepa-db.service'

unit() {  # name, description, program, script
  cat > "$units/$1.service" <<UNIT
[Unit]
Description=$2
$after
StartLimitIntervalSec=0

[Service]
WorkingDirectory=$root
Environment=PYTHONUNBUFFERED=1
ExecStart="$3" "$root/$4"
Restart=always
RestartSec=15
TimeoutStopSec=10

[Install]
WantedBy=default.target
UNIT
}
unit nepa-server  "Up NEPA? dashboard" "$node" web/start.mjs
unit nepa-tracker "Up NEPA? tracker"   "$root/.venv/bin/python" tracker/nepa_tracker.py

# Persistent: if the computer was off at that time, it runs at the next start.
cat > "$units/nepa-backup.service" <<UNIT
[Unit]
Description=Up NEPA? database backup
$after

[Service]
Type=oneshot
TimeoutStartSec=infinity
WorkingDirectory=$root
Environment=PYTHONUNBUFFERED=1
ExecStart="$root/.venv/bin/python" "$root/tracker/backup.py"
UNIT
cat > "$units/nepa-backup.timer" <<UNIT
[Unit]
Description=Up NEPA? daily database backup

[Timer]
OnCalendar=*-*-* 03:00
Persistent=true

[Install]
WantedBy=timers.target
UNIT

systemctl --user daemon-reload
systemctl --user enable --now nepa-backup.timer
systemctl --user enable "${services[@]}"
systemctl --user restart "${services[@]}"

# Without this, they only start once you log in.
if ! loginctl enable-linger "$USER"; then
  echo "To start before you log in, run: sudo loginctl enable-linger $USER"
fi
echo "Running. Logs: journalctl --user -u nepa-tracker -f"
