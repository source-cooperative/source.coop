import { withApiSession, toResponse } from "@/lib/api/handler";
import { bearer, errors, json, productParams, registry } from "@/lib/api/openapi";
import {
  decideSuggestion,
  DecideSuggestionSchema,
  SuggestionSchema,
} from "@/lib/operations/suggestions";

type Params = { account_id: string; product_id: string; suggestion_id: string };

registry.registerPath({
  method: "patch",
  path: "/products/{account_id}/{product_id}/suggestions/{suggestion_id}",
  tags: ["Suggestions"],
  summary: "Accept or reject a suggestion",
  description:
    "Only people who may edit the product decide. Accepting applies the change to the product and records it in the product's history, with the suggestion it came from.\n\nA suggestion is refused with 409 once the title, description or DOI it replaces has changed since it was suggested, or once it is decided the other way; reject it and ask for a new one. Deciding the same way twice returns the suggestion with 200.",
  security: bearer,
  request: {
    params: productParams.extend({ suggestion_id: productParams.shape.product_id.openapi({ description: "The suggestion's ID." }) }),
    body: { content: { "application/json": { schema: DecideSuggestionSchema } } },
  },
  responses: {
    200: json("The decided suggestion.", SuggestionSchema),
    ...errors(400, 401, 403, 404, 409),
  },
});

export const PATCH = withApiSession<Params>(async ({ session, params, body }) =>
  toResponse(
    await decideSuggestion(session, params.account_id, params.product_id, params.suggestion_id, body)
  )
);
