import { withApiSession, toResponse } from "@/lib/api/handler";
import { bearer, errors, json, registry } from "@/lib/api/openapi";
import {
  FeaturedOrderSchema,
  FeaturedProductsSchema,
  listFeatured,
  orderFeatured,
} from "@/lib/operations/products";

registry.registerPath({
  method: "get",
  path: "/products/featured/order",
  tags: ["Products"],
  summary: "List the featured products in order",
  description:
    "Every featured product, first to last, whatever its visibility. Only admins may call it. Products that are not public are never listed publicly.",
  security: bearer,
  responses: {
    200: json("The featured products, first to last.", FeaturedProductsSchema),
    ...errors(401, 403),
  },
});

export const GET = withApiSession(async ({ session }) => toResponse(await listFeatured(session)));

registry.registerPath({
  method: "put",
  path: "/products/featured/order",
  tags: ["Products"],
  summary: "Set the featured products and their order",
  description:
    "Replaces the featured products with the list given, first to last. A featured product left out stops being featured. Only admins may call it. Returns 409 if a product changed while saving; send the request again.",
  security: bearer,
  request: { body: { content: { "application/json": { schema: FeaturedOrderSchema } } } },
  responses: {
    200: json("The featured products, first to last.", FeaturedProductsSchema),
    ...errors(400, 401, 403, 409),
  },
});

export const PUT = withApiSession(async ({ session, body }) =>
  toResponse(await orderFeatured(session, body))
);
