-- What the suggestion, observation and history features need beyond 0001.

-- A change made by accepting a suggestion points back at it, so the history
-- says where the new value came from as well as who applied it.
ALTER TABLE product_events ADD COLUMN suggestion_id TEXT;

-- Why a maintainer rejected a suggestion, for whoever proposed it.
ALTER TABLE suggestions ADD COLUMN decision_note TEXT;

-- Who recorded an observation: an account id, or 'pipeline:<repository>'.
ALTER TABLE observations ADD COLUMN created_by TEXT NOT NULL DEFAULT 'unknown';

-- 0001 made a second rejection of the same input fail. Refusing to propose it
-- again is the creating operation's job, which can answer with the rejected
-- suggestion instead of an error, so the index only finds it.
DROP INDEX suggestions_no_repeat_rejected;
CREATE INDEX suggestions_same_input
  ON suggestions (product_id, attribute, op, input_hash)
  WHERE input_hash IS NOT NULL;

-- The cap on how many suggestions one creator may have waiting.
CREATE INDEX suggestions_creator_pending
  ON suggestions (created_by, product_id)
  WHERE status = 'pending';

-- A pipeline that retries a run records the same observation once.
CREATE UNIQUE INDEX observations_once
  ON observations (product_id, key, scope, source, observed_at);
