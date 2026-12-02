-- Public snapshots are immutable by tag and SHA range. Only a complete manifest is published.
CREATE TABLE graduation_photo_assets (
  repository TEXT NOT NULL,
  path TEXT NOT NULL,
  body TEXT NOT NULL,
  generation INTEGER,
  PRIMARY KEY (repository, path)
);

-- A short lease serializes scheduled invocations; checkpoint and staged SHAs advance together.
CREATE TABLE graduation_photo_sync (
  repository TEXT PRIMARY KEY,
  owner TEXT,
  locked_until INTEGER NOT NULL CHECK (locked_until >= 0),
  checkpoint TEXT
);

CREATE TABLE graduation_photo_seen (
  repository TEXT NOT NULL,
  sha TEXT NOT NULL,
  PRIMARY KEY (repository, sha)
);
