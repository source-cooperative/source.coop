/** @jest-environment node */
import { productsTable } from "@/lib/clients/database";
import { GET } from "./route";

jest.mock("@/lib/clients/database", () => ({
  productsTable: { listPublic: jest.fn(), attachAccounts: jest.fn(async (p) => p) },
}));
jest.mock("@/lib/api/authz", () => ({ isProductDisabled: () => false }));

it("writes titles and descriptions as text, never markup", async () => {
  (productsTable.listPublic as jest.Mock).mockResolvedValue({
    products: [
      {
        account_id: "acme",
        product_id: "rivers",
        title: "Rivers & Lakes </title> <i>2026</i>",
        description: "<b>\u0001wet</b>",
        created_at: "2026-01-01T00:00:00Z",
      },
    ],
  });
  const body = await (await GET()).text();
  expect(body).not.toContain("<i>");
  const doc = new (jest.requireActual("jsdom").JSDOM)("").window.DOMParser;
  const item = new doc().parseFromString(body, "application/xml").querySelector("item")!;
  expect(item.querySelector("title")!.textContent).toBe(
    "Rivers & Lakes </title> <i>2026</i>",
  );
  expect(item.querySelector("description")!.textContent).toBe("<b>wet</b>");
});
