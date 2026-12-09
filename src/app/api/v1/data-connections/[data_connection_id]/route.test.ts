/** @jest-environment node */
import { NextRequest } from "next/server";
import { getApiSession } from "@/lib/api/utils";
import { getDataConnection } from "@/lib/operations/data-connections";
import { ok } from "@/lib/operations/result";
import { GET } from "./route";

jest.mock("@/lib/api/utils", () => ({ getApiSession: jest.fn() }));
jest.mock("@/lib/operations/data-connections", () => ({
  getDataConnection: jest.fn(),
}));

const get = async () =>
  (
    await GET(new NextRequest("http://localhost/api/v1/data-connections/dc"), {
      params: Promise.resolve({ data_connection_id: "dc" }),
    })
  ).headers.get("cache-control") ?? "";

describe("GET /api/v1/data-connections/[data_connection_id]", () => {
  beforeEach(() =>
    (getDataConnection as jest.Mock).mockResolvedValue(ok({ id: "dc" }))
  );

  it("lets the CDN keep the answer given to no session", async () => {
    (getApiSession as jest.Mock).mockResolvedValue(null);
    expect(await get()).toBe("public, s-maxage=60");
  });

  it("does not let the CDN keep one given to a session", async () => {
    (getApiSession as jest.Mock).mockResolvedValue({ identity_id: "id" });
    expect(await get()).not.toMatch(/s-maxage/);
  });
});
