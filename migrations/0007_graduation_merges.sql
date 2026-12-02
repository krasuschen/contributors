CREATE TABLE graduation_merge_history (
  repository TEXT NOT NULL,
  tag TEXT NOT NULL,
  revision TEXT,
  work TEXT,
  records TEXT NOT NULL DEFAULT '[]',
  owner TEXT,
  locked_until INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (repository, tag)
);
