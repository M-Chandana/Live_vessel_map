-- One row for each file that was loaded.
CREATE TABLE imports (
  id              integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  file_name       text NOT NULL,
  file_hash       bytea NOT NULL UNIQUE,
  received_at     timestamptz NOT NULL DEFAULT now(),
  rows_read       integer NOT NULL,
  clean           integer NOT NULL,
  repeated_in_file integer NOT NULL,
  wrong_time_zone integer NOT NULL,
  already_loaded  integer NOT NULL,
  unreadable      integer NOT NULL,
  -- Every row read is counted exactly once.
  CHECK (rows_read = clean + repeated_in_file + wrong_time_zone + already_loaded + unreadable)
);

CREATE TABLE vessels (
  mmsi         text PRIMARY KEY, -- Text keeps leading zeros.
  name         text,
  call_sign    text,
  vessel_type  integer
);

CREATE TABLE positions (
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
  -- Why the row is not used. NULL means it is usable. Marked rows are kept but never shown on the map.
  mark         text CHECK (mark IN ('repeated', 'wrongTimeZone')),
  UNIQUE (row_hash, copy_number)
);

-- "Where was each vessel at time T?"
CREATE INDEX positions_vessel_time ON positions (mmsi, reported_at DESC, id DESC) WHERE mark IS NULL;
-- "Which reports came after time T?"
CREATE INDEX positions_time ON positions (reported_at, id) WHERE mark IS NULL;

-- Rows that could not be read. Kept so that nothing disappears silently.
CREATE TABLE rejected_rows (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  import_id    integer NOT NULL REFERENCES imports,
  line         integer NOT NULL,
  reason       text NOT NULL,
  original     text NOT NULL,
  row_hash     bytea NOT NULL,
  copy_number  integer NOT NULL CHECK (copy_number >= 1),
  UNIQUE (row_hash, copy_number)
);
