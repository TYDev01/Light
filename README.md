# Build your own power tracker

*(Everything you need to build your own tracker, compiled by Claude)*

An always-on tracker that watches your grid power (NEPA), logs every time it
comes on and goes off, and shows it all on a live dashboard — plus an iPhone
home-screen widget and a private, PIN-locked electricity-spend tracker.

This folder is everything you need to build your own. It pairs with the full
write-up here → **[read the Substack](https://open.substack.com/pub/davidodunlami/p/building-a-tracker-for-my-homes-electricity?r=pj1nt&utm_campaign=post&utm_medium=web&showWelcomeOnShare=true)**. The article
covers the *why* and the story; this README is the hands-on *how*.

> Prefer to skip the setup? There's a **"do it for me"** option at the bottom.

---

## What you're building

Four small pieces working together:

1. **A smart plug** on a grid-only socket — it's "online" when NEPA is on, "offline" when it's off.
2. **A worker script** (Python) that checks the plug every few seconds and logs each change to a Postgres database.
3. **A dashboard** (a Next.js app in TypeScript that reads the database) that draws the charts, hourly patterns, and spend view.
4. **An iPhone widget** that shows the current state at a glance.

```
 Smart plug ──> Wi-Fi (or Tuya Cloud) ──> Worker ──> Postgres <──> Dashboard ──> iPhone widget
```

For now everything runs on your own machine. Hosting isn't set up yet.

---



## What you need

- **A Tuya-compatible Wi-Fi smart plug** that reports online/offline status. These are widely
available from electronics shops and online marketplaces — any of the common Tuya / Smart Life
plugs work. (Pick one rated for the load on that socket.)
- **Python 3.10+**, **Node.js 22+** and **PostgreSQL** (any recent version).
- An **iPhone** with the free **Scriptable** app (optional — only for the widget).
- About **an hour**, and a little comfort with copy-paste setup.

---



## What's in this folder

```
public-nepa-tracker/
├── README.md                 ← you are here
├── .env.example              ← the settings the worker and dashboard need
├── requirements.txt
├── migrations/               ← the database tables, one file per change
├── Procfile                  ← how a host runs the worker
├── service/
│   └── install.sh            ← starts everything with the computer (Linux)
├── tracker/
│   ├── nepa_tracker.py       ← checks the plug and logs changes
│   ├── local_plug.py         ← reads the plug over Wi-Fi
│   ├── migrate.py            ← applies new migrations
│   ├── names.py              ← finds internet addresses when the router can't
│   ├── backup.py             ← saves a daily copy of the database
│   └── alerts.py             ← optional Telegram alerts
├── web/                      ← the dashboard + its API (Next.js, TypeScript)
│   ├── app/(dashboard)/      ← the overview, and one folder per other page
│   ├── app/api/              ← what the dashboard and widget read
│   ├── components/           ← layout/ (frame and live data), sections/ (what's on each page), ui/ (shared pieces)
│   └── lib/                  ← calculations, and config.ts to make it yours
└── widget/
    └── nepa-widget.js        ← the iPhone widget
```

---



## Step 1 — Wire up the plug

You want the plug to see **only grid power** — not your generator or inverter — so that
"plug online" genuinely means "NEPA is on."

1. Pick a socket that's fed **directly from the grid** and is *not* backed up by your gen/inverter changeover.
2. Plug the smart plug into that socket. (You can leave a light or charger plugged into it — it just needs power.)
3. Set the plug up in the **Smart Life** app and confirm it shows online when NEPA is on.

> ⚠️ **Mains electricity is dangerous.** If isolating a grid-only socket means touching your
> wiring or changeover setup, get a qualified electrician to do it. Don't improvise around a
> live board.

---



## Step 2 — Tuya Cloud (get your API keys)

1. Go to **[iot.tuya.com](https://iot.tuya.com)** and create a free account.
2. **Cloud → Development → Create Cloud Project.** Pick the data-center region closest to you
  (e.g. *Central Europe* → `openapi.tuyaeu.com`). Note the region — you'll need the matching endpoint.
3. In the project, open the **Devices** tab → **Link App Account** → scan the QR with your Smart Life
  app. Your plug now appears here.
4. From **Overview**, copy your **Access ID** and **Access Secret**.
5. From the **Devices** list, copy your plug's **Device ID**.

You now have: `TUYA_ACCESS_ID`, `TUYA_ACCESS_SECRET`, `TUYA_DEVICE_ID`, and your endpoint.

> Under **Service API**, make sure your project is subscribed to **IoT Core** (the free plan is fine).
> Keep this in mind — see [Keeping it alive](#keeping-it-alive).

---



## Step 3 — Database and settings

1. Create a database user and a database (it asks you to choose a password):
  ```bash
   sudo -u postgres createuser --pwprompt nepa
   sudo -u postgres createdb --owner nepa nepa
  ```
2. Copy the settings file and fill it in: your `DATABASE_URL`, the Tuya keys from Step 2, and a
  `SPEND_PIN` for the private spend section.
  ```bash
   cp .env.example .env
  ```
   If your Postgres isn't on port 5432, change the port in `DATABASE_URL` (`pg_lsclusters` shows it on
   Debian/Ubuntu).
3. Install the Python packages:
  ```bash
   python3 -m venv .venv
   .venv/bin/pip install -r requirements.txt
  ```

The worker creates the tables by itself when it starts. The power log lives in `power_events`, energy readings in `energy_readings` and top-ups in `purchases`. The API only returns top-ups to
someone who has the PIN.

---



## Step 4 — Run the worker

```bash
.venv/bin/python tracker/nepa_tracker.py
```

You should see `NEPA Tracker running...` and a state line every 60 seconds. It logs an on/off
event only when the power *changes*, so the log stays empty until the first change. It tracks only while
it's running.

**Speed.** If the worker is on the same Wi-Fi as the plug, it checks the plug directly every 5 seconds. A power
cut shows in about 30 seconds and the light coming back in about 10, plus the time the plug takes to rejoin
the Wi-Fi. Otherwise it asks Tuya's cloud every 2 minutes, because Tuya's free plan allows only about 26,000
calls a month.

**Gaps.** If the worker or your internet was off for a while, it reads Tuya's log when it's back and fills in
the changes it missed, with their real times. Tuya keeps about a week. A plug that lost Wi-Fi looks the same
as one that lost power, so either counts as "off".

**Energy use.** If your plug measures power (Tuya calls the reading `cur_power`), the worker also saves
the watts at every check and works out the kWh used by whatever is plugged into it. This covers that one
device, not the whole house. It's an estimate from one reading per check, so a short burst between
checks can be missed. The same
readings feed the voltage chart.

---



## Step 5 — Run the dashboard

In a second terminal:

```bash
cd web
npm install
npm run build
npm start
```

Open **http://localhost:3000**. It updates every 5 seconds. To change the name, location or
currency, edit `web/lib/config.ts`, then run `npm run build` and start it again.

Working on the dashboard itself? `npm run dev` gives a live preview on http://localhost:3001, and
`npm test` and `npm run typecheck` check it.

---



## Changing the database

Add a file to `migrations/` with the next number, such as `004_add_notes.sql`, and restart the worker. It runs
new files in order, once each, and records them in the `schema_migrations` table. If one fails, nothing from
that file is kept and the worker stops with the error in its log. Don't edit a file that has already run: add
a new one instead. To apply them without starting the worker: `.venv/bin/python tracker/migrate.py`.

## Keep it running (Linux)

```bash
service/install.sh
```

This runs the worker and dashboard in the background, restarts them if they crash, and starts them with
the computer. Stop any copies you started by hand first. If you run your own Postgres from a data folder,
pass that folder and it's started too: `service/install.sh /path/to/pgdata`.

- Logs: `journalctl --user -u nepa-tracker -f`
- After changing `.env` or the tracker: `systemctl --user restart nepa-tracker nepa-server`
- After changing the dashboard: `npm run build` in `web/`, then `systemctl --user restart nepa-server`
- After updating Node.js: run `service/install.sh` again, because it remembers where Node.js is
- Undo: `systemctl --user disable --now nepa-tracker nepa-server nepa-db nepa-backup.timer`

If the worker stops checking the plug, the dashboard says so at the top.

## Telegram alerts (optional)

Get a message when the light comes on or goes off, when the voltage
stays outside the normal range for a minute (and when it has been normal again for 5), and when the
worker has had errors for 10 minutes. You also hear when the plug's own switch is turned off or on (within
about 5 seconds when the worker is on the plug's Wi-Fi).

1. In Telegram, message **@BotFather**, send `/newbot`, and put the token it gives you in `.env` as
   `TELEGRAM_BOT_TOKEN`.
2. Send your new bot any message, then run `.venv/bin/python tracker/alerts.py`. It prints your
   `TELEGRAM_CHAT_ID` to add to `.env`.
3. Run it again to get a test message, then restart the worker.

If the internet is down, alerts wait and go out when it's back. "Light went off" only reaches you
straight away if your computer and router have backup power.

---



## Step 6 — The iPhone widget (optional)

1. Install **Scriptable** from the App Store.
2. New script → paste in `widget/nepa-widget.js` → set `DASHBOARD_URL` in its CONFIG. If the dashboard has a password, set `WIDGET_TOKEN` too.
  Your phone has to be able to reach that address. On your home Wi-Fi, set `HOST=0.0.0.0` in `.env` and use
  `http://YOUR-COMPUTER-IP:3000`; anyone on that network can then open the dashboard too.
3. Run once to test. Then long-press your home screen → add a **Scriptable** widget → **Edit Widget** → pick this script.
4. Tap the widget any time to jump to the full dashboard.

---



## Put it online with Railway (optional)

The worker must stay at home, because it reads the plug over your Wi-Fi. The dashboard and the database can
live on [Railway](https://railway.com), which charges for what you use after any free credit.

1. Create a project with a **Postgres** service and an empty service called **web**.
2. On **web**, set these variables:

   | Variable                                         | Value                                      |
   |--------------------------------------------------|--------------------------------------------|
   | `DATABASE_URL`                                   | `${{Postgres.DATABASE_URL}}`               |
   | `HOST`                                           | `0.0.0.0`                                  |
   | `DASHBOARD_PASSWORD`                             | a long password; you sign in with it       |
   | `SESSION_SECRET`                                 | a long random value (`openssl rand -hex 32`) |
   | `WIDGET_TOKEN`                                   | another random value, for the iPhone widget |
   | `SPEND_PIN`, `TARIFF`, `POLL_INTERVAL`, `VOLT_LOW`, `VOLT_HIGH` | the same as in your `.env`  |

   Without `DASHBOARD_PASSWORD` the online dashboard stays locked. Tuya and Telegram keys aren't needed there.
3. Upload it: `cd web`, `railway link`, then `railway up --service web`. Repeat `railway up` after each change.
   Give the service a public domain, and set its health check path to `/login`.
4. Add a TCP proxy for port 5432 to the Postgres service. In your home `.env`, set `DATABASE_URL` to that public
   address ending in `?sslmode=require`, then restart the worker. It creates the tables when it starts.

If your home internet drops, the worker can't save. When it returns, on/off changes are filled in from Tuya's log,
but energy and voltage readings from that time are lost.

## Make it yours

Everything you'd want to change lives in `.env` or a clearly-marked `CONFIG` block:


| Want to change…            | Where                                                            |
| -------------------------- | ---------------------------------------------------------------- |
| Name / location / currency | `web/lib/config.ts`, then rebuild                                |
| Normal voltage range       | `.env` → `VOLT_LOW`, `VOLT_HIGH`                                 |
| Price per unit (tariff)    | `.env` → `TARIFF` |
| The unlock PIN             | `.env` → `SPEND_PIN`                        |
| How often it checks        | `.env` → `POLL_INTERVAL`                                         |
| Timezone in worker logs    | `.env` → `TZ_OFFSET_HOURS`                                       |
| Your region                | `.env` → `TUYA_ENDPOINT`                                         |
| Widget look / link         | `widget/nepa-widget.js` → `CONFIG`                               |


Don't want the spend tracker at all? Ignore the spend section — the rest works fine. (`SPEND_PIN` still needs a value.)

---



## Keeping it alive

The honest part — this is a small always-on system, and always-on systems need a little care:

- **Tuya's IoT Core subscription renews periodically.** When it lapses, the API quietly stops
returning data and the worker logs errors *without* obviously breaking. **Set a calendar reminder
to renew it** before it expires — this is the single most common way these setups silently die.
- **If the plug loses power or Wi-Fi**, it reads as "offline" — which is exactly what you want during
an outage, but means the tracker depends on your router staying up on backup power.
- **Re-pairing the plug** keeps the same Device ID, so you usually don't need to touch the worker.
- **The database is backed up every day at 3am** once you've run `service/install.sh`, or at the next start if the
computer was off. The newest 30 copies stay in `~/.local/share/nepa-backups/daily`; change that with `BACKUP_DIR` and
`BACKUP_KEEP` in `.env`. If backups keep failing for an hour, you get a Telegram alert.
  - Back up now: `systemctl --user start nepa-backup`
  - Restore one (this replaces what's in the database, so stop the worker first):
    `pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" FILE`

None of this is hard. It's just real. Budget a few minutes a month.

---



## Troubleshooting

- **Worker logs** `KeyError: 'result'` → your Tuya IoT Core subscription has lapsed, or the endpoint
region is wrong. Renew the subscription / check `TUYA_ENDPOINT`.
- **`Missing required environment variable`** → fill that value in `.env`.
- **`relation "power_events"` or `"energy_readings" does not exist`** → start the worker once (Step 4): it creates the tables.
- **Dashboard says "Couldn't reach the data"** → the server can't reach Postgres. Check `DATABASE_URL` and
the server's output.
- **Spend view says "Could not reach the server"** → same check as above.

---



## Before you publish

If you're putting your own copy on GitHub: **never commit real keys.** This kit keeps every secret in
environment variables and `.env` (which is gitignored) for exactly that reason. Set your real values
there, not in the code.

---



## Don't want to set this up yourself?

Totally fair — it's a fair bit of wiring, accounts, and upkeep. If you'd rather just *have* it, I set
the whole thing up end-to-end: the plug, the provisioning, the dashboard, the widget — done for you.

**→ [Join the waitlist](https://forms.gle/nPy3pyBKeVFfgmvm9)** and I'll reach out.

---

*Built in Lagos out of pure frustration with the light. If you build your own, tag me — I'd love to see it.*# Light
