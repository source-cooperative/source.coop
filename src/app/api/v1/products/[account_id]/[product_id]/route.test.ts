/**
 * @jest-environment node
 *
 * Tests for the products GET endpoint (/api/v1/products/[account_id]/[product_id])
 */

import { NextRequest } from "next/server";
import { productsTable } from "@/lib/clients/database/products";
import {
  isIndividualAccount,
} from "@/lib/clients/database";
import { getServerSession } from "@ory/nextjs/app";
import { getOryId } from "@/lib/ory";
import { authenticateWithOidcToken } from "@/lib/api/oidc";
import { AccountType } from "@/types";

// Mock database dependencies
jest.mock("@/lib/clients/database/products", () => ({
  productsTable: {
    fetchById: jest.fn(),
  },
}));

jest.mock("@/lib/clients/database", () => ({
  // The product table the route's operation reads, under its other import path.
  ...jest.requireMock("@/lib/clients/database/products"),
  accountsTable: {
    fetchById: jest.fn(),
  },
  membershipsTable: {
    listByUser: jest.fn(),
  },
  isIndividualAccount: jest.fn(),
  // No product here has tags awaiting review.
  hidePendingTags: async (products: unknown[]) => products,
}));

// Mock Ory dependencies to prevent Next.js context errors
jest.mock("@ory/nextjs/app", () => ({
  getServerSession: jest.fn(),
}));

// A request carrying an Ory session cookie, so getOrySession reaches the mocked whoami.
jest.mock("next/headers", () => ({
  headers: async () => new Headers({ cookie: "ory_session_test=abc" }),
}));

jest.mock("@/lib/ory", () => ({
  getOryId: jest.fn(),
}));

jest.mock("@/lib/api/oidc", () => ({
  authenticateWithOidcToken: jest.fn(),
}));

const { GET } = require("./route");

describe("/api/v1/products/[account_id]/[product_id]", () => {
  const mockRepository = {
    account_id: "test-account",
    product_id: "test-repo",
    name: "Test Repository",
    description: "A test repository",
    created_at: "2024-01-01T00:00:00Z",
    updated_at: "2024-01-01T00:00:00Z",
    disabled: false,
    account: { account_id: "test-account", disabled: false },
    visibility: "restricted", // Set to restricted to test authorization
  };

  beforeEach(() => {
    jest.clearAllMocks();

    // Set up Ory mocks to return null (no session) by default
    (getServerSession as jest.Mock).mockResolvedValue(null);
    (getOryId as jest.Mock).mockReturnValue(null);

    // Set up isIndividualAccount mock to return true by default
    (isIndividualAccount as jest.Mock).mockReturnValue(true);

    // No OIDC session by default
    (authenticateWithOidcToken as jest.Mock).mockResolvedValue(null);
  });

  describe("GET /api/v1/products/[account_id]/[product_id]", () => {
    test("returns 401 when not authenticated", async () => {
      (productsTable.fetchById as jest.Mock).mockResolvedValue(mockRepository);

      const request = new NextRequest(
        "http://localhost/api/v1/products/test-account/test-repo"
        // No Authorization header = not authenticated
      );
      const response = await GET(request, {
        params: Promise.resolve({
          account_id: "test-account",
          product_id: "test-repo",
        }),
      });

      expect(response.status).toBe(401);
      const responseData = await response.json();
      expect(responseData).toMatchObject({ code: "unauthenticated" });
    });

    test("returns 404 when repository is not found", async () => {
      (productsTable.fetchById as jest.Mock).mockResolvedValue(null);

      const request = new NextRequest(
        "http://localhost/api/v1/products/test-account/nonexistent-repo"
      );
      const response = await GET(request, {
        params: Promise.resolve({
          account_id: "test-account",
          product_id: "nonexistent-repo",
        }),
      });

      expect(response.status).toBe(404);
      const responseData = await response.json();
      expect(responseData).toMatchObject({ code: "not_found" });
    });

    test("returns 404 (not 401) for a deactivated product when not permitted", async () => {
      (productsTable.fetchById as jest.Mock).mockResolvedValue({
        ...mockRepository,
        disabled: true,
      });

      const request = new NextRequest(
        "http://localhost/api/v1/products/test-account/test-repo"
        // No Authorization header = not permitted to view
      );
      const response = await GET(request, {
        params: Promise.resolve({
          account_id: "test-account",
          product_id: "test-repo",
        }),
      });

      expect(response.status).toBe(404);
      const responseData = await response.json();
      expect(responseData).toMatchObject({ code: "not_found" });
    });

  });

  describe("CDN caching", () => {
    const get = (headers?: HeadersInit) =>
      GET(
        new NextRequest(
          "http://localhost/api/v1/products/test-account/test-repo",
          { headers }
        ),
        {
          params: Promise.resolve({
            account_id: "test-account",
            product_id: "test-repo",
          }),
        }
      );

    test("lets the CDN keep a public product read without credentials", async () => {
      (productsTable.fetchById as jest.Mock).mockResolvedValue({
        ...mockRepository,
        visibility: "public",
      });

      const response = await get();

      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe(
        "public, s-maxage=60"
      );
    });

    test("does not let the CDN keep a read made with credentials", async () => {
      (productsTable.fetchById as jest.Mock).mockResolvedValue({
        ...mockRepository,
        visibility: "public",
      });
      (authenticateWithOidcToken as jest.Mock).mockResolvedValue({
        identity_id: null,
        account: { account_id: "test-account", disabled: false, flags: [] },
        memberships: [],
      });

      const response = await get({ Authorization: "Bearer oidc-token" });

      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control") ?? "").not.toMatch(
        /s-maxage/
      );
    });

    test("does not let the CDN keep a refusal", async () => {
      (productsTable.fetchById as jest.Mock).mockResolvedValue(mockRepository);

      const response = await get();

      expect(response.status).toBe(401);
      expect(response.headers.get("cache-control") ?? "").not.toMatch(
        /s-maxage/
      );
    });
  });

  describe("org account authenticated via OIDC", () => {
    const mockOrgAccount = {
      type: AccountType.ORGANIZATION,
      account_id: "test-org",
      name: "Test Organization",
      disabled: false,
      flags: [],
    };

    beforeEach(() => {
      // Simulate OIDC resolving to an org account session (no identity_id, no memberships)
      (authenticateWithOidcToken as jest.Mock).mockResolvedValue({
        identity_id: null,
        account: mockOrgAccount,
        memberships: [],
      });
    });

    test("org account can access its own private product", async () => {
      const orgOwnedProduct = {
        ...mockRepository,
        account_id: "test-org",
        product_id: "private-repo",
      };
      (productsTable.fetchById as jest.Mock).mockResolvedValue(orgOwnedProduct);

      const request = new NextRequest(
        "http://localhost/api/v1/products/test-org/private-repo",
        { headers: { Authorization: "Bearer oidc-token" } }
      );
      const response = await GET(request, {
        params: Promise.resolve({
          account_id: "test-org",
          product_id: "private-repo",
        }),
      });

      expect(response.status).toBe(200);
      const responseData = await response.json();
      expect(responseData).toEqual(orgOwnedProduct);
    });

    test("org account may not read another account's private product", async () => {
      // Product is owned by a different account
      (productsTable.fetchById as jest.Mock).mockResolvedValue(mockRepository);

      const request = new NextRequest(
        "http://localhost/api/v1/products/test-account/test-repo",
        { headers: { Authorization: "Bearer oidc-token" } }
      );
      const response = await GET(request, {
        params: Promise.resolve({
          account_id: "test-account",
          product_id: "test-repo",
        }),
      });

      expect(response.status).toBe(403);
    });
  });
});
