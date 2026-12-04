import { StatusCodes } from "http-status-codes";
import { withApiSession, toResponse } from "@/lib/api/handler";
import { bearer, errors, json, optionalBearer, productParams, registry } from "@/lib/api/openapi";
import { ok, pageSchema } from "@/lib/operations/result";
import {
  createObservation,
  CreateObservationSchema,
  listObservations,
  ListObservationsQuerySchema,
  ObservationSchema,
} from "@/lib/operations/observations";

type Params = { account_id: string; product_id: string };

registry.registerPath({
  method: "get",
  path: "/products/{account_id}/{product_id}/observations",
  tags: ["Observations"],
  summary: "List what is known about a product's data",
  description:
    "Returns the latest observation of each key, such as an object count or a bounding box, as pages. With `key`, returns every observation of that key, most recently recorded first. Anyone who may read the product may read its observations.",
  security: optionalBearer,
  request: { params: productParams, query: ListObservationsQuerySchema },
  responses: {
    200: json("The observations.", pageSchema("ObservationPage", ObservationSchema)),
    ...errors(400, 401, 403, 404),
  },
});

export const GET = withApiSession<Params>(
  async ({ session, params, request }) =>
    toResponse(
      await listObservations(
        session,
        params.account_id,
        params.product_id,
        Object.fromEntries(request.nextUrl.searchParams)
      )
    ),
  { pipeline: true }
);

registry.registerPath({
  method: "post",
  path: "/products/{account_id}/{product_id}/observations",
  tags: ["Observations"],
  summary: "Record an observation",
  description:
    "Records what a source saw in a product's data. An observation is a fact, not a proposal, so it needs no approval. The catalog pipeline, which signs in with its GitHub Actions token, and people who may edit the product may record them.\n\nRecording the same key, scope and source as of the same `observed_at` again returns the one already recorded with 200 and changes nothing, so a run that is retried records it once.",
  security: bearer,
  request: {
    params: productParams,
    body: { content: { "application/json": { schema: CreateObservationSchema } } },
  },
  responses: {
    201: json("The new observation.", ObservationSchema),
    200: json("The observation that was already recorded.", ObservationSchema),
    ...errors(400, 401, 403, 404),
  },
});

export const POST = withApiSession<Params>(
  async ({ session, params, body }) => {
    const result = await createObservation(session, params.account_id, params.product_id, body);
    if (!result.ok) return toResponse(result);
    const { observation, created } = result.value;
    return toResponse(ok(observation), created ? StatusCodes.CREATED : StatusCodes.OK);
  },
  { pipeline: true }
);
