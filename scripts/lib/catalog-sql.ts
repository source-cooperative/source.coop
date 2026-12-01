import type { Product } from "../../src/types";
import type { Tag } from "../../src/lib/clients/database/tags";

/** A SQL literal. */
const q = (v: unknown): string =>
  v === undefined || v === null
    ? "NULL"
    : typeof v === "number"
      ? String(v)
      : typeof v === "boolean"
        ? (v ? "1" : "0")
        : `'${String(v).replace(/'/g, "''")}'`;

/**
 * A DOI as the app stores it, bare (`10.1234/x`). Some stored ones carry the
 * resolver's prefix (`https://doi.org/10.1234/x`), which the app would add a
 * second time when rendering a link.
 */
const bareDoi = (doi: string | undefined) =>
  doi?.trim().replace(/^(?:https?:\/\/)?(?:dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "");

const json = (v: unknown) => (v === undefined ? "NULL" : q(JSON.stringify(v)));

const insert = (table: string, row: Record<string, string>) =>
  `INSERT INTO ${table} (${Object.keys(row).join(", ")}) VALUES (${Object.values(row).join(", ")});`;

const statusOf = (t: Tag) =>
  t.pending ? "suggested" : t.outcome === "merged" || t.outcome === "rejected" ? t.outcome : "permitted";

/**
 * The SQL that loads these tags and products into the catalog database, tags
 * first because products refer to them. A tag a product carries that the tag
 * list lacks is added as a suggestion, so an admin sees it; `missingTags` names
 * them. With `reset`, whatever is in the catalog tables goes first.
 */
export function catalogSql(
  { products, tags }: { products: Product[]; tags: Tag[] },
  { reset = false } = {}
): { sql: string; missingTags: string[] } {
  const known = new Set(tags.map((t) => t.tag_id));
  const missingTags = [
    ...new Set(products.flatMap((p) => p.metadata?.tags ?? []).filter((t) => !known.has(t))),
  ].sort();
  const lines: string[] = [];
  if (reset) {
    lines.push(
      "DELETE FROM product_keywords;",
      "DELETE FROM product_mirrors;",
      "DELETE FROM products;",
      "DELETE FROM keywords;"
    );
  }
  for (const t of tags) {
    lines.push(
      insert("keywords", {
        term: q(t.tag_id),
        category: q(t.category),
        status: q(statusOf(t)),
        outcome: q(t.outcome),
        suggested_by: q(t.suggested_by),
        suggested_at: q(t.suggested_at),
        reviewed_by: q(t.reviewed_by),
        reviewed_at: q(t.reviewed_at),
        merged_into: json(t.merged_into),
        changed: json(t.changed),
        previous: json(t.previous),
      })
    );
  }
  for (const term of missingTags) {
    lines.push(
      insert("keywords", {
        term: q(term),
        status: q("suggested"),
        suggested_by: q("import"),
        suggested_at: q(new Date().toISOString()),
      })
    );
  }
  for (const p of products) {
    const id = `${p.account_id}/${p.product_id}`;
    lines.push(
      insert("products", {
        id: q(id),
        account_id: q(p.account_id),
        product_id: q(p.product_id),
        title: q(p.title),
        description: q(p.description ?? ""),
        doi: q(bareDoi(p.metadata?.doi)),
        visibility: q(p.visibility),
        disabled: q(!!p.disabled),
        featured: q(p.featured ?? 0),
        primary_mirror: q(p.metadata?.primary_mirror),
        created_at: q(p.created_at),
        updated_at: q(p.updated_at),
      })
    );
    for (const [key, m] of Object.entries(p.metadata?.mirrors ?? {})) {
      lines.push(
        insert("product_mirrors", {
          product_id: q(id),
          mirror_key: q(key),
          connection_id: q(m.connection_id),
          prefix: q(m.prefix),
          is_primary: q(!!m.is_primary),
        })
      );
    }
    [...new Set(p.metadata?.tags ?? [])].forEach((term, position) =>
      lines.push(insert("product_keywords", { product_id: q(id), term: q(term), position: String(position) }))
    );
  }
  return { sql: lines.join("\n") + "\n", missingTags };
}
