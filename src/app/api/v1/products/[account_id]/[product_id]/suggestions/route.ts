import { StatusCodes } from "http-status-codes";
import { withApiSession, toResponse } from "@/lib/api/handler";
import { bearer, errors, json, productParams, registry } from "@/lib/api/openapi";
import { ok, pageSchema } from "@/lib/operations/result";
import {
  createSuggestion,
  CreateSuggestionSchema,
  listSuggestions,
  ListSuggestionsQuerySchema,
  SuggestionSchema,
} from "@/lib/operations/suggestions";

type Params = { account_id: string; product_id: string };

registry.registerPath({
  method: "get",
  path: "/products/{account_id}/{product_id}/suggestions",
  tags: ["Suggestions"],
  summary: "List a product's suggestions",
  description:
    "Returns suggested changes to a product, newest first, as pages. People who may edit the product see everyone's. Everyone else sees the ones they made.\n\nA pending suggestion is `stale` once the title, description or DOI it would replace has changed, and can only be rejected.",
  security: bearer,
  request: { params: productParams, query: ListSuggestionsQuerySchema },
  responses: {
    200: json("The suggestions.", pageSchema("SuggestionPage", SuggestionSchema)),
    ...errors(400, 401, 403, 404),
  },
});

export const GET = withApiSession<Params>(
  async ({ session, params, request }) =>
    toResponse(
      await listSuggestions(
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
  path: "/products/{account_id}/{product_id}/suggestions",
  tags: ["Suggestions"],
  summary: "Suggest a change to a product",
  description:
    "Proposes a new title, description or DOI, or a tag to add or remove. Nothing changes until someone who may edit the product accepts it.\n\nAnyone who may read the product may suggest. So may the catalog pipeline, which signs in with its GitHub Actions token. Suggesting what you already suggested and is waiting, or what a maintainer rejected for the same `input_hash`, returns your suggestion with 200 and creates nothing, so you may retry safely.\n\nYou may have 5 suggestions awaiting review on a product; a sixth returns 409. The pipeline may have 100.",
  security: bearer,
  request: {
    params: productParams,
    body: { content: { "application/json": { schema: CreateSuggestionSchema } } },
  },
  responses: {
    201: json("The new suggestion, awaiting review.", SuggestionSchema),
    200: json("The suggestion that already said this.", SuggestionSchema),
    ...errors(400, 401, 403, 404, 409),
  },
});

export const POST = withApiSession<Params>(
  async ({ session, params, body }) => {
    const result = await createSuggestion(session, params.account_id, params.product_id, body);
    if (!result.ok) return toResponse(result);
    const { suggestion, created } = result.value;
    return toResponse(ok(suggestion), created ? StatusCodes.CREATED : StatusCodes.OK);
  },
  { pipeline: true }
);
