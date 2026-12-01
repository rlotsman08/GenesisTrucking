CREATE EXTENSION IF NOT EXISTS pgcrypto;
BEGIN;
CREATE TABLE IF NOT EXISTS accounts(id uuid PRIMARY KEY, email text UNIQUE NOT NULL CHECK(email=lower(email)), name text NOT NULL, phone text NOT NULL, kind text NOT NULL CHECK(kind IN ('personal','business')), company text NOT NULL DEFAULT '', password text NOT NULL, role text NOT NULL DEFAULT 'customer' CHECK(role IN ('customer','delivery','admin','developer')), verified boolean NOT NULL DEFAULT false, enabled boolean NOT NULL DEFAULT true, created timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS one_developer ON accounts(role) WHERE role='developer';
CREATE TABLE IF NOT EXISTS sessions(token text PRIMARY KEY, uid uuid NOT NULL REFERENCES accounts(id), expires timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS codes(uid uuid NOT NULL REFERENCES accounts(id), purpose text NOT NULL, digest text NOT NULL, expires timestamptz NOT NULL, sent timestamptz NOT NULL DEFAULT now(), attempts integer NOT NULL DEFAULT 0, PRIMARY KEY(uid,purpose));
CREATE TABLE IF NOT EXISTS limits(key text PRIMARY KEY, count integer NOT NULL, expires timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS role_requests(id uuid PRIMARY KEY, uid uuid NOT NULL REFERENCES accounts(id), requested text NOT NULL CHECK(requested IN ('delivery','admin')), reason text NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','declined','cancelled')), reviewer uuid REFERENCES accounts(id), decision text, reviewed timestamptz, created timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS one_pending_role ON role_requests(uid) WHERE status='pending';
CREATE TABLE IF NOT EXISTS quotes(id text PRIMARY KEY, uid uuid NOT NULL REFERENCES accounts(id), data jsonb NOT NULL, status text NOT NULL DEFAULT 'Quote requested', price_cents integer CHECK(price_cents>0), driver uuid REFERENCES accounts(id), notes text NOT NULL DEFAULT '', created timestamptz NOT NULL DEFAULT now(), updated timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS quote_history(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, qid text NOT NULL REFERENCES quotes(id), status text NOT NULL, actor uuid NOT NULL REFERENCES accounts(id), reason text NOT NULL DEFAULT '', created timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS blogs(id uuid PRIMARY KEY, title text NOT NULL, body text NOT NULL, published boolean NOT NULL DEFAULT false, author uuid REFERENCES accounts(id), updated timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS audit(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor uuid REFERENCES accounts(id), action text NOT NULL, target text NOT NULL, detail jsonb NOT NULL DEFAULT '{}', created timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS quotes_owner ON quotes(uid); CREATE INDEX IF NOT EXISTS quotes_driver ON quotes(driver); CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
INSERT INTO blogs(id,title,body,published) VALUES ('00000000-0000-4000-8000-000000000001','Preparing your freight for pickup','Confirm cargo dimensions, weight, packaging and loading access before requesting a quote.',true),('00000000-0000-4000-8000-000000000002','What to include in a freight inquiry','Provide accurate pickup and delivery addresses, cargo details, timing and site instructions.',true),('00000000-0000-4000-8000-000000000003','Planning a warehouse delivery','Confirm appointment requirements, receiving hours and loading dock instructions with the destination.',true) ON CONFLICT DO NOTHING;
COMMIT;
BEGIN;
CREATE TABLE IF NOT EXISTS mail_outbox(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, recipient text NOT NULL, subject text NOT NULL, body text NOT NULL, created timestamptz NOT NULL DEFAULT now(), next_try timestamptz NOT NULL DEFAULT now(), attempts int NOT NULL DEFAULT 0, sent timestamptz);
CREATE OR REPLACE FUNCTION notify_review(target_role text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN
INSERT INTO mail_outbox(recipient,subject,body) SELECT email,'Genesis Transport: role request','A verified account has requested a staff role. Sign in to review it.' FROM accounts WHERE enabled AND verified AND (role='developer' OR (role='admin' AND target_role='delivery')); END $$;
CREATE OR REPLACE FUNCTION account_notice() RETURNS trigger LANGUAGE plpgsql AS $$ DECLARE r record; BEGIN
IF NEW.verified AND NOT OLD.verified THEN FOR r IN SELECT requested FROM role_requests WHERE uid=NEW.id AND status='pending' LOOP PERFORM notify_review(r.requested); END LOOP; END IF;
IF NEW.enabled IS DISTINCT FROM OLD.enabled OR NEW.role IS DISTINCT FROM OLD.role THEN INSERT INTO mail_outbox(recipient,subject,body) VALUES(NEW.email,'Genesis Transport: account updated','Your account permissions or access status has changed. Contact support if unexpected.'); END IF; RETURN NEW; END $$;
DROP TRIGGER IF EXISTS account_notice_trigger ON accounts; CREATE TRIGGER account_notice_trigger AFTER UPDATE ON accounts FOR EACH ROW EXECUTE FUNCTION account_notice();
CREATE OR REPLACE FUNCTION role_notice() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
IF TG_OP='INSERT' THEN IF EXISTS(SELECT 1 FROM accounts WHERE id=NEW.uid AND verified AND enabled) THEN PERFORM notify_review(NEW.requested); END IF;
ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('approved','declined') THEN INSERT INTO mail_outbox(recipient,subject,body) SELECT email,'Genesis Transport: role decision','Your requested staff role has been '||NEW.status||'. Sign in to see the decision.' FROM accounts WHERE id=NEW.uid; END IF; RETURN NEW; END $$;
DROP TRIGGER IF EXISTS role_notice_trigger ON role_requests; CREATE TRIGGER role_notice_trigger AFTER INSERT OR UPDATE ON role_requests FOR EACH ROW EXECUTE FUNCTION role_notice();
CREATE OR REPLACE FUNCTION quote_notice() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
IF TG_OP='INSERT' THEN INSERT INTO mail_outbox(recipient,subject,body) SELECT email,'Genesis Transport: new quote','A new quote request '||NEW.id||' is ready for review.' FROM accounts WHERE enabled AND verified AND role IN ('admin','developer');
ELSIF NEW.status IS DISTINCT FROM OLD.status THEN INSERT INTO mail_outbox(recipient,subject,body) SELECT email,'Genesis Transport: shipment update','Request '||NEW.id||' status: '||NEW.status||'. Sign in for details.' FROM accounts WHERE id=NEW.uid AND enabled;
IF NEW.status='Quote accepted' THEN INSERT INTO mail_outbox(recipient,subject,body) SELECT email,'Genesis Transport: quote accepted','Quote '||NEW.id||' was accepted.' FROM accounts WHERE enabled AND verified AND role IN ('admin','developer'); END IF;
IF NEW.status='Delivery assigned' THEN INSERT INTO mail_outbox(recipient,subject,body) SELECT email,'Genesis Transport: delivery assignment','Delivery '||NEW.id||' has been assigned to you. Sign in for details.' FROM accounts WHERE id=NEW.driver AND enabled; END IF;
END IF; RETURN NEW; END $$;
DROP TRIGGER IF EXISTS quote_notice_trigger ON quotes; CREATE TRIGGER quote_notice_trigger AFTER INSERT OR UPDATE ON quotes FOR EACH ROW EXECUTE FUNCTION quote_notice();
COMMIT;
BEGIN;
CREATE TABLE IF NOT EXISTS community_posts(id uuid PRIMARY KEY, author uuid NOT NULL REFERENCES accounts(id), author_role text NOT NULL CHECK(author_role IN ('customer','delivery','admin','developer')), body text NOT NULL CHECK(length(body) BETWEEN 1 AND 3000), created timestamptz NOT NULL DEFAULT now(), hidden boolean NOT NULL DEFAULT false);
CREATE INDEX IF NOT EXISTS community_recent ON community_posts(created DESC) WHERE NOT hidden;
CREATE TABLE IF NOT EXISTS delivery_feedback(qid text PRIMARY KEY REFERENCES quotes(id), customer uuid NOT NULL REFERENCES accounts(id), driver uuid NOT NULL REFERENCES accounts(id), rating integer NOT NULL CHECK(rating BETWEEN 1 AND 5), body text NOT NULL DEFAULT '' CHECK(length(body)<=1000), created timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS feedback_driver ON delivery_feedback(driver);
COMMIT;
