import type { Product } from "@/types";
import { all, batch, first, transact, type Stmt, type Write } from "../d1";
import { recordEvent, type Audit } from "./product-events";

export type SuggestionAttribute =
  "title" | "description" | "doi" | "keywords" | "providers" | "license";
export type SuggestionOp = "replace" | "append" | "remove";
/** `stale` is not stored: a pending suggestion is stale once its product has changed. */
export type SuggestionState = "pending" | "accepted" | "rejected" | "stale";

export interface Suggestion {
  id: string;
  product_id: string;
  attribute: SuggestionAttribute;
  op: SuggestionOp;
  /** What the suggestion sets, adds or removes; null when it removes a DOI. */
  value: unknown;
  reasoning: string | null;
  /** An account id, or `pipeline:github:<repository>`. */
  created_by: string;
  created_at: string;
  status: SuggestionState;
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string | null;
  /**
   * Whether an accepted suggestion can be undone: false once its title,
   * description or DOI was changed after it was accepted, since undoing it
   * would overwrite that change. True for everything else.
   */
  reconsiderable: boolean;
}

/** A suggestion as stored, with where it sits in the list. */
interface Row extends Omit<Suggestion, "value" | "status" | "reconsiderable"> {
  seq: number;
  value: string;
  /** What the suggestion is now, `stale` included. */
  state: SuggestionState;
  reconsiderable: 0 | 1;
}

/**
 * The suggestions with their current state. A pending suggestion to replace a
 * title, description or DOI is stale once that field has changed since, since
 * accepting it would overwrite a change it never saw. A tag suggestion never
 * is: adding or removing one tag does not depend on the others. The
 * suggestion's own events, its acceptance and any undoing of it, don't count.
 */
const SELECT = `
  SELECT s.*, s.rowid AS seq,
    CASE WHEN s.status = 'pending' AND s.attribute <> 'keywords' AND EXISTS (
        SELECT 1 FROM product_events e
        WHERE e.product_id = s.product_id AND e.attribute = s.attribute AND e.at >= s.created_at
          AND e.suggestion_id IS NOT s.id)
      THEN 'stale' ELSE s.status END AS state,
    CASE WHEN s.status = 'accepted' AND s.attribute IN ('title', 'description', 'doi') AND EXISTS (
        SELECT 1 FROM product_events e
        WHERE e.product_id = s.product_id AND e.attribute = s.attribute
          AND e.id > COALESCE((SELECT MAX(a.id) FROM product_events a
                               WHERE a.suggestion_id = s.id AND a.source = 'accepted-suggestion'), 0))
      THEN 0 ELSE 1 END AS reconsiderable
  FROM suggestions s JOIN products p ON p.id = s.product_id`;

const toSuggestion = (r: Row): Suggestion => ({
  id: r.id,
  product_id: r.product_id,
  attribute: r.attribute,
  op: r.op,
  value: JSON.parse(r.value),
  reasoning: r.reasoning,
  created_by: r.created_by,
  created_at: r.created_at,
  status: r.state,
  decided_by: r.decided_by,
  decided_at: r.decided_at,
  decision_note: r.decision_note,
  reconsiderable: !!r.reconsiderable,
});

export interface NewSuggestion {
  product_id: string;
  account_id: string;
  attribute: SuggestionAttribute;
  op: SuggestionOp;
  value: unknown;
  reasoning?: string;
  created_by: string;
  /** What the pipeline read to propose it; the same input is not proposed twice. */
  input_hash?: string;
}

/** The write that decides a pending suggestion; it changes nothing once decided. */
const decide = (
  id: string,
  status: "accepted" | "rejected",
  by: string,
  note?: string,
): Stmt => ({
  sql: `UPDATE suggestions SET status = ?, decided_by = ?, decided_at = ?, decision_note = ?
        WHERE id = ? AND status = 'pending'`,
  params: [status, by, new Date().toISOString(), note ?? null, id],
});

/**
 * The write that makes a suggestion's change to its product. It lands only
 * while the field it replaces is unchanged since the suggestion was made, so a
 * change made meanwhile cancels the transaction.
 */
function apply(product: Product, s: Suggestion, audit: Audit): Write {
  // The operation refuses these before it gets here; products have no field for them yet.
  if (s.attribute === "providers" || s.attribute === "license") {
    throw new Error(`A product has no ${s.attribute} to change`);
  }
  const id = s.product_id;
  const at = new Date().toISOString();
  const column = s.attribute === "keywords" ? null : s.attribute;
  const next = column && (s.op === "remove" ? null : (s.value as string));
  const tags = product.metadata.tags ?? [];
  const to =
    s.attribute !== "keywords"
      ? null
      : s.op === "append"
        ? [...new Set([...tags, s.value as string])]
        : tags.filter((t) => t !== s.value);
  const from = column
    ? column === "doi"
      ? (product.metadata.doi ?? null)
      : product[column]
    : tags;
  return {
    guard: {
      sql: `UPDATE products SET ${column ? `${column} = ?,` : ""} updated_at = ?, version = version + 1
            WHERE id = ? ${
              column
                ? `AND NOT EXISTS (SELECT 1 FROM product_events e WHERE e.product_id = products.id
                     AND e.attribute = ? AND e.at >= (SELECT created_at FROM suggestions WHERE id = ?)
                     AND e.suggestion_id IS NOT ?)`
                : ""
            }`,
      params: [
        ...(column ? [next] : []),
        at,
        id,
        ...(column ? [s.attribute, s.id, s.id] : []),
      ],
    },
    then: [
      ...(column
        ? []
        : s.op === "append"
          ? [
              {
                sql: `INSERT OR IGNORE INTO product_keywords (product_id, term, position)
                      VALUES (?, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM product_keywords WHERE product_id = ?))`,
                params: [id, s.value, id],
              },
            ]
          : [
              {
                sql: "DELETE FROM product_keywords WHERE product_id = ? AND term = ?",
                params: [id, s.value],
              },
            ]),
      recordEvent(
        id,
        audit,
        s.attribute === "keywords" ? "tags" : s.attribute,
        from,
        column ? next : to,
        at,
      ),
    ],
  };
}

export class SuggestionsTable {
  async get(id: string): Promise<Suggestion | null> {
    const row = await first<Row>(`${SELECT} WHERE s.id = ?`, id);
    return row ? toSuggestion(row) : null;
  }

  /**
   * A product's suggestions, newest first, resuming below `before`. With
   * `created_by`, only that creator's.
   */
  async list(
    product_id: string,
    opts: {
      status?: SuggestionState;
      created_by?: string;
      limit: number;
      before?: number;
    },
  ): Promise<{ items: Suggestion[]; last: number | null }> {
    const where = ["s.product_id = ?"];
    const params: unknown[] = [product_id];
    if (opts.created_by) {
      where.push("s.created_by = ?");
      params.push(opts.created_by);
    }
    if (opts.before) {
      where.push("s.rowid < ?");
      params.push(opts.before);
    }
    const rows = await all<Row>(
      `SELECT * FROM (${SELECT} WHERE ${where.join(" AND ")}) ${opts.status ? "WHERE state = ?" : ""}
       ORDER BY seq DESC LIMIT ?`,
      ...params,
      ...(opts.status ? [opts.status] : []),
      opts.limit + 1,
    );
    const page = rows.slice(0, opts.limit);
    return {
      items: page.map(toSuggestion),
      last: rows.length > opts.limit ? page[page.length - 1].seq : null,
    };
  }

  /**
   * The suggestion by the same creator that already says this: one still
   * waiting for the same change, or one a maintainer rejected for the same
   * input. Only the creator's own, so a retry finds it without anyone learning
   * what someone else suggested.
   */
  async findSame(
    s: Pick<
      NewSuggestion,
      "product_id" | "attribute" | "op" | "value" | "input_hash" | "created_by"
    >,
  ): Promise<Suggestion | null> {
    const row = await first<Row>(
      `SELECT * FROM (${SELECT} WHERE s.product_id = ? AND s.attribute = ? AND s.op = ? AND s.created_by = ?)
       WHERE (state = 'pending' AND value = ?) OR (state = 'rejected' AND input_hash = ?)
       ORDER BY seq DESC LIMIT 1`,
      s.product_id,
      s.attribute,
      s.op,
      s.created_by,
      JSON.stringify(s.value),
      s.input_hash ?? null,
    );
    return row ? toSuggestion(row) : null;
  }

  /** How many suggestions `created_by` has waiting on a product. */
  async countPending(created_by: string, product_id: string): Promise<number> {
    const row = await first<{ n: number }>(
      `SELECT count(*) AS n FROM (${SELECT} WHERE s.created_by = ? AND s.product_id = ?) WHERE state = 'pending'`,
      created_by,
      product_id,
    );
    return row?.n ?? 0;
  }

  /** How many of a product's suggestions are waiting for a decision. */
  async countWaiting(product_id: string): Promise<number> {
    const row = await first<{ n: number }>(
      `SELECT count(*) AS n FROM (${SELECT} WHERE s.product_id = ?) WHERE state = 'pending'`,
      product_id,
    );
    return row?.n ?? 0;
  }

  /** Records a suggestion against the product as it is now. */
  async create(s: NewSuggestion): Promise<Suggestion> {
    const id = crypto.randomUUID();
    await batch([
      {
        sql: `INSERT INTO suggestions (id, product_id, account_id, attribute, op, value, reasoning, created_by,
                                created_at, base_version, input_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT version FROM products WHERE id = ?), ?)`,
        params: [
          id,
          s.product_id,
          s.account_id,
          s.attribute,
          s.op,
          JSON.stringify(s.value),
          s.reasoning ?? null,
          s.created_by,
          new Date().toISOString(),
          s.product_id,
          s.input_hash ?? null,
        ],
      },
    ]);
    return (await this.get(id))!;
  }

  /**
   * Applies a pending suggestion to `product`, as `audit` says, and marks it
   * accepted, together or not at all. False, with nothing written, when it was
   * decided meanwhile or the product changed since it was suggested.
   */
  async accept(
    s: Suggestion,
    product: Product,
    audit: Audit,
    note?: string,
  ): Promise<boolean> {
    return transact([
      { guard: decide(s.id, "accepted", audit.actor, note) },
      apply(product, s, {
        ...audit,
        source: "accepted-suggestion",
        suggestion_id: s.id,
      }),
    ]);
  }

  /**
   * Undoes an accepted suggestion: the field goes back to what it was before,
   * the suggestion goes back to waiting, and the product's history records it
   * as an edit by `by`, together or not at all. False, with nothing written,
   * when the field was changed since it was accepted or the suggestion was
   * decided meanwhile.
   */
  async revert(s: Suggestion, product: Product, by: string): Promise<boolean> {
    if (s.attribute === "providers" || s.attribute === "license") return false;
    const accepted = await first<{ id: number; old_value: string | null }>(
      `SELECT id, old_value FROM product_events WHERE suggestion_id = ? AND source = 'accepted-suggestion'
       ORDER BY id DESC LIMIT 1`,
      s.id,
    );
    if (!accepted) return false;
    const id = s.product_id;
    const at = new Date().toISOString();
    const before =
      accepted.old_value === null ? null : JSON.parse(accepted.old_value);
    const audit: Audit = { actor: by, source: "user", suggestion_id: s.id };
    const reopen: Stmt = {
      sql: `UPDATE suggestions SET status = 'pending', decided_by = NULL, decided_at = NULL, decision_note = NULL
            WHERE id = ? AND status = 'accepted'`,
      params: [s.id],
    };
    if (s.attribute === "keywords") {
      const tags = product.metadata.tags ?? [];
      const adding = s.op === "remove"; // undoing a removal puts the tag back
      const to = adding
        ? [...new Set([...tags, s.value as string])]
        : tags.filter((t) => t !== s.value);
      return transact([
        { guard: reopen },
        {
          guard: {
            sql: "UPDATE products SET updated_at = ?, version = version + 1 WHERE id = ?",
            params: [at, id],
          },
          then: [
            adding
              ? {
                  sql: `INSERT OR IGNORE INTO product_keywords (product_id, term, position)
                        VALUES (?, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM product_keywords WHERE product_id = ?))`,
                  params: [id, s.value, id],
                }
              : {
                  sql: "DELETE FROM product_keywords WHERE product_id = ? AND term = ?",
                  params: [id, s.value],
                },
            recordEvent(id, audit, "tags", tags, to, at),
          ],
        },
      ]);
    }
    const column = s.attribute;
    const from =
      column === "doi" ? (product.metadata.doi ?? null) : product[column];
    return transact([
      { guard: reopen },
      {
        guard: {
          sql: `UPDATE products SET ${column} = ?, updated_at = ?, version = version + 1
                WHERE id = ? AND NOT EXISTS (SELECT 1 FROM product_events e
                                             WHERE e.product_id = products.id AND e.attribute = ? AND e.id > ?)`,
          params: [before, at, id, column, accepted.id],
        },
        then: [recordEvent(id, audit, column, from, before, at)],
      },
    ]);
  }

  /** Puts a rejected suggestion back to waiting. False when it was not rejected. */
  async reopen(s: Suggestion): Promise<boolean> {
    return transact([
      {
        guard: {
          sql: `UPDATE suggestions SET status = 'pending', decided_by = NULL, decided_at = NULL, decision_note = NULL
                WHERE id = ? AND status = 'rejected'`,
          params: [s.id],
        },
      },
    ]);
  }

  /** Marks a pending suggestion rejected. False when it was decided meanwhile. */
  async reject(s: Suggestion, by: string, note?: string): Promise<boolean> {
    return transact([{ guard: decide(s.id, "rejected", by, note) }]);
  }
}

export const suggestionsTable = new SuggestionsTable();
