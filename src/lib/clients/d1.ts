import { getCloudflareContext } from "@opennextjs/cloudflare";

/**
 * The slice of Cloudflare's `D1Database` the app uses, so tests can stand in
 * SQLite for it and nothing here needs `@cloudflare/workers-types`.
 */
export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
}

export interface D1Like {
  prepare(sql: string): D1Statement;
  /** Runs the statements in order as one transaction: all of them or none. */
  batch(statements: D1Statement[]): Promise<unknown[]>;
}

export interface Stmt {
  sql: string;
  params?: unknown[];
}

/**
 * A write that must change exactly one row, followed by writes that go with
 * it. When the guard changes none, because its condition no longer holds or
 * its row exists or is gone, the transaction it is in writes nothing.
 */
export interface Write {
  guard: Stmt;
  then?: Stmt[];
}

/** The most writes one `transact` call takes. */
export const MAX_WRITES = 100;

let override: D1Like | undefined;

/** Points the app at another database. For tests. */
export const setCatalogDb = (db: D1Like | undefined) => {
  override = db;
};

/** The catalog database: the `CATALOG_DB` binding on the Worker. */
export function catalogDb(): D1Like {
  if (override) return override;
  const db = (getCloudflareContext().env as { CATALOG_DB?: D1Like }).CATALOG_DB;
  if (!db) throw new Error("CATALOG_DB is not bound; see deploy/CLOUDFLARE.md");
  return db;
}

const bound = (db: D1Like, { sql, params = [] }: Stmt) => db.prepare(sql).bind(...params);

export async function all<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]> {
  return (await bound(catalogDb(), { sql, params }).all<T>()).results;
}

export async function first<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T | null> {
  return bound(catalogDb(), { sql, params }).first<T>();
}

/** Runs the statements as one transaction. */
export async function batch(statements: Stmt[]): Promise<void> {
  if (!statements.length) return;
  const db = catalogDb();
  await db.batch(statements.map((s) => bound(db, s)));
}

/**
 * Applies the writes, all or none. Answers false, having written nothing, when
 * a guard changed no row.
 */
export async function transact(writes: Write[]): Promise<boolean> {
  const statements = writes.flatMap(({ guard, then = [] }) => [
    guard,
    // changes() is the guard's row count; a NULL violates txn_guard.ok.
    { sql: "INSERT INTO txn_guard (ok) SELECT CASE WHEN changes() = 1 THEN 1 END" },
    ...then,
  ]);
  try {
    await batch([...statements, { sql: "DELETE FROM txn_guard" }]);
    return true;
  } catch (error) {
    if (/txn_guard/.test(String((error as Error)?.message))) return false;
    throw error;
  }
}
