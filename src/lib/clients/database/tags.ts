import type { Product } from "@/types";
import type { TagCategory } from "@/lib/tags/categories";
import { LOGGER } from "@/lib/logging";
import { all, first, transact, type Write } from "../d1";

/** A product a review decision rewrote, and the tags it gained by it. */
export interface TagChange {
  account_id: string;
  product_id: string;
  added: string[];
}

/**
 * A tag a product may carry. The id is the tag itself, the same string stored
 * in `product.metadata.tags`. A listed tag has a category. A tag someone
 * suggested is `pending`, with no category, until an admin decides: approved,
 * it joins the list everyone picks from in the category they chose; merged or
 * rejected, it leaves products and the list but stays on record, with what
 * the decision changed, so the decision can be undone.
 *
 * Stored as a row of `keywords` (see db/d1/migrations).
 */
export interface Tag {
  tag_id: string;
  /** The group the picker lists it under. */
  category?: TagCategory;
  pending?: boolean;
  /** Who suggested it and when. Tags from the initial import have neither. */
  suggested_by?: string;
  suggested_at?: string;
  /** An admin's decision on a suggestion, who made it and when. */
  outcome?: "approved" | "merged" | "rejected";
  reviewed_by?: string;
  reviewed_at?: string;
  /** The approved tags a merged suggestion was replaced with. */
  merged_into?: string[];
  /** What a merge or rejection did to products, for undoing it. */
  changed?: TagChange[];
  /**
   * The review an approved or seeded tag had before an admin merged or
   * removed it, which undoing restores; empty for a seeded tag. A decision
   * on a suggestion has none, and undoing it puts the tag back awaiting review.
   */
  previous?: Pick<Tag, "outcome" | "reviewed_by" | "reviewed_at">;
}

/** On the list everyone picks from: approved, or from the initial import. */
export const isListed = (tag: Tag) =>
  !tag.pending && tag.outcome !== "merged" && tag.outcome !== "rejected";

/** A tag a product may carry: listed, or still awaiting review. */
export const isUsable = (tag: Tag) => isListed(tag) || !!tag.pending;

/**
 * The product form's tag props: approved tags to pick, the category of each,
 * and which of the product's own tags are pending. Other products' pending
 * tags aren't public, so they stay on the server.
 */
export function tagProps(tags: Tag[], current: string[] = []) {
  const listed = tags.filter(isListed);
  return {
    tagOptions: listed.map((t) => t.tag_id),
    tagCategories: Object.fromEntries(
      listed.flatMap((t) => (t.category ? [[t.tag_id, t.category]] : []))
    ) as Record<string, TagCategory>,
    pendingTags: tags
      .filter((t) => t.pending && current.includes(t.tag_id))
      .map((t) => t.tag_id),
  };
}

/**
 * The products with tags still pending review taken out, for showing them to
 * anyone outside the product's settings. A product `keep` returns true for
 * keeps its pending tags, so someone who edits its tags sees them all.
 */
export async function hidePendingTags<T extends Product>(
  products: T[],
  keep: (product: T) => boolean = () => false
): Promise<T[]> {
  let tags: Tag[];
  try {
    tags = await tagsTable.listAll();
  } catch {
    // Public pages, the prerendered homepage among them, mustn't fail on
    // this table: it may not be deployed yet, and then nothing is pending.
    // listAll has logged the error.
    return products;
  }
  const pending = new Set(tags.filter((t) => t.pending).map((t) => t.tag_id));
  if (!pending.size) return products;
  return products.map((product) => {
    const tags = product.metadata?.tags;
    if (!tags?.some((t) => pending.has(t)) || keep(product)) return product;
    return {
      ...product,
      metadata: { ...product.metadata, tags: tags.filter((t) => !pending.has(t)) },
    };
  });
}

/**
 * Whether any tag awaits an admin's review. False when the table can't be
 * read, because the nav calls this on every page and a missing dot is better
 * than a broken page. listAll has logged the error.
 */
export function anyPendingTags(): Promise<boolean> {
  return tagsTable.listAll().then(
    (tags) => tags.some((t) => t.pending),
    () => false
  );
}

interface KeywordRow {
  term: string;
  category: TagCategory | null;
  status: "permitted" | "suggested" | "merged" | "rejected";
  outcome: Tag["outcome"] | null;
  suggested_by: string | null;
  suggested_at: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  merged_into: string | null;
  changed: string | null;
  previous: string | null;
}

/** A tag as the app knows it: only the fields it has, as the old item had. */
const toTag = (r: KeywordRow): Tag => ({
  tag_id: r.term,
  ...(r.category && { category: r.category }),
  ...(r.status === "suggested" && { pending: true }),
  ...(r.suggested_by && { suggested_by: r.suggested_by }),
  ...(r.suggested_at && { suggested_at: r.suggested_at }),
  ...(r.outcome && { outcome: r.outcome }),
  ...(r.reviewed_by && { reviewed_by: r.reviewed_by }),
  ...(r.reviewed_at && { reviewed_at: r.reviewed_at }),
  ...(r.merged_into && { merged_into: JSON.parse(r.merged_into) }),
  ...(r.changed && { changed: JSON.parse(r.changed) }),
  ...(r.previous && { previous: JSON.parse(r.previous) }),
});

/** The keyword status a decision's outcome leaves a tag in. */
const STATUS = { approved: "permitted", merged: "merged", rejected: "rejected" } as const;

const json = (v: unknown) => (v === undefined ? null : JSON.stringify(v));

export class TagsTable {
  /** Every tag, whatever its state, sorted by id. */
  async listAll(): Promise<Tag[]> {
    try {
      const rows = await all<KeywordRow>("SELECT * FROM keywords");
      return rows.map(toTag).sort((a, b) => a.tag_id.localeCompare(b.tag_id));
    } catch (error) {
      LOGGER.error("Database operation failed: listAll", {
        operation: "db_listAll",
        context: "keywords",
        error: error instanceof Error ? error : new Error(String(error)),
      });
      throw error;
    }
  }

  /**
   * Adds a pending tag. A tag that already exists is left as it is: a merged
   * or rejected one keeps the record that undoing its decision needs.
   */
  async suggest(tag_id: string, suggested_by: string): Promise<Tag> {
    const suggested_at = new Date().toISOString();
    const added = await first(
      `INSERT INTO keywords (term, status, suggested_by, suggested_at)
       VALUES (?, 'suggested', ?, ?) ON CONFLICT (term) DO NOTHING RETURNING term`,
      tag_id,
      suggested_by,
      suggested_at
    );
    // Someone else's suggestion landed first; the tag exists either way.
    return added ? { tag_id, pending: true, suggested_by, suggested_at } : { tag_id };
  }

  /**
   * Applies the writes, all or none, to any table. Answers false, having
   * written nothing, when a write's condition no longer held.
   */
  transact(writes: Write[]): Promise<boolean> {
    return transact(writes);
  }

  /**
   * A write recording an admin's decision on a tag. Without `previous` it
   * decides a pending tag; with it, an approved or seeded one, keeping its
   * review to restore on undo. Either way it applies only while the tag is
   * still in that state, so a decision another admin made first, or a form
   * left open since, cancels the transaction.
   */
  decideItem(
    tag_id: string,
    decision: Required<Pick<Tag, "outcome" | "reviewed_by">> &
      Pick<Tag, "category" | "merged_into" | "changed" | "previous" | "reviewed_at">
  ): Write {
    const listed = "status = 'permitted' AND (outcome IS NULL OR outcome = 'approved')";
    return {
      guard: {
        sql: `UPDATE keywords SET status = ?, outcome = ?, category = COALESCE(?, category),
                reviewed_by = ?, reviewed_at = ?, merged_into = COALESCE(?, merged_into),
                changed = COALESCE(?, changed), previous = COALESCE(?, previous)
              WHERE term = ? AND ${decision.previous ? listed : "status = 'suggested'"}`,
        params: [
          STATUS[decision.outcome],
          decision.outcome,
          decision.category ?? null,
          decision.reviewed_by,
          decision.reviewed_at ?? new Date().toISOString(),
          json(decision.merged_into),
          json(decision.changed),
          json(decision.previous),
          tag_id,
        ],
      },
    };
  }

  /**
   * A write narrowing a decision's `changed` to the products it did change,
   * for a merge or removal whose later batch was refused. Applies only while
   * the decision made at `reviewed_at` still stands.
   */
  changedItem(tag_id: string, reviewed_at: string, changed: TagChange[]): Write {
    return {
      guard: {
        sql: "UPDATE keywords SET changed = ? WHERE term = ? AND reviewed_at = ?",
        params: [JSON.stringify(changed), tag_id, reviewed_at],
      },
    };
  }

  /**
   * A write undoing the decision made at `reviewed_at`: the tag goes back to
   * its `previous` review if it had one, or else back awaiting review.
   * Applies only while that decision still stands.
   */
  reopenItem(tag_id: string, reviewed_at: string | undefined, previous?: Tag["previous"]): Write {
    // A tag back awaiting review loses the category it was approved into; one
    // restored to its previous review keeps the category it still has.
    return {
      guard: {
        sql: `UPDATE keywords SET status = ?, outcome = ?, reviewed_by = ?, reviewed_at = ?,
                merged_into = NULL, changed = NULL, previous = NULL
                ${previous ? "" : ", category = NULL"}
              WHERE term = ? AND outcome IS NOT NULL ${reviewed_at ? "AND reviewed_at = ?" : ""}`,
        params: [
          previous ? "permitted" : "suggested",
          previous?.outcome ?? null,
          previous?.reviewed_by ?? null,
          previous?.reviewed_at ?? null,
          tag_id,
          ...(reviewed_at ? [reviewed_at] : []),
        ],
      },
    };
  }

  /**
   * A write adding a tag to the list, for an admin renaming a tag to a
   * spelling never used. It records who added it but no `outcome`, as a seeded
   * tag has none: it was nobody's suggestion, so there is no decision on it to
   * show or undo. It takes the `category` of the tag it renames, if that had
   * one. Applies only while no tag of that name exists.
   */
  createItem(tag_id: string, reviewed_by: string, category?: TagCategory): Write {
    return {
      guard: {
        sql: `INSERT INTO keywords (term, category, status, reviewed_by, reviewed_at)
              SELECT ?, ?, 'permitted', ?, ? WHERE NOT EXISTS (SELECT 1 FROM keywords WHERE term = ?)`,
        params: [tag_id, category ?? null, reviewed_by, new Date().toISOString(), tag_id],
      },
    };
  }
}

export const tagsTable = new TagsTable();
