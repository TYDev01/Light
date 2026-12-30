-- Up NEPA? database. Safe to run more than once:
--   psql "$DATABASE_URL" -f schema.sql

-- One row per ON/OFF change, written by tracker/nepa_tracker.py.
CREATE TABLE IF NOT EXISTS power_events (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  occurred_at   timestamptz NOT NULL,
  event         text NOT NULL CHECK (event IN ('ON', 'OFF')),
  duration_mins numeric(12, 1) NOT NULL CHECK (duration_mins >= 0)  -- length of the phase that just ended
);
CREATE INDEX IF NOT EXISTS power_events_occurred_at_idx ON power_events (occurred_at);

-- Electricity top-ups, only served by the API behind the PIN.
CREATE TABLE IF NOT EXISTS purchases (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  purchased_on date NOT NULL,
  amount       numeric(12, 2) NOT NULL CHECK (amount > 0),
  units        numeric(12, 2) NOT NULL CHECK (units >= 0)  -- at the tariff when it was logged
);

-- One row per poll while the plug is online, if the plug measures power.
CREATE TABLE IF NOT EXISTS energy_readings (
  read_at timestamptz PRIMARY KEY,
  watts   numeric(8, 1) NOT NULL CHECK (watts >= 0),
  volts   numeric(6, 1),
  amps    numeric(8, 3),
  wh      numeric(12, 4) NOT NULL CHECK (wh >= 0)  -- energy used since the previous reading
);

-- A single row: when the worker last managed to check the plug.
CREATE TABLE IF NOT EXISTS tracker_status (
  id      boolean PRIMARY KEY DEFAULT true CHECK (id),
  last_ok timestamptz NOT NULL
);
-- What the plug measured at that check.
ALTER TABLE tracker_status ADD COLUMN IF NOT EXISTS watts numeric(8, 1);
ALTER TABLE tracker_status ADD COLUMN IF NOT EXISTS volts numeric(6, 1);
ALTER TABLE tracker_status ADD COLUMN IF NOT EXISTS amps  numeric(8, 3);
