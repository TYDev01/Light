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
