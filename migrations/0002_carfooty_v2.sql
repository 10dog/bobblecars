-- Car Footy v2 schema: adds career/season/cosmetics on accounts, plus matches and match_players tables.
ALTER TABLE accounts ADD COLUMN career TEXT NOT NULL DEFAULT '{}';
ALTER TABLE accounts ADD COLUMN season TEXT;
ALTER TABLE accounts ADD COLUMN cosmetics TEXT NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS matches (
  id         TEXT PRIMARY KEY,
  at         INTEGER NOT NULL,
  version    TEXT NOT NULL DEFAULT '1',
  kind       TEXT NOT NULL,
  mode       TEXT NOT NULL,
  venue      TEXT NOT NULL DEFAULT 'stadium',
  home_club  TEXT NOT NULL,
  away_club  TEXT NOT NULL,
  home_goals INTEGER NOT NULL,
  away_goals INTEGER NOT NULL,
  turns      INTEGER NOT NULL,
  winner     INTEGER,
  forfeit    INTEGER NOT NULL DEFAULT 0,
  players    TEXT NOT NULL,
  stats      TEXT NOT NULL,
  log        TEXT
);

CREATE TABLE IF NOT EXISTS match_players (
  match_id   TEXT NOT NULL,
  account_id TEXT NOT NULL,
  side       INTEGER NOT NULL,
  PRIMARY KEY (match_id, account_id)
) WITHOUT ROWID;

CREATE INDEX IF NOT EXISTS match_players_account ON match_players (account_id);
