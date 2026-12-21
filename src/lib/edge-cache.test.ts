/** @jest-environment node */
const mockAfter = jest.fn((task: () => unknown) => task());
jest.mock("next/server", () => ({
  after: (task: () => unknown) => mockAfter(task),
}));

import { edgeCached } from "./edge-cache";

const request = new Request("https://source.coop/api/catalog");
const globals = globalThis as { caches?: unknown };

afterEach(() => {
  delete globals.caches;
  mockAfter.mockClear();
});

function fakeCache(hit?: Response) {
  const cache = {
    match: jest.fn().mockResolvedValue(hit),
    put: jest.fn().mockResolvedValue(undefined),
  };
  globals.caches = { default: cache };
  return cache;
}

it("runs the handler when there is no Cache API", async () => {
  const response = new Response("fresh");
  expect(await edgeCached(request, async () => response)).toBe(response);
  expect(mockAfter).not.toHaveBeenCalled();
});

it("serves a cached response without running the handler", async () => {
  const hit = new Response("cached");
  fakeCache(hit);
  const respond = jest.fn();
  expect(await edgeCached(request, respond)).toBe(hit);
  expect(respond).not.toHaveBeenCalled();
});

it("stores a miss, and returns the handler's response with its body intact", async () => {
  const cache = fakeCache();
  const response = await edgeCached(request, async () => new Response("fresh"));
  expect(cache.put).toHaveBeenCalledWith(request, expect.any(Response));
  expect(await response.text()).toBe("fresh");
});

it("does not store a server error", async () => {
  const cache = fakeCache();
  await edgeCached(request, async () => new Response("down", { status: 502 }));
  expect(cache.put).not.toHaveBeenCalled();
});
