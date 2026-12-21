#!/usr/bin/env tsx
/**
 * Create the analytics product (ADR-024) of every account that holds a product
 * and lacks one. New accounts get theirs with their first product; this is for
 * those that were here before the access logs connection was. Safe to rerun.
 *
 * Usage:
 *   STAGE=<stage> npx tsx scripts/create-analytics-products.ts          # preview
 *   APPLY=1 STAGE=<stage> npx tsx scripts/create-analytics-products.ts  # create them
 *
 * AWS_REGION and AWS_PROFILE choose the database, as for the app.
 */
import { ACCESS_LOGS_CONNECTION_ID, analyticsProduct } from "../src/lib/access-logs";
import { dataConnectionsTable } from "../src/lib/clients/database/data-connections";
import { productsTable } from "../src/lib/clients/database/products";
import { ANALYTICS_PRODUCT_ID } from "../src/types";

async function main() {
  if (!process.env.STAGE) throw new Error("Set STAGE");
  const connection = await dataConnectionsTable.fetchById(ACCESS_LOGS_CONNECTION_ID);
  if (!connection) throw new Error(`No ${ACCESS_LOGS_CONNECTION_ID} data connection`);

  const accounts = new Set<string>();
  const done = new Set<string>();
  let start: unknown;
  do {
    const { products, lastEvaluatedKey } = await productsTable.list(1000, start);
    for (const { account_id, product_id } of products) {
      (product_id === ANALYTICS_PRODUCT_ID ? done : accounts).add(account_id);
    }
    start = lastEvaluatedKey;
  } while (start);

  const missing = [...accounts].filter((id) => !done.has(id));
  for (const account_id of missing) {
    if (process.env.APPLY) await productsTable.create(analyticsProduct(account_id, connection));
    console.log(account_id);
  }
  console.log(`${missing.length} ${process.env.APPLY ? "created" : "to create"}, ${done.size} already there`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
