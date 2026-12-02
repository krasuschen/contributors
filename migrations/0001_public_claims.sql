CREATE TABLE public_claims (
  login TEXT PRIMARY KEY COLLATE NOCASE CHECK (
    length(login) BETWEEN 1 AND 39
    AND login NOT GLOB '*[^A-Za-z0-9-]*'
    AND login NOT LIKE '-%'
    AND login NOT LIKE '%-'
    AND instr(login, '--') = 0
  ),
  figure TEXT NOT NULL CHECK (json_valid(figure) AND json_type(figure) = 'object'),
  published_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
