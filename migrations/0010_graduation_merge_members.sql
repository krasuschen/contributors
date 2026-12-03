-- Index memberships only after all merge SHAs for a release revision are verified.
-- Number 0 marks a complete index, including releases without any pull requests.
CREATE TABLE graduation_merge_members (
  repository TEXT NOT NULL,
  tag TEXT NOT NULL,
  number INTEGER NOT NULL CHECK (number >= 0),
  revision TEXT NOT NULL,
  PRIMARY KEY (repository, tag, number),
  FOREIGN KEY (repository, tag) REFERENCES graduation_merge_history(repository, tag) ON DELETE CASCADE
) WITHOUT ROWID;

CREATE TRIGGER graduation_merge_members_insert
AFTER INSERT ON graduation_merge_history
WHEN NEW.revision IS NOT NULL AND NEW.work IS NULL
BEGIN
  INSERT INTO graduation_merge_members(repository, tag, number, revision)
    VALUES (NEW.repository, NEW.tag, 0, NEW.revision);
  INSERT OR IGNORE INTO graduation_merge_members(repository, tag, number, revision)
    SELECT NEW.repository, NEW.tag, record.value ->> '$.number', NEW.revision
      FROM json_each(NEW.records) AS record WHERE record.value ->> '$.number' > 0;
END;

CREATE TRIGGER graduation_merge_members_update
AFTER UPDATE OF revision, work, records ON graduation_merge_history
WHEN NEW.revision IS NOT NULL AND NEW.work IS NULL
  AND (OLD.revision IS NOT NEW.revision OR OLD.work IS NOT NULL OR OLD.records IS NOT NEW.records)
BEGIN
  DELETE FROM graduation_merge_members WHERE repository = NEW.repository AND tag = NEW.tag;
  INSERT INTO graduation_merge_members(repository, tag, number, revision)
    VALUES (NEW.repository, NEW.tag, 0, NEW.revision);
  INSERT OR IGNORE INTO graduation_merge_members(repository, tag, number, revision)
    SELECT NEW.repository, NEW.tag, record.value ->> '$.number', NEW.revision
      FROM json_each(NEW.records) AS record WHERE record.value ->> '$.number' > 0;
END;
