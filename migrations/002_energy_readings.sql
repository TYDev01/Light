-- One row per poll while the plug is online, if the plug measures power.
CREATE TABLE IF NOT EXISTS energy_readings (
  read_at timestamptz PRIMARY KEY,
  watts   numeric(8, 1) NOT NULL CHECK (watts >= 0),
  volts   numeric(6, 1),
  amps    numeric(8, 3),
  wh      numeric(12, 4) NOT NULL CHECK (wh >= 0)  -- energy used since the previous reading
);
