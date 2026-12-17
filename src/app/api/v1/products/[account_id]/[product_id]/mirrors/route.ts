import { StatusCodes } from "http-status-codes";
import { foundNothing, renamedRedirect, withApiSession, toResponse } from "@/lib/api/handler";
import {
  bearer,
  errors,
  json,
  optionalBearer,
  productParams,
  registry,
  renamed,
} from "@/lib/api/openapi";
import { pageSchema } from "@/lib/operations/result";
import {
  addMirror,
  AddMirrorSchema,
  listMirrors,
  MirrorSchema,
} from "@/lib/operations/mirrors";

type Params = { account_id: string; product_id: string };

const params = productParams;

registry.registerPath({
  method: "get",
  path: "/products/{account_id}/{product_id}/mirrors",
  tags: ["Mirrors"],
  summary: "List a product's mirrors",
  description:
    "Returns the data connections that store a product's objects, and the prefix in each. Anyone who may read the product may read its mirrors.",
  security: optionalBearer,
  request: { params },
  responses: {
    200: json("The mirrors.", pageSchema("MirrorPage", MirrorSchema)),
    ...errors(401, 403, 404),
    ...renamed,
  },
});

export const GET = withApiSession<Params>(async ({ request, session, params }) => {
  const result = await listMirrors(session, params.account_id, params.product_id);
  return (
    (foundNothing(result) && (await renamedRedirect(request, params.account_id))) ||
    toResponse(result)
  );
});

registry.registerPath({
  method: "post",
  path: "/products/{account_id}/{product_id}/mirrors",
  tags: ["Mirrors"],
  summary: "Add a mirror",
  description:
    "Mirrors a product to another data connection, at the prefix the connection's template gives it. The data connection must allow the product's visibility. A product's first mirror becomes its primary. You must be an owner or maintainer of the owning account.",
  security: bearer,
  request: {
    params,
    body: { content: { "application/json": { schema: AddMirrorSchema } } },
  },
  responses: {
    201: json("The new mirror.", MirrorSchema),
    ...errors(400, 401, 403, 404, 409),
  },
});

export const POST = withApiSession<Params>(async ({ session, params, body }) =>
  toResponse(
    await addMirror(session, params.account_id, params.product_id, body),
    StatusCodes.CREATED
  )
);
