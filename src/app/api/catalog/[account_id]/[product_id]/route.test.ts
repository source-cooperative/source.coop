/**
 * @jest-environment node
 */
import { CATALOG_URL } from "@/lib/catalog";
import { GET } from "./route";

const originalFetch = global.fetch;
afterEach(() => {
  global.fetch = originalFetch;
});

const call = (account_id: string, product_id: string) =>
  GET(new Request("http://localhost"), {
    params: Promise.resolve({ account_id, product_id }),
  });

const record = (account_id: string, product_id: string, object_count: number) =>
  JSON.stringify({ account_id, product_id, object_count });

it("returns only the requested product's entry, cached at the edge", async () => {
  const body = [
    record("org", "one", 1),
    record("org", "two", 2),
    record("other", "two", 3),
  ].join("\n");
  global.fetch = jest.fn().mockResolvedValue(new Response(body));
  const response = await call("org", "two");
  expect(global.fetch).toHaveBeenCalledWith(CATALOG_URL, { cache: "no-store" });
  expect(response.headers.get("Cache-Control")).toBe(
    "public, s-maxage=3600, stale-while-revalidate=86400",
  );
  expect(await response.json()).toEqual({
    account_id: "org",
    product_id: "two",
    object_count: 2,
  });
});

it("finds an entry on the last line, with no trailing newline", async () => {
  global.fetch = jest
    .fn()
    .mockResolvedValue(new Response(`{bad json\n${record("org", "last", 7)}`));
  expect(await (await call("org", "last")).json()).toMatchObject({
    object_count: 7,
  });
});

it("finds an entry whose line is split across stream chunks", async () => {
  const line = record("org", "split", 5);
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(
        encoder.encode(`${record("org", "a", 1)}\n${line.slice(0, 20)}`),
      );
      controller.enqueue(encoder.encode(`${line.slice(20)}\n`));
      controller.close();
    },
  });
  global.fetch = jest.fn().mockResolvedValue(new Response(stream));
  expect(await (await call("org", "split")).json()).toMatchObject({
    object_count: 5,
  });
});

it("answers 404 when the product has no entry", async () => {
  global.fetch = jest
    .fn()
    .mockResolvedValue(new Response(record("org", "one", 1)));
  const response = await call("org", "missing");
  expect(response.status).toBe(404);
});

it("does not cache an upstream failure", async () => {
  global.fetch = jest.fn().mockResolvedValue(new Response("", { status: 503 }));
  const response = await call("org", "one");
  expect(response.status).toBe(502);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
});
