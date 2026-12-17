import { withApiSession, toResponse } from "@/lib/api/handler";
import { accountParams, bearer, errors, json, registry } from "@/lib/api/openapi";
import { renameAccount, RenameAccountSchema } from "@/lib/operations/accounts";
import { AccountSchema } from "@/types";

type Params = { account_id: string };

registry.registerPath({
  method: "post",
  path: "/accounts/{account_id}/rename",
  tags: ["Accounts"],
  summary: "Rename an account",
  description:
    "Gives a person or an organization a new ID. Its products, memberships and data connections move to the new ID. A person's roles in organizations and products move too, and the person stays signed in. No object in storage moves, and each data connection keeps its ID.\n\nBy default the old ID is free once the rename finishes. With `keep_redirect`, the old ID stays taken, and a `GET` for the old account or its products returns 308 to the same URL under the new ID. Old IDs that already redirected to this account then redirect to the new ID. One of those old IDs can be the new ID: the account takes it back, and it stops being a redirect.\n\nOnly admins may rename an account. Returns 409 if another account has the new ID, if the account owns service accounts, or if it is a service account.\n\nA rename of many products takes more than one transaction. If one fails, the rename stops and returns 409. Send the same request again to finish it.",
  security: bearer,
  request: {
    params: accountParams,
    body: { content: { "application/json": { schema: RenameAccountSchema } } },
  },
  responses: {
    200: json("The account under its new ID.", AccountSchema),
    ...errors(400, 401, 403, 404, 409),
  },
});

export const POST = withApiSession<Params>(async ({ session, params, body }) =>
  toResponse(await renameAccount(session, params.account_id, body))
);
