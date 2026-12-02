CREATE TABLE graduation_release_catalog (
  repository TEXT PRIMARY KEY,
  body TEXT,
  checked_at INTEGER NOT NULL DEFAULT 0,
  refresh_after INTEGER NOT NULL DEFAULT 0,
  owner TEXT,
  locked_until INTEGER NOT NULL DEFAULT 0
);
