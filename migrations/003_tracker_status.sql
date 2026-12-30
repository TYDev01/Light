-- A single row: when the worker last managed to check the plug.
CREATE TABLE IF NOT EXISTS tracker_status (
  id      boolean PRIMARY KEY DEFAULT true CHECK (id),
  last_ok timestamptz NOT NULL
);
-- What the plug measured at that check.
ALTER TABLE tracker_status ADD COLUMN IF NOT EXISTS watts numeric(8, 1);
ALTER TABLE tracker_status ADD COLUMN IF NOT EXISTS volts numeric(6, 1);
ALTER TABLE tracker_status ADD COLUMN IF NOT EXISTS amps  numeric(8, 3);
