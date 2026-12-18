CREATE TABLE IF NOT EXISTS participants (
  email TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  token_hash TEXT UNIQUE,
  requested_at INTEGER NOT NULL,
  verified_at INTEGER
);

CREATE TABLE IF NOT EXISTS assignments (
  giver TEXT PRIMARY KEY REFERENCES participants(email),
  recipient TEXT UNIQUE NOT NULL REFERENCES participants(email),
  next_attempt INTEGER NOT NULL DEFAULT 0,
  sent_at INTEGER,
  CHECK (giver <> recipient)
);


