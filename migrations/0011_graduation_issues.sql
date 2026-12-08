CREATE TABLE graduation_issue_pages (
  repository TEXT NOT NULL,
  tag TEXT NOT NULL,
  page INTEGER NOT NULL,
  revision TEXT NOT NULL,
  body TEXT,
  progress TEXT,
  fresh_until INTEGER NOT NULL DEFAULT 0,
  owner TEXT,
  locked_until INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (repository, tag, page)
);
