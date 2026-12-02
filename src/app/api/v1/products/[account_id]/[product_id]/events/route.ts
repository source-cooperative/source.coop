import { withApiSession, toResponse } from "@/lib/api/handler";
import { bearer, errors, json, productParams, registry } from "@/lib/api/openapi";
import { PageQuerySchema, pageSchema } from "@/lib/operations/result";
import { listProductEvents, ProductEventSchema } from "@/lib/operations/product-events";

type Params = { account_id: string; product_id: string };

registry.registerPath({
  method: "get",
  path: "/products/{account_id}/{product_id}/events",
  tags: ["Products"],
  summary: "List a product's history",
  description:
    "Returns every change made to a product's title, description, DOI, visibility, tags and mirrors, newest first, as pages. Each change names who made it and when, and the suggestion it came from if one was accepted. Only people who may edit the product may read its history.",
  security: bearer,
  request: { params: productParams, query: PageQuerySchema },
  responses: {
    200: json("The changes.", pageSchema("ProductEventPage", ProductEventSchema)),
    ...errors(400, 401, 403, 404),
  },
});

export const GET = withApiSession<Params>(async ({ session, params, request }) =>
  toResponse(
    await listProductEvents(
      session,
      params.account_id,
      params.product_id,
      Object.fromEntries(request.nextUrl.searchParams)
    )
  )
);
