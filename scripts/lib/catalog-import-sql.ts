import { createHash } from "node:crypto";
import { DoiSchema } from "../../src/types/product";
import { canonTag } from "../../src/lib/tags/canon";

/** A line of the metadata catalog (`catalog.jsonl`); only the fields read here. */
export type CatalogRecord = Record<string, unknown>;

/** What the catalog database holds about a product now. */
export interface ProductState {
  id: string;
  title: string;
  description: string;
  doi: string | null;
  version: number;
  disabled: boolean;
  keywords: string[];
}

export interface ImportReport {
  matched: number;
  /** Catalog entries with no product in the database. */
  unmatched: number;
  observations: number;
  suggestions: Record<string, number>;
  /** Tags the catalog gives that are not on Source's list, with how many products. */
  unlistedTags: Map<string, number>;
  /** Values left out, with why: too large for one D1 statement. */
  skipped: string[];
}

export const PIPELINE = "pipeline:metadata-catalog-import";
const OBSERVATION_SOURCE = "s3-inventory";
const STAC_SOURCE = "metadata-catalog";
/** D1 refuses a statement over 100 KB; this leaves room for the rest of the row. */
const MAX_VALUE_CHARS = 50_000;

const q = (v: unknown): string =>
  v === undefined || v === null ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`;

const hash = (...parts: unknown[]) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");

const isoOrNull = (t: unknown) => {
  const ms = typeof t === "string" ? Date.parse(t) : NaN;
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
};

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/**
 * The SQL that records what the metadata catalog knows about each product that
 * is also in the catalog database: object statistics and STAC fields as
 * observations, and wherever its title, description, DOI or tags differ from
 * the product's, a pending suggestion for a maintainer. Its providers and
 * license are suggestions too, though a product has no field for them yet. Every row has a key
 * that makes running it again a no-op, and a suggestion a maintainer decided
 * is never proposed again.
 *
 * Nothing here decides anything: suggestions wait for a maintainer, and the
 * products table is not written.
 */
export function importSql(
  { entries, products, usableTags }: { entries: CatalogRecord[]; products: ProductState[]; usableTags: Set<string> },
  { now = new Date().toISOString() } = {}
): { sql: string; report: ImportReport } {
  const byId = new Map(products.map((p) => [p.id, p]));
  const report: ImportReport = { matched: 0, unmatched: 0, observations: 0, suggestions: {}, unlistedTags: new Map(), skipped: [] };
  const lines: string[] = [];

  const observe = (p: ProductState, account_id: string, key: string, value: unknown, source: string, coverage: string, at: string | null, evidence: string) => {
    if (value === undefined || value === null || !at) return;
    const json = JSON.stringify(value);
    if (json.length > MAX_VALUE_CHARS) {
      report.skipped.push(`${p.id}: ${key} is ${json.length} characters`);
      return;
    }
    report.observations++;
    lines.push(
      `INSERT OR IGNORE INTO observations (product_id, account_id, key, value, source, scope, coverage, evidence, observed_at, created_by) VALUES (${[
        q(p.id), q(account_id), q(key), q(json), q(source), q(""), q(coverage), q(evidence), q(at), q(PIPELINE),
      ].join(", ")});`
    );
  };

  const suggest = (p: ProductState, account_id: string, attribute: string, op: string, value: unknown, reasoning: string) => {
    const digest = hash(p.id, attribute, op, value);
    report.suggestions[attribute] = (report.suggestions[attribute] ?? 0) + 1;
    lines.push(
      `INSERT OR IGNORE INTO suggestions (id, product_id, account_id, attribute, op, value, reasoning, created_by, created_at, base_version, input_hash) VALUES (${[
        q(`import-${digest.slice(0, 32)}`), q(p.id), q(account_id), q(attribute), q(op), q(JSON.stringify(value)), q(reasoning), q(PIPELINE), q(now), String(p.version), q(digest),
      ].join(", ")});`
    );
  };

  for (const entry of entries) {
    const account_id = str(entry.account_id);
    const product_id = str(entry.product_id);
    const product = byId.get(`${account_id}/${product_id}`);
    if (!product) {
      if (account_id && product_id) report.unmatched++;
      continue;
    }
    report.matched++;

    const cataloged = isoOrNull(entry.cataloged_at);
    const counted = isoOrNull(entry.objects_updated_at) ?? cataloged;
    const inventory = `catalog.jsonl, objects updated ${counted}`;
    observe(product, account_id, "object_count", entry.object_count, OBSERVATION_SOURCE, "complete", counted, inventory);
    observe(product, account_id, "total_bytes", entry.total_bytes, OBSERVATION_SOURCE, "complete", counted, inventory);
    observe(product, account_id, "ext_histogram", entry.exts, OBSERVATION_SOURCE, "complete", counted, inventory);
    observe(product, account_id, "ext_bytes", entry.ext_bytes, OBSERVATION_SOURCE, "complete", counted, inventory);

    // Seeded and unregistered entries are inventoried only; they have no STAC body to read.
    if (entry._state !== "drafted") continue;
    const evidence = `catalog.jsonl, cataloged ${cataloged}`;
    const stac = (key: string, value: unknown) => observe(product, account_id, key, value, STAC_SOURCE, "estimate", cataloged, evidence);

    const bboxes = (isRecord(entry.extent) && isRecord(entry.extent.spatial) && Array.isArray(entry.extent.spatial.bbox)
      ? entry.extent.spatial.bbox
      : []
    ).filter((b): b is number[] => Array.isArray(b) && b.length >= 4 && b.every((n) => typeof n === "number"));
    stac("bbox", bboxes.length ? bboxes : null);

    const intervals = (isRecord(entry.extent) && isRecord(entry.extent.temporal) && Array.isArray(entry.extent.temporal.interval)
      ? entry.extent.temporal.interval
      : []
    ).filter((i) => Array.isArray(i) && i.some((t) => typeof t === "string"));
    stac("temporal_extent", intervals.length ? intervals : null);

    const columns = Object.fromEntries(
      Object.entries(isRecord(entry.assets) ? entry.assets : {})
        .map(([name, asset]) => [name, isRecord(asset) ? asset["table:columns"] : undefined] as const)
        .filter(([, c]) => Array.isArray(c))
    );
    stac("table_columns", Object.keys(columns).length ? columns : null);
    stac("store_format", str(entry.store_format) || null);

    if (product.disabled) continue;
    const review = (attribute: string) =>
      (Array.isArray(entry._review) ? entry._review : []).find((n): n is string => typeof n === "string" && n.startsWith(`${attribute}:`));
    const reasoning = (attribute: string) =>
      [`From the metadata catalog, drafted ${cataloged ?? "earlier"}.`, review(attribute)].filter(Boolean).join(" ").slice(0, 2000);

    const title = str(entry.title);
    if (title && title.length <= 200 && title !== product.title) suggest(product, account_id, "title", "replace", title, reasoning("title"));
    const description = str(entry.description);
    if (description && description.length <= 20_000 && description !== product.description) {
      suggest(product, account_id, "description", "replace", description, reasoning("description"));
    }
    const doi = DoiSchema.safeParse(entry.sci_doi);
    if (doi.success && doi.data !== product.doi) suggest(product, account_id, "doi", "replace", doi.data, reasoning("doi"));

    // Products have no field for these yet, so they wait as suggestions that cannot be accepted.
    if (Array.isArray(entry.providers) && entry.providers.length && JSON.stringify(entry.providers).length <= MAX_VALUE_CHARS) {
      suggest(product, account_id, "providers", "replace", entry.providers, reasoning("providers"));
    }
    const license = str(entry.license);
    if (license && license.length <= 200) suggest(product, account_id, "license", "replace", license, reasoning("license"));

    const have = new Set(product.keywords);
    const tags = new Set((Array.isArray(entry.keywords) ? entry.keywords : []).filter((k): k is string => typeof k === "string").map(canonTag).filter(Boolean));
    for (const tag of [...tags].sort()) {
      if (have.has(tag)) continue;
      if (usableTags.has(tag)) suggest(product, account_id, "keywords", "append", tag, reasoning("keywords"));
      else report.unlistedTags.set(tag, (report.unlistedTags.get(tag) ?? 0) + 1);
    }
  }
  return { sql: lines.join("\n") + (lines.length ? "\n" : ""), report };
}
