CREATE TABLE graduation_review_pages (
  repository TEXT NOT NULL,
  number INTEGER NOT NULL,
  page INTEGER NOT NULL,
  body TEXT,
  has_more INTEGER NOT NULL DEFAULT 0,
  missing INTEGER NOT NULL DEFAULT 0,
  fresh_until INTEGER NOT NULL DEFAULT 0,
  owner TEXT,
  locked_until INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (repository, number, page)
);
