CREATE TABLE graduation_history_photos (
  repository TEXT NOT NULL,
  tag TEXT NOT NULL,
  result TEXT,
  checked_at INTEGER NOT NULL DEFAULT 0,
  progress TEXT,
  owner TEXT,
  locked_until INTEGER NOT NULL DEFAULT 0 CHECK (locked_until >= 0),
  PRIMARY KEY (repository, tag)
);

-- Only unfinished photos need a SHA set. The final tally is stored in the photo row.
CREATE TABLE graduation_history_seen (
  repository TEXT NOT NULL,
  tag TEXT NOT NULL,
  sha TEXT NOT NULL,
  PRIMARY KEY (repository, tag, sha)
);
