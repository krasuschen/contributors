CREATE TABLE graduation_github_cooldown (
  repository TEXT PRIMARY KEY,
  retry_until INTEGER NOT NULL
);
