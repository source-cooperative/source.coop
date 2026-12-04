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
    INSERT INTO keywords (term, status) VALUES ('ok', 'permitted'), ('maybe', 'suggested'), ('no', 'rejected');
  `);
  return db;
}

const fails = (db: DatabaseSync, sql: string, msg: RegExp) =>
  expect(() => db.exec(sql)).toThrow(msg);

describe("catalog schema", () => {
  test("a product uses only known keywords", () => {
    const db = open();
    db.exec("INSERT INTO product_keywords (product_id, term) VALUES ('a/p', 'ok')");
    db.exec("INSERT INTO product_keywords (product_id, term) VALUES ('a/p', 'maybe')");
    fails(db, "INSERT INTO product_keywords (product_id, term) VALUES ('a/p', 'unknown')", /FOREIGN KEY/);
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

  test("a decided suggestion names who and when", () => {
    const db = open();
    const s = (id: string, status: string, by: string, at: string) =>
      `INSERT INTO suggestions (id, product_id, account_id, attribute, op, value, created_by, created_at, base_version, input_hash, status, decided_by, decided_at)
       VALUES ('${id}', 'a/p', 'a', 'license', 'replace', '"MIT"', 'pipeline:x', 'n', 1, 'h', '${status}', ${by}, ${at})`;
    fails(db, s("1", "accepted", "NULL", "NULL"), /CHECK/);
    fails(db, s("2", "pending", "'u'", "'n'"), /CHECK/);
    db.exec(s("3", "rejected", "'u'", "'n'"));
    // Rejecting the same input twice is allowed; refusing to propose it again
    // is the creating operation's job.
    db.exec(s("4", "rejected", "'u'", "'n'"));
    db.exec(s("5", "pending", "NULL", "NULL"));
  });

  test("an observation is recorded once, however often it is sent", () => {
    const db = open();
    const o = (extra = "") =>
      `INSERT INTO observations (product_id, account_id, key, value, source, coverage, observed_at, created_by)
       VALUES ('a/p', 'a', 'object_count', '5', 's3-inventory${extra}', 'complete', 't1', 'pipeline:x')`;
    db.exec(o());
    fails(db, o(), /UNIQUE/);
    db.exec(o("-other"));
  });

  test("a change made by accepting a suggestion points back at it", () => {
    const db = open();
    db.exec(`INSERT INTO product_events (product_id, actor, attribute, new_value, source, at, suggestion_id)
             VALUES ('a/p', 'u', 'title', '"T"', 'accepted-suggestion', 'n', 's1')`);
    expect(db.prepare("SELECT suggestion_id FROM product_events").get()).toMatchObject({ suggestion_id: "s1" });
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
    // Two sources may report at the same instant; the later row wins.
    const o = (key: string, v: number, at: string, source = "s3-inventory") =>
      db.exec(`INSERT INTO observations (product_id, account_id, key, value, source, coverage, observed_at)
               VALUES ('a/p', 'a', '${key}', '${v}', '${source}', 'complete', '${at}')`);
    o("object_count", 1, "2026-01-02");
    o("object_count", 2, "2026-01-03");
    o("object_count", 3, "2026-01-03", "probe");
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
