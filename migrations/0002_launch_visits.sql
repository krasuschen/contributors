CREATE TABLE launch_visits (
  visit TEXT PRIMARY KEY,
  day TEXT NOT NULL DEFAULT CURRENT_DATE,
  source TEXT NOT NULL,
  campaign TEXT NOT NULL,
  language TEXT NOT NULL,
  progress INTEGER NOT NULL
) WITHOUT ROWID;

CREATE INDEX launch_visits_day ON launch_visits (day);
