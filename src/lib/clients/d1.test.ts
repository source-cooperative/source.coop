/** @jest-environment node */
import { all, first, transact } from "./d1";
import { useTestCatalog } from "./__test-helpers__/d1";

beforeEach(() => {
  useTestCatalog();
});

const keyword = (term: string) => ({
  sql: "INSERT INTO keywords (term, status) SELECT ?, 'permitted' WHERE NOT EXISTS (SELECT 1 FROM keywords WHERE term = ?)",
  params: [term, term],
});
const terms = async () => (await all<{ term: string }>("SELECT term FROM keywords ORDER BY term")).map((r) => r.term);

test("applies every write when each guard changes a row", async () => {
  expect(await transact([{ guard: keyword("a") }, { guard: keyword("b") }])).toBe(true);
  expect(await terms()).toEqual(["a", "b"]);
  expect(await first("SELECT count(*) AS n FROM txn_guard")).toEqual({ n: 0 });
});

test("writes nothing when a later guard changes no row", async () => {
  await transact([{ guard: keyword("a") }]);
  expect(await transact([{ guard: keyword("b") }, { guard: keyword("a") }])).toBe(false);
  expect(await terms()).toEqual(["a"]);
});

test("runs a guard's follow-on writes only with it, and still rolls them back", async () => {
  const then = [{ sql: "UPDATE keywords SET category = 'x' WHERE term = 'a'" }];
  await transact([{ guard: keyword("a") }]);
  expect(await transact([{ guard: keyword("a"), then }])).toBe(false);
  expect(await first("SELECT category FROM keywords WHERE term = 'a'")).toEqual({ category: null });
});

test("lets other errors through", async () => {
  await expect(transact([{ guard: { sql: "UPDATE nope SET x = 1" } }])).rejects.toThrow(/nope/);
});
