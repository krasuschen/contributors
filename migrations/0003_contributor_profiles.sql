CREATE TABLE contributor_profiles (
  github_id TEXT PRIMARY KEY CHECK (length(github_id) BETWEEN 1 AND 20 AND github_id NOT GLOB '*[^0-9]*'),
  slug TEXT NOT NULL UNIQUE COLLATE NOCASE,
  login TEXT NOT NULL UNIQUE COLLATE NOCASE,
  figure TEXT NOT NULL CHECK (json_valid(figure) AND json_type(figure) = 'object'),
  contribution TEXT NOT NULL CHECK (json_valid(contribution) AND json_type(contribution) = 'object'),
  image BLOB NOT NULL CHECK (length(image) BETWEEN 128 AND 716800),
  revision TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
