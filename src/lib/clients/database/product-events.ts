import type { Product } from "@/types";
import { all, type Stmt } from "../d1";

/** Who changed a product, and by what route: the audit log's "who" and "how". */
export interface Audit {
  /** An account id, or `pipeline:github:<repository>`. */
  actor: string;
  source: "user" | "accepted-suggestion" | "migration";
  /** The suggestion an accepted change came from. */
  suggestion_id?: string;
}

/** The attributes a product's history follows, as they read off a `Product`. */
const attributes = (p: Product): Record<string, unknown> => ({
  title: p.title,
  description: p.description,
  doi: p.metadata.doi ?? null,
  visibility: p.visibility,
  disabled: !!p.disabled,
  primary_mirror: p.metadata.primary_mirror ?? null,
  tags: p.metadata.tags ?? [],
  mirrors: p.metadata.mirrors ?? {},
});

// A new product starts with no tags or mirrors; that is not a change worth logging.
const EMPTY = new Set(["[]", "{}"]);

const json = (v: unknown) => (v === undefined || v === null ? null : JSON.stringify(v));

export const recordEvent = (
  product_id: string,
  audit: Audit,
  attribute: string,
  from: unknown,
  to: unknown,
  at: string
): Stmt => ({
  sql: `INSERT INTO product_events (product_id, actor, attribute, old_value, new_value, source, at, suggestion_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  params: [product_id, audit.actor, attribute, json(from), json(to), audit.source, at, audit.suggestion_id ?? null],
});

/**
 * One event per attribute that differs between `before` and `after`. No
 * `before` is a creation, so every attribute is new; no `after` is a deletion,
 * recorded as one event for the product.
 */
export function productEvents(
  before: Product | null,
  after: Product | null,
  audit: Audit,
  at = new Date().toISOString()
): Stmt[] {
  const subject = before ?? after;
  if (!subject) return [];
  const id = `${subject.account_id}/${subject.product_id}`;
  if (!after) return [recordEvent(id, audit, "product", id, null, at)];
  const was = before ? attributes(before) : {};
  return Object.entries(attributes(after))
    .filter(([key, value]) => json(value) !== json(was[key] ?? null) && (before || !EMPTY.has(json(value)!)))
    .map(([key, value]) => recordEvent(id, audit, key, before ? was[key] : null, value, at));
}

/** The event for a change to a product's tags alone. */
export const tagsEvent = (id: string, from: string[], to: string[], audit: Audit): Stmt[] =>
  json(from) === json(to) ? [] : [recordEvent(id, audit, "tags", from, to, new Date().toISOString())];

export interface ProductEvent {
  id: number;
  product_id: string;
  actor: string;
  attribute: string;
  /** JSON, as stored; null when the attribute had no value. */
  old_value: string | null;
  new_value: string | null;
  source: Audit["source"];
  suggestion_id: string | null;
  at: string;
}

export class ProductEventsTable {
  /** A product's history, newest first, resuming below event `before`. */
  async list(product_id: string, limit: number, before?: number): Promise<ProductEvent[]> {
    return all<ProductEvent>(
      `SELECT * FROM product_events WHERE product_id = ? ${before ? "AND id < ?" : ""}
       ORDER BY id DESC LIMIT ?`,
      product_id,
      ...(before ? [before] : []),
      limit
    );
  }

  /**
   * A product's history by time, newest first, resuming strictly before `before`,
   * an `at`. `accepted` keeps only accepted suggestions (true) or only the rest.
   */
  async since(product_id: string, opts: { limit: number; before?: string; accepted?: boolean }): Promise<ProductEvent[]> {
    return all<ProductEvent>(
      `SELECT * FROM product_events WHERE product_id = ? ${opts.before ? "AND at < ?" : ""}
       ${opts.accepted === undefined ? "" : `AND source ${opts.accepted ? "=" : "!="} 'accepted-suggestion'`}
       ORDER BY at DESC, id DESC LIMIT ?`,
      product_id,
      ...(opts.before ? [opts.before] : []),
      opts.limit
    );
  }
}

export const productEventsTable = new ProductEventsTable();
