CREATE TABLE original_practice_attempts (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_code TEXT NOT NULL,
  paper_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision >= 1),
  snapshot TEXT NOT NULL CHECK (json_valid(snapshot)),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, subject_code, paper_id)
) WITHOUT ROWID;
