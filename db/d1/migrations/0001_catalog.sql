-- Catalog schema for Cloudflare D1 (SQLite). See ADR "Catalog Editing and
-- Search" (docs.source.coop#51). D1 enforces foreign keys by default; the
-- tests turn them on explicitly because plain SQLite does not.
--
-- Not here yet, because the ADR leaves them open: product_mirrors,
-- product_providers, and the FTS5/R*Tree search indexes.

CREATE TABLE products (
  id          TEXT PRIMARY KEY,           -- 'account_id/product_id'
  account_id  TEXT NOT NULL,
  product_id  TEXT NOT NULL,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  license     TEXT,                       -- SPDX id
  doi         TEXT CHECK (doi IS NULL OR doi GLOB '10.*/*'),
  visibility  TEXT NOT NULL CHECK (visibility IN ('public', 'unlisted', 'restricted')),
  disabled    INTEGER NOT NULL DEFAULT 0 CHECK (disabled IN (0, 1)),
  featured    INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0, 1)),
  version     INTEGER NOT NULL DEFAULT 1, -- optimistic concurrency
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  CHECK (id = account_id || '/' || product_id),
  UNIQUE (account_id, product_id)
);

-- The controlled vocabulary ("tags" in the app, "keywords" in STAC).
CREATE TABLE keywords (
  term         TEXT PRIMARY KEY,
  description  TEXT,
  status       TEXT NOT NULL CHECK (status IN ('permitted', 'suggested')),
  suggested_by TEXT,
  promoted_by  TEXT,
  promoted_at  TEXT
);

CREATE TABLE product_keywords (
  product_id TEXT NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  term       TEXT NOT NULL REFERENCES keywords (term),
  PRIMARY KEY (product_id, term)
);

-- The foreign key blocks unknown terms; this blocks terms nobody has
-- promoted yet.
CREATE TRIGGER product_keywords_permitted
BEFORE INSERT ON product_keywords
WHEN (SELECT status FROM keywords WHERE term = NEW.term) <> 'permitted'
BEGIN
  SELECT RAISE(ABORT, 'keyword is not permitted');
END;

-- Demoting or renaming a term must not strand products that already use it.
CREATE TRIGGER keywords_stay_permitted
BEFORE UPDATE OF status, term ON keywords
WHEN EXISTS (SELECT 1 FROM product_keywords WHERE term = OLD.term)
 AND (NEW.status <> 'permitted' OR NEW.term <> OLD.term)
BEGIN
  SELECT RAISE(ABORT, 'keyword is in use');
END;

CREATE TABLE suggestions (
  id           TEXT PRIMARY KEY,
  product_id   TEXT NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  account_id   TEXT NOT NULL,             -- copied from the product; eases a later split
  attribute    TEXT NOT NULL,             -- 'description', 'keywords', 'license', ...
  op           TEXT NOT NULL CHECK (op IN ('replace', 'append', 'remove')),
  value        TEXT NOT NULL CHECK (json_valid(value)),
  reasoning    TEXT,
  created_by   TEXT NOT NULL,             -- user id, or 'pipeline:<name>'
  created_at   TEXT NOT NULL,
  base_version INTEGER NOT NULL,          -- products.version when proposed
  input_hash   TEXT,                      -- what the pipeline read to propose it
  status       TEXT NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending', 'accepted', 'rejected', 'stale')),
  decided_by   TEXT,
  decided_at   TEXT,
  -- A decision names who made it and when; a pending suggestion has neither.
  CHECK ((status IN ('accepted', 'rejected')) = (decided_by IS NOT NULL AND decided_at IS NOT NULL))
);
CREATE INDEX suggestions_product_status ON suggestions (product_id, status);

-- A rejected suggestion with the same input is not proposed twice.
CREATE UNIQUE INDEX suggestions_no_repeat_rejected
  ON suggestions (product_id, attribute, op, input_hash)
  WHERE status = 'rejected' AND input_hash IS NOT NULL;

CREATE TABLE observations (
  id          INTEGER PRIMARY KEY,
  product_id  TEXT NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  account_id  TEXT NOT NULL,
  key         TEXT NOT NULL,              -- 'object_count', 'bbox', 'ext_histogram', ...
  value       TEXT NOT NULL CHECK (json_valid(value)),
  source      TEXT NOT NULL,              -- 's3-inventory', 'probe', 'maintainer', ...
  scope       TEXT NOT NULL DEFAULT '',   -- prefix the value covers; '' is the whole product
  coverage    TEXT NOT NULL CHECK (coverage IN ('complete', 'sampled', 'estimate')),
  evidence    TEXT,                       -- snapshot id, sample size, query
  observed_at TEXT NOT NULL
);
CREATE INDEX observations_latest ON observations (product_id, key, observed_at);

-- Latest observation per (product, key): greatest observed_at, id breaks ties.
CREATE VIEW latest_observations AS
SELECT o.*
FROM observations o
WHERE o.id = (
  SELECT o2.id FROM observations o2
  WHERE o2.product_id = o.product_id AND o2.key = o.key
  ORDER BY o2.observed_at DESC, o2.id DESC
  LIMIT 1
);

-- Append-only audit log. The ADR leaves open whether triggers or the write
-- path fill it, so this only fixes the shape and forbids rewriting history.
CREATE TABLE product_events (
  id         INTEGER PRIMARY KEY,
  product_id TEXT NOT NULL,               -- no FK: the log outlives the product
  actor      TEXT NOT NULL,
  attribute  TEXT NOT NULL,
  old_value  TEXT,
  new_value  TEXT,
  source     TEXT NOT NULL CHECK (source IN ('user', 'accepted-suggestion', 'migration')),
  at         TEXT NOT NULL
);
CREATE INDEX product_events_product ON product_events (product_id, at);

CREATE TRIGGER product_events_no_update BEFORE UPDATE ON product_events
BEGIN SELECT RAISE(ABORT, 'product_events is append-only'); END;
CREATE TRIGGER product_events_no_delete BEFORE DELETE ON product_events
BEGIN SELECT RAISE(ABORT, 'product_events is append-only'); END;
