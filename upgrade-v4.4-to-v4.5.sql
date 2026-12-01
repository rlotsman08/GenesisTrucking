BEGIN;
CREATE TABLE IF NOT EXISTS community_posts(id uuid PRIMARY KEY, author uuid NOT NULL REFERENCES accounts(id), author_role text NOT NULL CHECK(author_role IN ('customer','delivery','admin','developer')), body text NOT NULL CHECK(length(body) BETWEEN 1 AND 3000), created timestamptz NOT NULL DEFAULT now(), hidden boolean NOT NULL DEFAULT false);
CREATE INDEX IF NOT EXISTS community_recent ON community_posts(created DESC) WHERE NOT hidden;
CREATE TABLE IF NOT EXISTS delivery_feedback(qid text PRIMARY KEY REFERENCES quotes(id), customer uuid NOT NULL REFERENCES accounts(id), driver uuid NOT NULL REFERENCES accounts(id), rating integer NOT NULL CHECK(rating BETWEEN 1 AND 5), body text NOT NULL DEFAULT '' CHECK(length(body)<=1000), created timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS feedback_driver ON delivery_feedback(driver);
COMMIT;
