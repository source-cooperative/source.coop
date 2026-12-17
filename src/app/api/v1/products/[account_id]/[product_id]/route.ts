import { StatusCodes } from "http-status-codes";
import { ProductResponseSchema } from "@/types";
import { foundNothing, renamedRedirect, withApiSession, toResponse } from "@/lib/api/handler";
import { bearer, errors, json, optionalBearer, productParams, registry, renamed } from "@/lib/api/openapi";
import {
  deleteProduct,
  DeleteProductQuerySchema,
  getProduct,
  updateProduct,
  UpdateProductSchema,
} from "@/lib/operations/products";

type Params = { account_id: string; product_id: string };

const params = productParams;

registry.registerPath({
  method: "get",
  path: "/products/{account_id}/{product_id}",
  tags: ["Products"],
  summary: "Get a product",
  description:
    "Anyone may read a public or unlisted product; a restricted one needs a member's credentials. A deactivated product is not found, except by its owners and maintainers.",
  security: optionalBearer,
  request: { params },
  responses: {
    200: json("The product.", ProductResponseSchema),
    ...errors(401, 403, 404),
    ...renamed,
  },
});

export const GET = withApiSession<Params>(async ({ request, session, params }) => {
  const result = await getProduct(session, params.account_id, params.product_id);
  return (
    (foundNothing(result) && (await renamedRedirect(request, params.account_id))) ||
    toResponse(result)
  );
});

registry.registerPath({
  method: "head",
  path: "/products/{account_id}/{product_id}",
  tags: ["Products"],
  summary: "Check that a product exists",
  description:
    "`GET` without the body, so it answers with the same status: 404 only when no product holds this ID, or when it is deactivated and hidden from the caller. A 401 or 403 means the product exists but the caller may not read it.",
  security: optionalBearer,
  request: { params },
  responses: {
    200: { description: "The product exists and the caller may read it." },
    401: { description: "The product exists; reading it needs credentials." },
    403: { description: "The product exists; the caller may not read it." },
    404: { description: "No product holds this ID that the caller may know of." },
  },
});

// Declared rather than left to Next's GET fallback, so the reference and the
// coverage test both see it: the web app's ID check calls it.
export const HEAD = GET;

registry.registerPath({
  method: "patch",
  path: "/products/{account_id}/{product_id}",
  tags: ["Products"],
  summary: "Edit a product",
  description:
    "Changes the fields given and leaves the rest. A new visibility must be one the product's data connection allows. Only an admin may edit a deactivated product, which is how one is reactivated.",
  security: bearer,
  request: {
    params,
    body: { content: { "application/json": { schema: UpdateProductSchema } } },
  },
  responses: {
    200: json("The product as edited.", ProductResponseSchema),
    ...errors(400, 401, 403, 404),
  },
});

export const PATCH = withApiSession<Params>(async ({ session, params, body }) =>
  toResponse(
    await updateProduct(session, params.account_id, params.product_id, body)
  )
);

registry.registerPath({
  method: "delete",
  path: "/products/{account_id}/{product_id}",
  tags: ["Products"],
  summary: "Delete a product",
  description:
    "Deletes the product, its memberships and, unless `preserve_data` is set, its objects. Objects on a read-only data connection are never deleted. Only the owning account or an owner of the product may delete it.",
  security: bearer,
  request: { params, query: DeleteProductQuerySchema },
  responses: {
    200: json("The product as it was.", ProductResponseSchema),
    ...errors(400, 401, 403, 404),
  },
});

export const DELETE = withApiSession<Params>(async ({ request, session, params }) =>
  toResponse(
    await deleteProduct(
      session,
      params.account_id,
      params.product_id,
      Object.fromEntries(request.nextUrl.searchParams)
    ),
    StatusCodes.OK,
    "query"
  )
);
