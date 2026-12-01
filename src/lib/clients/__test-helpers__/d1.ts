import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setCatalogDb, type D1Like, type D1Statement } from "../d1";

const MIGRATIONS = join(process.cwd(), "db/d1/migrations");

/**
 * A migrated in-memory SQLite behind the `D1Like` interface, with foreign
 * keys on as they are in D1. Batches run in a transaction, as D1's do.
 */
export function createTestDb(): D1Like {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON");
  for (const f of readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort()) {
    sqlite.exec(readFileSync(join(MIGRATIONS, f), "utf8"));
  }
  const statement = (sql: string, params: unknown[] = []): D1Statement & { sql: string; params: unknown[] } => ({
    sql,
    params,
    bind: (...values) => statement(sql, values),
    all: async <T>() => ({ results: sqlite.prepare(sql).all(...(params as never[])) as T[] }),
    first: async <T>() => (sqlite.prepare(sql).get(...(params as never[])) as T) ?? null,
  });
  return {
    prepare: (sql) => statement(sql),
    async batch(statements) {
      sqlite.exec("BEGIN");
      try {
        const out = statements.map((s) => {
          const { sql, params } = s as ReturnType<typeof statement>;
          return sqlite.prepare(sql).run(...(params as never[]));
        });
        sqlite.exec("COMMIT");
        return out;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

/** A fresh catalog database for the current test. */
export function useTestCatalog(): D1Like {
  const db = createTestDb();
  setCatalogDb(db);
  return db;
}
