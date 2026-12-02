import { CatalogEntrySchema, type CatalogEntry } from "@/types/catalog";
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

  /**
   * The observations that changed a value, newest first, each with the value
   * it replaced (null the first time a source reports a key). A source that
   * reports the same value again changed nothing, so it is left out. Resumes
   * strictly before `before`, an `observed_at`.
   */
  async changes(
    product_id: string,
    opts: { limit: number; before?: string }
  ): Promise<(Observation & { previous: unknown })[]> {
    const rows = await all<Row & { previous: string | null }>(
      `SELECT * FROM (
         SELECT o.*, LAG(o.value) OVER (PARTITION BY o.key, o.scope, o.source ORDER BY o.observed_at, o.id) AS previous
         FROM observations o WHERE o.product_id = ?
       )
       WHERE (previous IS NULL OR previous != value) ${opts.before ? "AND observed_at < ?" : ""}
       ORDER BY observed_at DESC, id DESC LIMIT ?`,
      product_id,
      ...(opts.before ? [opts.before] : []),
      opts.limit
    );
    return rows.map(({ previous, ...r }) => ({ ...toObservation(r), previous: previous === null ? null : JSON.parse(previous) }));
  }
}

/** Which observation key fills which field of a catalog entry. */
const ENTRY_FIELDS: Record<string, keyof CatalogEntry> = {
  object_count: "object_count",
  total_bytes: "total_bytes",
  ext_histogram: "exts",
  ext_bytes: "ext_bytes",
  store_format: "store_format",
};

/** D1 allows 100 bound parameters in a statement. */
const IDS_PER_QUERY = 90;

export const observationsTable = new ObservationsTable();

/**
 * What the object-type cards show about each of these products, from the
 * latest observation of each statistic, keyed `account/product`, in one query
 * per 90 products. A product with none is left out. When the objects last
 * changed is when its object count was observed.
 */
export async function catalogEntries(
  products: { account_id: string; product_id: string }[]
): Promise<Record<string, CatalogEntry>> {
  const ids = products.map((p) => `${p.account_id}/${p.product_id}`);
  const keys = Object.keys(ENTRY_FIELDS);
  const chunks = Array.from({ length: Math.ceil(ids.length / IDS_PER_QUERY) }, (_, i) =>
    ids.slice(i * IDS_PER_QUERY, (i + 1) * IDS_PER_QUERY)
  );
  const rows = (
    await Promise.all(
      chunks.map((chunk) =>
        all<{ product_id: string; key: string; value: string; observed_at: string }>(
          `SELECT product_id, key, value, observed_at FROM latest_observations
           WHERE key IN (${keys.map(() => "?").join(", ")}) AND product_id IN (${chunk.map(() => "?").join(", ")})`,
          ...keys,
          ...chunk
        )
      )
    )
  ).flat();
  const entries: Record<string, Record<string, unknown>> = {};
  for (const { product_id, key, value, observed_at } of rows) {
    const entry = (entries[product_id] ??= {});
    entry[ENTRY_FIELDS[key]] = JSON.parse(value);
    if (key === "object_count") entry.objects_updated_at = observed_at;
  }
  return Object.fromEntries(
    Object.entries(entries).map(([id, entry]) => {
      const [account_id, ...rest] = id.split("/");
      return [id, CatalogEntrySchema.parse({ ...entry, account_id, product_id: rest.join("/") })];
    })
  );
}
