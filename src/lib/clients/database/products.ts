import type { Product, ProductWithAccount } from "@/types";
import { LOGGER } from "@/lib/logging";
import { publicView } from "@/types";
import { all, first, batch, transact, type Stmt, type Write } from "../d1";
import { accountsTable } from "./accounts";
import { productEvents, tagsEvent, type Audit } from "./product-events";

/**
 * A product's row with its mirrors and tags folded in as JSON, so one query
 * reads all of it. Tags come back in the order the maintainer gave them.
 */
const SELECT_PRODUCT = `
  SELECT p.*,
    (SELECT json_group_array(json_object(
        'key', m.mirror_key, 'connection_id', m.connection_id,
        'prefix', m.prefix, 'is_primary', m.is_primary))
       FROM product_mirrors m WHERE m.product_id = p.id) AS mirrors,
    (SELECT json_group_array(term) FROM
        (SELECT k.term FROM product_keywords k WHERE k.product_id = p.id
          ORDER BY k.position, k.term)) AS tags
  FROM products p`;

interface ProductRow {
  account_id: string;
  product_id: string;
  title: string;
  description: string;
  doi: string | null;
  visibility: Product["visibility"];
  disabled: number;
  featured: number;
  primary_mirror: string | null;
  created_at: string;
  updated_at: string;
  mirrors: string;
  tags: string;
}

const toProduct = (r: ProductRow): Product => {
  const tags: string[] = JSON.parse(r.tags);
  const mirrors: { key: string; connection_id: string; prefix: string; is_primary: number }[] =
    JSON.parse(r.mirrors);
  return {
    product_id: r.product_id,
    account_id: r.account_id,
    title: r.title,
    description: r.description,
    created_at: r.created_at,
    updated_at: r.updated_at,
    visibility: r.visibility,
    disabled: !!r.disabled,
    featured: r.featured,
    metadata: {
      mirrors: Object.fromEntries(
        mirrors.map(({ key, ...m }) => [key, { ...m, is_primary: !!m.is_primary }])
      ),
      primary_mirror: r.primary_mirror ?? "",
      // A product saved with no tags has no `tags`, as it always had.
      ...(tags.length && { tags }),
      ...(r.doi && { doi: r.doi }),
    },
  };
};

/** The writes that replace a product's mirrors and tags with those on `product`. */
const children = (product: Product): Stmt[] => {
  const id = `${product.account_id}/${product.product_id}`;
  const { mirrors, tags } = product.metadata;
  return [
    { sql: "DELETE FROM product_mirrors WHERE product_id = ?", params: [id] },
    ...Object.entries(mirrors ?? {}).map(([key, m]) => ({
      sql: "INSERT INTO product_mirrors (product_id, mirror_key, connection_id, prefix, is_primary) VALUES (?, ?, ?, ?, ?)",
      params: [id, key, m.connection_id, m.prefix, m.is_primary ? 1 : 0],
    })),
    { sql: "DELETE FROM product_keywords WHERE product_id = ?", params: [id] },
    ...[...new Set(tags ?? [])].map((term, position) => ({
      sql: "INSERT INTO product_keywords (product_id, term, position) VALUES (?, ?, ?)",
      params: [id, term, position],
    })),
  ];
};

/** Raised by `update` when its optimistic lock no longer holds. */
class ConditionFailed extends Error {
  // Named for what errors.ts looks for, so callers' conflict handling holds.
  name = "ConditionalCheckFailedException";
}

interface Page {
  products: Product[];
  /** Where the next page starts; undefined at the end. Opaque to callers. */
  lastEvaluatedKey: Record<string, unknown> | undefined;
}

export class ProductsTable {
  /** `limit` rows of `where`, starting after `after`, and where the next page starts. */
  private async page(
    where: string[],
    params: unknown[],
    order: { by: string; after: (key: Record<string, unknown>) => { sql: string; params: unknown[] }; key: (p: Product) => Record<string, unknown> },
    limit: number,
    after?: Record<string, unknown>
  ): Promise<Page> {
    const clauses = [...where];
    const values = [...params];
    if (after) {
      const next = order.after(after);
      clauses.push(next.sql);
      values.push(...next.params);
    }
    const rows = await all<ProductRow>(
      `${SELECT_PRODUCT} ${clauses.length ? `WHERE ${clauses.join(" AND ")}` : ""}
       ORDER BY ${order.by} LIMIT ?`,
      ...values,
      limit + 1
    );
    const products = rows.slice(0, limit).map(toProduct);
    return {
      products,
      lastEvaluatedKey: rows.length > limit ? order.key(products[products.length - 1]) : undefined,
    };
  }

  async listByAccount(account_id: string, limit = 50, lastEvaluatedKey?: any): Promise<Page> {
    return this.page(
      ["p.account_id = ?"],
      [account_id],
      {
        by: "p.product_id",
        after: (k) => ({ sql: "p.product_id > ?", params: [String(k.product_id)] }),
        key: (p) => ({ product_id: p.product_id }),
      },
      limit,
      lastEvaluatedKey
    );
  }

  async listByAccountAll(account_id: string): Promise<Product[]> {
    const products: Product[] = [];
    let next: Record<string, unknown> | undefined;
    do {
      const result = await this.listByAccount(account_id, 1000, next);
      products.push(...result.products);
      next = result.lastEvaluatedKey;
    } while (next);
    return products;
  }

  /**
   * Every product that mirrors data through the given data connection. It
   * matches on each mirror's `connection_id` field rather than its key, so it
   * holds for legacy mirrors keyed by region (e.g. "aws-us-east-1").
   */
  async listProductsByConnectionId(connectionId: string): Promise<Product[]> {
    return (
      await all<ProductRow>(
        `${SELECT_PRODUCT} WHERE EXISTS
           (SELECT 1 FROM product_mirrors m WHERE m.product_id = p.id AND m.connection_id = ?)
         ORDER BY p.id`,
        connectionId
      )
    ).map(toProduct);
  }

  async listPublic(
    limit = 50,
    lastEvaluatedKey?: any,
    filters?: { search?: string; tags?: string; featuredOnly?: boolean }
  ): Promise<Page> {
    const where = ["p.visibility = 'public'"];
    const params: unknown[] = [];
    if (filters?.featuredOnly) where.push("p.featured > 0");
    // A substring match on the lowercased title, description and ids, not
    // full-text search. instr rather than LIKE: D1 caps a LIKE pattern at 50
    // bytes, and a search box takes longer than that.
    if (filters?.search) {
      where.push(
        "instr(lower(p.title || ' ' || p.description || ' ' || p.account_id || ' ' || p.product_id), ?) > 0"
      );
      params.push(filters.search.toLowerCase());
    }
    for (const tag of filters?.tags?.split(",").map((t) => t.trim()) ?? []) {
      where.push("EXISTS (SELECT 1 FROM product_keywords k WHERE k.product_id = p.id AND k.term = ?)");
      params.push(tag);
    }
    return this.page(
      where,
      params,
      {
        by: "p.featured DESC, p.id",
        after: (k) => ({
          sql: "(p.featured < ? OR (p.featured = ? AND p.id > ?))",
          params: [Number(k.featured), Number(k.featured), String(k.id)],
        }),
        key: (p) => ({ featured: p.featured, id: `${p.account_id}/${p.product_id}` }),
      },
      limit,
      lastEvaluatedKey
    );
  }

  private async get(account_id: string, product_id: string): Promise<Product | null> {
    const row = await first<ProductRow>(`${SELECT_PRODUCT} WHERE p.id = ?`, `${account_id}/${product_id}`);
    return row ? toProduct(row) : null;
  }

  async fetchById(account_id: string, product_id: string): Promise<ProductWithAccount | null> {
    try {
      const [product, account] = await Promise.all([
        this.get(account_id, product_id),
        accountsTable.fetchById(account_id),
      ]);
      // No account means we can't tell whether it is disabled: fail closed.
      if (!product || !account) return null;
      return { ...product, account: publicView(account) };
    } catch (error) {
      this.logError("fetchById", error, { account_id, product_id });
      throw error;
    }
  }

  /** Adds the product. Fails if it exists. */
  async create(product: Product, audit: Audit): Promise<Product> {
    const id = `${product.account_id}/${product.product_id}`;
    try {
      await batch([
        {
          sql: `INSERT INTO products (id, account_id, product_id, title, description, doi, visibility,
                  disabled, featured, primary_mirror, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          params: [
            id,
            product.account_id,
            product.product_id,
            product.title,
            product.description,
            product.metadata.doi ?? null,
            product.visibility,
            product.disabled ? 1 : 0,
            product.featured ?? 0,
            product.metadata.primary_mirror ?? null,
            product.created_at,
            product.updated_at,
          ],
        },
        ...children(product),
        ...productEvents(null, product, audit),
      ]);
      return product;
    } catch (error) {
      this.logError("create", error, { productId: product.product_id, accountId: product.account_id });
      throw error;
    }
  }

  async update(
    product: Product,
    // Optimistic lock: when set, the write only lands if the row's stored
    // updated_at still equals the value the caller read. A concurrent writer
    // bumps updated_at, so the write is refused (see isConditionalCheckFailed)
    // instead of silently clobbering their change. Omit it for last-write-wins.
    opts: { expectedUpdatedAt?: string } | undefined,
    audit: Audit
  ): Promise<Product> {
    const id = `${product.account_id}/${product.product_id}`;
    try {
      // What the history compares against. Without the lock above, a write
      // landing between this read and the update is logged against a stale base.
      const before = await this.get(product.account_id, product.product_id);
      if (!before) throw new ConditionFailed(`${id} is gone or changed since it was read`);
      const applied = await transact([
        {
          guard: {
            sql: `UPDATE products SET title = ?, description = ?, doi = ?, visibility = ?, disabled = ?,
                    primary_mirror = ?, updated_at = ?, version = version + 1
                  WHERE id = ? ${opts?.expectedUpdatedAt ? "AND updated_at = ?" : ""}`,
            params: [
              product.title,
              product.description,
              product.metadata.doi ?? null,
              product.visibility,
              product.disabled ? 1 : 0,
              product.metadata.primary_mirror ?? null,
              new Date().toISOString(),
              id,
              ...(opts?.expectedUpdatedAt ? [opts.expectedUpdatedAt] : []),
            ],
          },
          then: [...children(product), ...productEvents(before, product, audit)],
        },
      ]);
      if (!applied) throw new ConditionFailed(`${id} is gone or changed since it was read`);
      return (await this.get(product.account_id, product.product_id))!;
    } catch (error) {
      if (!(error instanceof ConditionFailed)) {
        this.logError("update", error, { productId: product.product_id, accountId: product.account_id });
      }
      throw error;
    }
  }

  /**
   * Attach accounts to products records (client-side, no change to database records)
   * @param products - Products to attach accounts to
   * @returns Products with accounts attached
   */
  async attachAccounts(products: Product[]): Promise<ProductWithAccount[]> {
    if (!products.length) return [];

    const accounts = await accountsTable.fetchManyByIds(
      products.map((p) => p.account_id).filter((id) => id)
    );
    const accountMap = new Map(accounts.map((acc) => [acc.account_id, publicView(acc)]));

    // A product whose account can't be found is dropped: without it we can't
    // tell whether the account is disabled, so it fails closed.
    return products.flatMap((item) => {
      const account = accountMap.get(item.account_id);
      return account ? [{ ...item, account }] : [];
    });
  }

  /** Every product that carries any tag, public or not. For admin review of suggested tags. */
  async listTagged(): Promise<Product[]> {
    return (
      await all<ProductRow>(
        `${SELECT_PRODUCT} WHERE EXISTS (SELECT 1 FROM product_keywords k WHERE k.product_id = p.id) ORDER BY p.id`
      )
    ).map(toProduct);
  }

  /** Every product carrying the tag, public or not. */
  async listByTag(tag: string): Promise<Product[]> {
    return (
      await all<ProductRow>(
        `${SELECT_PRODUCT} WHERE EXISTS
           (SELECT 1 FROM product_keywords k WHERE k.product_id = p.id AND k.term = ?) ORDER BY p.id`,
        tag
      )
    ).map(toProduct);
  }

  /**
   * A write replacing a product's tags, and nothing else about it, that
   * applies only while they are still `from`: a save in the meantime cancels
   * the transaction rather than being overwritten.
   */
  setTagsItem(account_id: string, product_id: string, from: string[], to: string[], audit: Audit): Write {
    const id = `${account_id}/${product_id}`;
    return {
      guard: {
        sql: `UPDATE products SET version = version + 1 WHERE id = ? AND
                (SELECT json_group_array(term) FROM
                  (SELECT term FROM product_keywords WHERE product_id = ? ORDER BY position, term)) = json(?)`,
        params: [id, id, JSON.stringify(from)],
      },
      then: [
        { sql: "DELETE FROM product_keywords WHERE product_id = ?", params: [id] },
        ...[...new Set(to)].map((term, position) => ({
          sql: "INSERT INTO product_keywords (product_id, term, position) VALUES (?, ?, ?)",
          params: [id, term, position],
        })),
        ...tagsEvent(id, from, to, audit),
      ],
    };
  }

  async delete(account_id: string, product_id: string, audit: Audit): Promise<void> {
    try {
      const before = await this.get(account_id, product_id);
      await batch([
        { sql: "DELETE FROM products WHERE id = ?", params: [`${account_id}/${product_id}`] },
        ...productEvents(before, null, audit),
      ]);
    } catch (error) {
      this.logError("delete", error, { account_id, product_id });
      throw error;
    }
  }

  private logError(operation: string, error: unknown, context?: Record<string, unknown>): void {
    LOGGER.error(`Database operation failed: ${operation}`, {
      operation: `db_${operation}`,
      context: "products",
      metadata: context,
      error: error instanceof Error ? error : new Error(String(error)),
    });
  }
}

export const productsTable = new ProductsTable();
