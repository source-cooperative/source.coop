#!/usr/bin/env tsx
/**
 * One-off: bring what the metadata catalog knows into the catalog D1 database.
 * Object statistics and STAC fields become observations; where a product's
 * title, description, DOI or tags differ from the catalog's, a pending
 * suggestion waits for its maintainer. Reads the database (read-only) and the
 * catalog, writes SQL to stdout and a summary to stderr. Nothing is written to
 * D1 until you run the SQL.
 *
 * Running it again adds only what is new: observations and suggestions have
 * fixed keys, so ones already there, and suggestions a maintainer decided, stay
 * as they are.
 *
 * Usage:
 *   npx tsx scripts/import-metadata-catalog.ts <env> [catalog.jsonl|URL] > import.sql
 *   npx wrangler d1 execute CATALOG_DB --env <env> --remote --file import.sql
 *
 * <env> is the wrangler environment whose database to read (`cf`, `staging`,
 * `production`). The catalog defaults to the published one.
 */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { importSql, type CatalogRecord, type ProductState } from "./lib/catalog-import-sql";

const CATALOG_URL = "https://data.source.coop/source/metadata-catalog/catalog.jsonl";

/** The rows `sql` selects from the remote catalog database. */
function select<T>(env: string, sql: string): T[] {
  const out = execFileSync(
    "npx",
    ["wrangler", "d1", "execute", "CATALOG_DB", "--env", env, "--remote", "--json", "--command", sql],
    { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "inherit"] }
  );
  return (JSON.parse(out) as { results: T[] }[])[0].results;
}

async function readCatalog(source: string): Promise<CatalogRecord[]> {
  let text: string;
  if (/^https?:/.test(source)) {
    const response = await fetch(source);
    if (!response.ok) throw new Error(`${source} answered ${response.status}`);
    text = await response.text();
  } else {
    text = readFileSync(source, "utf8");
  }
  return text.split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as CatalogRecord);
}

async function main() {
  const [env, source = CATALOG_URL] = process.argv.slice(2);
  if (!env) {
    console.error("Usage: npx tsx scripts/import-metadata-catalog.ts <env> [catalog.jsonl|URL] > import.sql");
    process.exit(1);
  }
  const entries = await readCatalog(source);
  const rows = select<{ id: string; title: string; description: string; doi: string | null; version: number; disabled: number }>(
    env,
    "SELECT id, title, description, doi, version, disabled FROM products"
  );
  const keywords = new Map<string, string[]>();
  for (const { product_id, term } of select<{ product_id: string; term: string }>(env, "SELECT product_id, term FROM product_keywords")) {
    keywords.set(product_id, [...(keywords.get(product_id) ?? []), term]);
  }
  const usableTags = new Set(
    select<{ term: string }>(env, "SELECT term FROM keywords WHERE status IN ('permitted', 'suggested')").map((r) => r.term)
  );
  const products: ProductState[] = rows.map((r) => ({ ...r, disabled: !!r.disabled, keywords: keywords.get(r.id) ?? [] }));

  const { sql, report } = importSql({ entries, products, usableTags });
  process.stdout.write(sql);

  const log = console.error;
  log(`${entries.length} catalog entries, ${products.length} products: ${report.matched} matched, ${report.unmatched} in the catalog only`);
  log(`${report.observations} observations`);
  log(`suggestions: ${Object.entries(report.suggestions).map(([a, n]) => `${a} ${n}`).join(", ") || "none"}`);
  if (report.unlistedTags.size) {
    const top = [...report.unlistedTags].sort((a, b) => b[1] - a[1]).slice(0, 15);
    log(`${report.unlistedTags.size} catalog tags are not on Source's list, so were not suggested. Most common: ${top.map(([t, n]) => `${t} (${n})`).join(", ")}`);
  }
  for (const s of report.skipped) log(`skipped ${s}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
