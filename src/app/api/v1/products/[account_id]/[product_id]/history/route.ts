import { withApiSession, toResponse } from "@/lib/api/handler";
import { bearer, errors, json, productParams, registry } from "@/lib/api/openapi";
import { pageSchema } from "@/lib/operations/result";
import { HistoryEntrySchema, ListHistoryQuerySchema, listProductHistory } from "@/lib/operations/product-history";

type Params = { account_id: string; product_id: string };

registry.registerPath({
  method: "get",
  path: "/products/{account_id}/{product_id}/history",
  tags: ["Products"],
  summary: "List everything that changed about a product",
  description:
    "Returns edits, accepted suggestions and changed observations in one list, newest first, as pages. Each entry covers one field and says who made the change and when. An observation appears only when its value differs from the one before. You may pass kind to list only one kind of entry. Only people who may edit the product may read its history.",
  security: bearer,
  request: { params: productParams, query: ListHistoryQuerySchema },
  responses: {
    200: json("The entries.", pageSchema("HistoryEntryPage", HistoryEntrySchema)),
    ...errors(400, 401, 403, 404),
  },
});

export const GET = withApiSession<Params>(async ({ session, params, request }) =>
  toResponse(
    await listProductHistory(
      session,
      params.account_id,
      params.product_id,
      Object.fromEntries(request.nextUrl.searchParams)
    )
  )
);
