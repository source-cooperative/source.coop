-- Catalog schema for Cloudflare D1 (SQLite). See ADR "Catalog Editing and
-- Search" (docs.source.coop#51). D1 enforces foreign keys by default; the
-- tests turn them on explicitly because plain SQLite does not.
--
-- Not here yet, because the ADR leaves them open: product_providers and the
-- FTS5/R*Tree search indexes.

CREATE TABLE products (
  id             TEXT PRIMARY KEY,           -- 'account_id/product_id'
  account_id     TEXT NOT NULL,
  product_id     TEXT NOT NULL,
  title          TEXT NOT NULL,
  description    TEXT NOT NULL DEFAULT '',
  license        TEXT,                       -- SPDX id
  doi            TEXT CHECK (doi IS NULL OR doi GLOB '10.*/*'),
  visibility     TEXT NOT NULL CHECK (visibility IN ('public', 'unlisted', 'restricted')),
  disabled       INTEGER NOT NULL DEFAULT 0 CHECK (disabled IN (0, 1)),
  featured       INTEGER NOT NULL DEFAULT 0, -- sort weight; 0 is not featured
  primary_mirror TEXT,                       -- product_mirrors.mirror_key
  version        INTEGER NOT NULL DEFAULT 1, -- optimistic concurrency
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL,
  CHECK (id = account_id || '/' || product_id),
  UNIQUE (account_id, product_id)
);
CREATE INDEX products_listing ON products (visibility, featured DESC, id);

-- Where a product's objects live. `mirror_key` is the key the app has always
-- used (a connection id, or a region name on legacy mirrors).
CREATE TABLE product_mirrors (
  product_id    TEXT NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  mirror_key    TEXT NOT NULL,
  connection_id TEXT NOT NULL,
  prefix        TEXT NOT NULL,
  is_primary    INTEGER NOT NULL CHECK (is_primary IN (0, 1)),
  PRIMARY KEY (product_id, mirror_key)
);
CREATE INDEX product_mirrors_connection ON product_mirrors (connection_id);

-- The controlled vocabulary ("tags" in the app, "keywords" in STAC).
-- `status` is the one the database acts on; `outcome` keeps the app's finer
-- record of what a review decided (a seeded tag has none).
--   permitted  listed for everyone to pick
--   suggested  awaiting an admin; a product may already carry it
--   merged / rejected  decided against; kept, with what the decision changed,
--                      so it can be undone
CREATE TABLE keywords (
  term         TEXT PRIMARY KEY,
  category     TEXT,
  status       TEXT NOT NULL CHECK (status IN ('permitted', 'suggested', 'merged', 'rejected')),
  outcome      TEXT CHECK (outcome IN ('approved', 'merged', 'rejected')),
  suggested_by TEXT,
  suggested_at TEXT,
  reviewed_by  TEXT,
  reviewed_at  TEXT,
  merged_into  TEXT CHECK (merged_into IS NULL OR json_valid(merged_into)),
  changed      TEXT CHECK (changed IS NULL OR json_valid(changed)),
  previous     TEXT CHECK (previous IS NULL OR json_valid(previous))
);

CREATE TABLE product_keywords (
  product_id TEXT NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  term       TEXT NOT NULL REFERENCES keywords (term),
  position   INTEGER NOT NULL DEFAULT 0,    -- the order the maintainer gave
  PRIMARY KEY (product_id, term)
);
CREATE INDEX product_keywords_term ON product_keywords (term);

-- The foreign key blocks unknown terms; this blocks terms an admin turned
-- down. Removing such a term from the products that carry it is the review
-- decision's own writes, in the same transaction.
CREATE TRIGGER product_keywords_usable
BEFORE INSERT ON product_keywords
WHEN (SELECT status FROM keywords WHERE term = NEW.term) IN ('merged', 'rejected')
BEGIN
  SELECT RAISE(ABORT, 'keyword is not usable');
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

-- Lets a batch of writes undo itself: each guarded write is followed by an
-- insert here that violates NOT NULL when the write did not change exactly one
-- row, which aborts the whole batch. Rows only exist inside a batch.
CREATE TABLE txn_guard (ok INTEGER NOT NULL);
