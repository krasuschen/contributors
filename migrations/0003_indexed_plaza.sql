CREATE TABLE plaza_roster (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  snapshot_at TEXT NOT NULL,
  contributors TEXT NOT NULL CHECK (json_valid(contributors) AND json_type(contributors) = 'array' AND json_array_length(contributors) BETWEEN 1 AND 126)
) STRICT;
