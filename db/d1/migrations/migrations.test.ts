/**
 * @jest-environment node
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

// Applies every D1 migration, in order, to an in-memory SQLite and checks the
// rules the ADR promises: the database, not the app, rejects bad data.
function open() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  for (const f of readdirSync(__dirname)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    db.exec(readFileSync(join(__dirname, f), "utf8"));
  }
  db.exec(`
    INSERT INTO products (id, account_id, product_id, title, visibility, created_at, updated_at)
      VALUES ('a/p', 'a', 'p', 'P', 'public', 'n', 'n');
    INSERT INTO keywords (term, status) VALUES ('ok', 'permitted'), ('maybe', 'suggested');
  `);
  return db;
}

const fails = (db: DatabaseSync, sql: string, msg: RegExp) =>
  expect(() => db.exec(sql)).toThrow(msg);

describe("catalog schema", () => {
  test("a product uses only permitted keywords", () => {
    const db = open();
    db.exec("INSERT INTO product_keywords VALUES ('a/p', 'ok')");
    fails(db, "INSERT INTO product_keywords VALUES ('a/p', 'maybe')", /not permitted/);
    fails(db, "INSERT INTO product_keywords VALUES ('a/p', 'unknown')", /FOREIGN KEY/);
  });

  test("a keyword in use cannot be demoted or renamed", () => {
    const db = open();
    db.exec("INSERT INTO product_keywords VALUES ('a/p', 'ok')");
    fails(db, "UPDATE keywords SET status = 'suggested' WHERE term = 'ok'", /in use/);
    fails(db, "UPDATE keywords SET term = 'new' WHERE term = 'ok'", /in use/);
  });

  test("a product's id must match its account and product ids, and its DOI its shape", () => {
    const db = open();
    fails(
      db,
      `INSERT INTO products (id, account_id, product_id, title, visibility, created_at, updated_at)
       VALUES ('x/y', 'a', 'p2', 't', 'public', 'n', 'n')`,
      /CHECK/
    );
    fails(db, "UPDATE products SET doi = 'nope' WHERE id = 'a/p'", /CHECK/);
  });

  test("a decided suggestion names who and when; a rejected input is not repeated", () => {
    const db = open();
    const s = (id: string, status: string, by: string, at: string) =>
      `INSERT INTO suggestions (id, product_id, account_id, attribute, op, value, created_by, created_at, base_version, input_hash, status, decided_by, decided_at)
       VALUES ('${id}', 'a/p', 'a', 'license', 'replace', '"MIT"', 'pipeline:x', 'n', 1, 'h', '${status}', ${by}, ${at})`;
    fails(db, s("1", "accepted", "NULL", "NULL"), /CHECK/);
    fails(db, s("2", "pending", "'u'", "'n'"), /CHECK/);
    db.exec(s("3", "rejected", "'u'", "'n'"));
    fails(db, s("4", "rejected", "'u'", "'n'"), /UNIQUE/);
    db.exec(s("5", "pending", "NULL", "NULL"));
  });

  test("observation values must be JSON", () => {
    const db = open();
    fails(
      db,
      `INSERT INTO observations (product_id, account_id, key, value, source, coverage, observed_at)
       VALUES ('a/p', 'a', 'k', 'not json', 's3-inventory', 'complete', 'n')`,
      /CHECK/
    );
  });

  test("latest_observations picks the newest per key, id breaking ties", () => {
    const db = open();
    const o = (key: string, v: number, at: string) =>
      db.exec(`INSERT INTO observations (product_id, account_id, key, value, source, coverage, observed_at)
               VALUES ('a/p', 'a', '${key}', '${v}', 's3-inventory', 'complete', '${at}')`);
    o("object_count", 1, "2026-01-02");
    o("object_count", 2, "2026-01-03");
    o("object_count", 3, "2026-01-03");
    o("bytes", 9, "2026-01-01");
    const rows = db.prepare("SELECT key, value FROM latest_observations ORDER BY key").all();
    expect(rows.map((r) => ({ ...r }))).toEqual([
      { key: "bytes", value: "9" },
      { key: "object_count", value: "3" },
    ]);
  });

  test("the audit log is append-only and outlives its product", () => {
    const db = open();
    db.exec(`INSERT INTO product_events (product_id, actor, attribute, new_value, source, at)
             VALUES ('a/p', 'u', 'title', 'P', 'user', 'n')`);
    fails(db, "UPDATE product_events SET actor = 'x'", /append-only/);
    fails(db, "DELETE FROM product_events", /append-only/);
    db.exec("DELETE FROM products WHERE id = 'a/p'");
    expect(db.prepare("SELECT count(*) c FROM product_events").get()).toMatchObject({ c: 1 });
  });
});
