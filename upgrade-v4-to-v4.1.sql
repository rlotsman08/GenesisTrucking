-- Run only on an existing V4 Neon database. For a fresh database use schema.sql.
-- Non-destructive: preserve accounts, quotes, deliveries, roles and blog posts.
BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS one_developer ON accounts(role) WHERE role='developer';
COMMIT;
