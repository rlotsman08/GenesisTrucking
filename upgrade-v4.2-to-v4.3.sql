-- Run in existing Neon database before deploying V4.3. No account data changes.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
SELECT length(crypt('genesis-migration-test',gen_salt('bf',12))) = 60 AS password_hash_ready;
