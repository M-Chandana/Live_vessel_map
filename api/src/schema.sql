-- Runs every time the API starts, so every statement must be safe to repeat.

-- One row for each file that was loaded.
CREATE TABLE IF NOT EXISTS imports (
  id              integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  file_name       text NOT NULL,
  file_hash       bytea NOT NULL UNIQUE,
  received_at     timestamptz NOT NULL DEFAULT now(),
  rows_read       integer NOT NULL,
  clean           integer NOT NULL,
  repeated_in_file integer NOT NULL,
  already_loaded  integer NOT NULL,
  unreadable      integer NOT NULL,
  -- Every row read is counted exactly once.
  CHECK (rows_read = clean + repeated_in_file + already_loaded + unreadable)
);

CREATE TABLE IF NOT EXISTS vessels (
  mmsi         text PRIMARY KEY, -- Text keeps leading zeros.
  name         text,
  call_sign    text,
  vessel_type  integer
);

CREATE TABLE IF NOT EXISTS positions (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  import_id    integer NOT NULL REFERENCES imports,
  line         integer NOT NULL,
  mmsi         text NOT NULL REFERENCES vessels,
  reported_at  timestamptz NOT NULL,
  latitude     double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude    double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  speed        double precision, -- Knots. NULL means the ship did not say.
  course       double precision, -- Degrees.
  heading      double precision, -- Degrees.
  original     text NOT NULL,    -- The row exactly as it was received.
  -- Together these identify a row. The second copy of a row in one file has copy_number 2,
  -- so it is kept, while loading the same file again finds both and adds nothing.
  row_hash     bytea NOT NULL,
  copy_number  integer NOT NULL CHECK (copy_number >= 1),
  -- False for marked rows. The map uses only usable rows.
  usable       boolean NOT NULL,
  UNIQUE (row_hash, copy_number)
);

-- "Where was each vessel at time T?"
CREATE INDEX IF NOT EXISTS positions_vessel_time ON positions (mmsi, reported_at DESC, id DESC) WHERE usable;
-- "Which reports came after time T?"
CREATE INDEX IF NOT EXISTS positions_time ON positions (reported_at, id) WHERE usable;

-- Rows that could not be read. Kept so that nothing disappears silently.
CREATE TABLE IF NOT EXISTS rejected_rows (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  import_id    integer NOT NULL REFERENCES imports,
  line         integer NOT NULL,
  reason       text NOT NULL,
  original     text NOT NULL,
  row_hash     bytea NOT NULL,
  copy_number  integer NOT NULL CHECK (copy_number >= 1),
  UNIQUE (row_hash, copy_number)
);
