-- One row per player. Everything they have done lives in the stats JSON, so saving a match is one row write.
-- WITHOUT ROWID and the partial index mean a guest's row touches no second index, even the first time.
CREATE TABLE IF NOT EXISTS accounts (
  id         TEXT PRIMARY KEY,
  google_sub TEXT,
  name       TEXT,
  stats      TEXT NOT NULL,
  rev        INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) WITHOUT ROWID;

CREATE UNIQUE INDEX IF NOT EXISTS accounts_google ON accounts (google_sub) WHERE google_sub IS NOT NULL;
