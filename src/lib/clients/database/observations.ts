import { all, first } from "../d1";

export type Coverage = "complete" | "sampled" | "estimate";

/** A fact about a product's data, as one source saw it at one moment. */
export interface Observation {
  id: number;
  key: string;
  value: unknown;
  source: string;
  /** The prefix the value covers; empty for the whole product. */
  scope: string;
  coverage: Coverage;
  evidence: string | null;
  observed_at: string;
  /** An account id, or `pipeline:github:<repository>`. */
  created_by: string;
}

interface Row extends Omit<Observation, "value"> {
  value: string;
}

const toObservation = ({ value, ...r }: Row): Observation => ({
  id: r.id,
  key: r.key,
  value: JSON.parse(value),
  source: r.source,
  scope: r.scope,
  coverage: r.coverage,
  evidence: r.evidence,
  observed_at: r.observed_at,
  created_by: r.created_by,
});

export type NewObservation = Omit<Observation, "id"> & { product_id: string; account_id: string };

export class ObservationsTable {
  /**
   * Records an observation, once: the same source reporting the same key and
   * scope as of the same moment is already recorded, and is returned as it was.
   */
  async record(o: NewObservation): Promise<{ observation: Observation; created: boolean }> {
    const added = await first<{ id: number }>(
      `INSERT INTO observations (product_id, account_id, key, value, source, scope, coverage, evidence, observed_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING id`,
      o.product_id,
      o.account_id,
      o.key,
      JSON.stringify(o.value),
      o.source,
      o.scope,
      o.coverage,
      o.evidence,
      o.observed_at,
      o.created_by
    );
    const row = await first<Row>(
      added
        ? "SELECT * FROM observations WHERE id = ?"
        : "SELECT * FROM observations WHERE product_id = ? AND key = ? AND scope = ? AND source = ? AND observed_at = ?",
      ...(added ? [added.id] : [o.product_id, o.key, o.scope, o.source, o.observed_at])
    );
    return { observation: toObservation(row!), created: !!added };
  }

  /**
   * A product's observations, last recorded first, resuming below `before`. Without a
   * `key`, the latest of each key; with one, every observation of it.
   */
  async list(
    product_id: string,
    opts: { key?: string; limit: number; before?: number }
  ): Promise<{ items: Observation[]; last: number | null }> {
    const rows = await all<Row>(
      `SELECT * FROM ${opts.key ? "observations" : "latest_observations"}
       WHERE product_id = ? ${opts.key ? "AND key = ?" : ""} ${opts.before ? "AND id < ?" : ""}
       ORDER BY id DESC LIMIT ?`,
      product_id,
      ...(opts.key ? [opts.key] : []),
      ...(opts.before ? [opts.before] : []),
      opts.limit + 1
    );
    const page = rows.slice(0, opts.limit);
    return { items: page.map(toObservation), last: rows.length > opts.limit ? page[page.length - 1].id : null };
  }
}

export const observationsTable = new ObservationsTable();
