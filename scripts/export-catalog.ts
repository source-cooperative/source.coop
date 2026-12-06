#!/usr/bin/env tsx
/**
 * Export a stage's products and tags from DynamoDB as SQL for the catalog D1
 * database, which is where the app reads them from. Writes the SQL to stdout and
 * what it noticed to stderr. Nothing is written to DynamoDB or D1.
 *
 * Usage:
 *   npx tsx scripts/export-catalog.ts <stage> > catalog.sql
 *   npx wrangler d1 migrations apply CATALOG_DB --env <env> --remote
 *   RESET=1 npx tsx scripts/export-catalog.ts <stage> > catalog.sql   # starts with a DELETE of each table
 *   npx wrangler d1 execute CATALOG_DB --env <env> --remote --file catalog.sql
 *
 * Environment variables:
 *   AWS_REGION  - AWS region (default: us-east-1; production is us-west-2)
 *   AWS_PROFILE - AWS profile to use (optional)
 *   RESET       - Set (to anything) to empty the catalog tables first
 */

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, ScanCommand } from "@aws-sdk/lib-dynamodb";
import type { Product } from "../src/types";
import type { Tag } from "../src/lib/clients/database/tags";
import { catalogSql } from "./lib/catalog-sql";

async function scan<T>(client: DynamoDBDocumentClient, TableName: string): Promise<T[]> {
  const items: T[] = [];
  let ExclusiveStartKey: Record<string, unknown> | undefined;
  do {
    const result = await client.send(new ScanCommand({ TableName, ExclusiveStartKey }));
    items.push(...((result.Items ?? []) as T[]));
    ExclusiveStartKey = result.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return items;
}

async function main() {
  const stage = process.argv[2];
  if (!stage) {
    console.error("Usage: npx tsx scripts/export-catalog.ts <stage> > catalog.sql");
    process.exit(1);
  }
  const client = DynamoDBDocumentClient.from(
    new DynamoDBClient({ region: process.env.AWS_REGION || "us-east-1" })
  );
  const [products, tags] = await Promise.all([
    scan<Product>(client, `sc-${stage}-products`),
    scan<Tag>(client, `sc-${stage}-tags`),
  ]);
  // The table can hold items without an account_id; the app ignores them too.
  const valid = products.filter((p) => p.account_id && p.product_id);
  const { sql, missingTags } = catalogSql({ products: valid, tags }, { reset: !!process.env.RESET });
  process.stdout.write(sql);
  console.error(`${valid.length} products (${products.length - valid.length} skipped), ${tags.length} tags`);
  if (missingTags.length) {
    console.error(
      `${missingTags.length} tags on products are not in the tags table; added as suggestions: ${missingTags.join(", ")}`
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
