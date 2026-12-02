import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import {
  Actions,
  DoiSchema,
  type ProductWithAccount,
  type UserSession,
} from "@/types";
import { isAuthorized } from "@/lib/api/authz";
import {
  isUsable,
  productsTable,
  suggestionsTable,
  tagsTable,
  type Suggestion,
} from "@/lib/clients/database";
import { LOGGER } from "@/lib/logging";
import { canonTag } from "@/lib/tags/canon";
import { revalidate } from "./products";
import {
  conflict,
  decodeCursor,
  deny,
  encodeCursor,
  forbidden,
  fromZodError,
  invalid,
  notFound,
  ok,
  PageQuerySchema,
  unauthenticated,
  type OperationResult,
  type Page,
} from "./result";

extendZodWithOpenApi(z);

const ATTRIBUTES = ["title", "description", "doi", "keywords"] as const;
/** Recorded by a pipeline from what it read, but not yet something a product has a field for, so they can be read and rejected and not accepted. */
export const UNACCEPTABLE = ["providers", "license"] as const;
const OPS = ["replace", "append", "remove"] as const;
const STATES = ["pending", "accepted", "rejected", "stale"] as const;

/** How many suggestions one creator may have waiting on a product. */
export const MAX_PENDING_PERSON = 5;
const MAX_PENDING_PIPELINE = 100;

const keyword = z
  .string()
  .transform(canonTag)
  .pipe(z.string().min(1, "A tag is required"));

/** What each attribute takes for each op, and nothing else. */
const VALUES: Record<
  string,
  Partial<Record<(typeof OPS)[number], z.ZodTypeAny>>
> = {
  title: { replace: z.string().trim().min(1, "A title is required").max(200) },
  description: { replace: z.string().trim().max(20000) },
  doi: { replace: DoiSchema, remove: z.null() },
  keywords: { append: keyword, remove: keyword },
};

export const CreateSuggestionSchema = z
  .object({
    attribute: z.enum(ATTRIBUTES).openapi({
      description:
        "What to change. `keywords` are the product's tags; they take `append` and `remove`. `title` and `description` take `replace`. `doi` takes `replace`, or `remove` with a `value` of null.",
    }),
    op: z.enum(OPS),
    value: z.unknown().openapi({
      description:
        "The new text, DOI or tag. For a tag, the spelling on Source's list, as `New Zealand` is read as `new-zealand`. Null to remove a DOI.",
    }),
    reasoning: z.string().trim().max(2000).optional().openapi({
      description: "Why, for the maintainer who decides.",
    }),
    input_hash: z.string().max(200).optional().openapi({
      description:
        "A pipeline's digest of what it read to make this suggestion. Once a maintainer rejects a suggestion, the same hash for the same change returns that suggestion instead of a new one.",
    }),
  })
  .openapi("CreateSuggestion");

export const SuggestionSchema = z
  .object({
    id: z.string(),
    attribute: z.enum([...ATTRIBUTES, ...UNACCEPTABLE]).openapi({
      description:
        "What it would change. `providers` and `license` have no field on a product yet, so they cannot be accepted.",
    }),
    op: z.enum(OPS),
    value: z.unknown().nullable(),
    reasoning: z.string().nullable(),
    created_by: z.string().openapi({
      description: "An account ID, or `pipeline:github:<repository>`.",
    }),
    created_at: z.string().datetime(),
    status: z.enum(STATES).openapi({
      description:
        "`pending` until a maintainer decides. A pending suggestion is `stale` once the field it would replace has changed, and can only be rejected.",
    }),
    decided_by: z.string().nullable(),
    decided_at: z.string().datetime().nullable(),
    decision_note: z.string().nullable(),
    reconsiderable: z.boolean().openapi({
      description:
        "Whether an accepted suggestion can be put back to waiting. False once its title, description or DOI was changed after it was accepted.",
    }),
  })
  .openapi("Suggestion");

export type SuggestionResponse = z.infer<typeof SuggestionSchema>;

export const ListSuggestionsQuerySchema = PageQuerySchema.extend({
  status: z
    .enum(STATES)
    .optional()
    .openapi({ description: "Only suggestions in this state." }),
});

export const DecideSuggestionSchema = z
  .object({
    status: z.enum(["accepted", "rejected", "pending"]).openapi({
      description:
        "`pending` puts a decided suggestion back to waiting. For an accepted one it also restores what the field was before, unless the field was changed since (`reconsiderable` is false).",
    }),
    decision_note: z.string().trim().max(1000).optional().openapi({
      description: "Why, for the person who suggested it.",
    }),
  })
  .openapi("DecideSuggestion");

const cursor = z.object({ before: z.number().int().positive() });

/** Who is acting: an account id, or the pipeline's name. Null for a visitor. */
const actorOf = (session: UserSession | null) =>
  session?.pipeline?.actor ?? session?.account?.account_id ?? null;

/** Anyone who may read the product may suggest to it; the pipeline, any that is on. */
async function readable(
  session: UserSession | null,
  account_id: string,
  product_id: string,
): Promise<OperationResult<ProductWithAccount>> {
  if (!actorOf(session)) return unauthenticated();
  const product = await productsTable.fetchById(account_id, product_id);
  if (!product)
    return notFound(`Product ${account_id}/${product_id} not found`);
  const allowed = session!.pipeline
    ? !product.disabled
    : isAuthorized(session, product, Actions.GetRepository);
  return allowed
    ? ok(product)
    : deny(session, "You may not suggest changes to this product");
}

/** The suggestion's input checked against the product it is for, or what is wrong. */
async function check(
  product: ProductWithAccount,
  { attribute, op, value }: Pick<Suggestion, "attribute" | "op" | "value">,
): Promise<string | null> {
  const tags = product.metadata.tags ?? [];
  switch (attribute) {
    case "title":
    case "description":
      return value === product[attribute]
        ? `The product already has this ${attribute}`
        : null;
    case "doi":
      return (value ?? null) === (product.metadata.doi ?? null)
        ? "The product already has this DOI"
        : null;
    case "providers":
    case "license":
      return `Products have no ${attribute} field yet`;
    case "keywords":
      if (op === "remove")
        return tags.includes(value as string)
          ? null
          : "The product doesn't have this tag";
      if (tags.includes(value as string))
        return "The product already has this tag";
      return (await tagsTable.listAll()).some(
        (t) => t.tag_id === value && isUsable(t),
      )
        ? null
        : `"${value}" is not on Source's list of tags. Suggest it with POST /tags first.`;
  }
}

/**
 * Proposes a change to a product's title, description, DOI or tags. It waits
 * for a maintainer, and changes nothing until one accepts it. Proposing what
 * you already proposed and is waiting, or what a maintainer rejected for the
 * same input, finds that suggestion instead, so a pipeline may retry freely.
 */
export async function createSuggestion(
  session: UserSession | null,
  account_id: string,
  product_id: string,
  input: unknown,
): Promise<
  OperationResult<{ suggestion: SuggestionResponse; created: boolean }>
> {
  const parsed = CreateSuggestionSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const { attribute, op, reasoning, input_hash } = parsed.data;
  const form = VALUES[attribute][op];
  if (!form)
    return invalid(`A ${attribute} cannot be suggested by ${op}`, "op");
  const value = form.safeParse(parsed.data.value);
  if (!value.success) return fromZodError(remap(value.error));

  const found = await readable(session, account_id, product_id);
  if (!found.ok) return found;
  const product = found.value;
  const why = await check(product, { attribute, op, value: value.data });
  if (why) return invalid(why, "value");

  const created_by = actorOf(session)!;
  const same = await suggestionsTable.findSame({
    product_id: `${account_id}/${product_id}`,
    attribute,
    op,
    value: value.data,
    input_hash,
    created_by,
  });
  if (same) return ok({ suggestion: same, created: false });

  const limit = session!.pipeline ? MAX_PENDING_PIPELINE : MAX_PENDING_PERSON;
  if (
    (await suggestionsTable.countPending(
      created_by,
      `${account_id}/${product_id}`,
    )) >= limit
  ) {
    return conflict(
      `You have ${limit} suggestions awaiting review on this product. Wait for a maintainer to decide some before suggesting more.`,
    );
  }
  const suggestion = await suggestionsTable.create({
    product_id: `${account_id}/${product_id}`,
    account_id,
    attribute,
    op,
    value: value.data,
    reasoning,
    created_by,
    input_hash,
  });
  LOGGER.info("Suggestion created", {
    operation: "createSuggestion",
    metadata: { account_id, product_id, attribute, op, created_by },
  });
  return ok({ suggestion, created: true });
}

/** A value's errors belong to the field `value`, not to the schema's own root. */
const remap = (error: z.ZodError) =>
  new z.ZodError(
    error.issues.map((i) => ({ ...i, path: ["value", ...i.path] })),
  );

/**
 * A product's suggestions, newest first. A maintainer sees everyone's; anyone
 * else sees the ones they made themselves.
 */
export async function listSuggestions(
  session: UserSession | null,
  account_id: string,
  product_id: string,
  query: unknown,
): Promise<OperationResult<Page<SuggestionResponse>>> {
  const parsed = ListSuggestionsQuerySchema.safeParse(query);
  if (!parsed.success) return fromZodError(parsed.error);
  const start = parsed.data.cursor
    ? decodeCursor(parsed.data.cursor, cursor)
    : undefined;
  if (start === null) return invalid("Invalid cursor", "cursor");

  const found = await readable(session, account_id, product_id);
  if (!found.ok) return found;
  const maintainer =
    !session!.pipeline &&
    isAuthorized(session, found.value, Actions.PutRepository);
  const { items, last } = await suggestionsTable.list(
    `${account_id}/${product_id}`,
    {
      status: parsed.data.status,
      created_by: maintainer ? undefined : actorOf(session)!,
      limit: parsed.data.limit,
      before: start ? Number(start.before) : undefined,
    },
  );
  return ok({
    items,
    next_cursor: last ? encodeCursor({ before: last }) : null,
  });
}

/**
 * A maintainer's decision on a suggestion. Accepting changes the product, and
 * its history says the suggestion it came from; it is refused once the title,
 * description or DOI it replaces has changed since, because it would overwrite
 * a change its author never saw. Deciding it the same way twice is not an error.
 */
export async function decideSuggestion(
  session: UserSession | null,
  account_id: string,
  product_id: string,
  suggestion_id: string,
  input: unknown,
): Promise<OperationResult<SuggestionResponse>> {
  const parsed = DecideSuggestionSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  if (session?.pipeline)
    return forbidden("Only a maintainer may decide a suggestion");

  const found = await readable(session, account_id, product_id);
  if (!found.ok) return found;
  const product = found.value;
  if (!isAuthorized(session, product, Actions.PutRepository)) {
    return deny(session, "You may not decide suggestions for this product");
  }
  const id = `${account_id}/${product_id}`;
  const s = await suggestionsTable.get(suggestion_id);
  if (!s || s.product_id !== id)
    return notFound(`Suggestion ${suggestion_id} not found`);

  const { status, decision_note } = parsed.data;
  if (s.status === status) return ok(s);
  if (status === "pending") {
    if (s.status === "accepted") {
      if (!s.reconsiderable) {
        return conflict(
          `The ${s.attribute} was changed after this was accepted, so restoring it would overwrite that change. Edit it directly instead.`,
        );
      }
      if (
        !(await suggestionsTable.revert(
          s,
          product,
          session!.account!.account_id,
        ))
      ) {
        return conflict(
          "This suggestion changed while you were deciding. Reload and look again.",
        );
      }
      revalidate(account_id, product_id);
    } else if (s.status === "rejected") {
      if (!(await suggestionsTable.reopen(s)))
        return conflict(
          "This suggestion changed while you were deciding. Reload and look again.",
        );
    } else {
      return conflict("This suggestion is already waiting.");
    }
    return ok((await suggestionsTable.get(suggestion_id))!);
  }
  if (s.status === "accepted" || s.status === "rejected") {
    return conflict(`This suggestion was already ${s.status}.`);
  }
  const by = session!.account!.account_id;

  let applied: boolean;
  if (status === "rejected") {
    applied = await suggestionsTable.reject(s, by, decision_note);
  } else {
    if (s.status === "stale") {
      return conflict(
        "That field has changed since this was suggested. Reject it and ask for a new suggestion.",
      );
    }
    const why = await check(product, s);
    if (why)
      return conflict(
        `${why}, so there is nothing to accept. Reject it instead.`,
      );
    applied = await suggestionsTable.accept(
      s,
      product,
      { actor: by, source: "accepted-suggestion" },
      decision_note,
    );
  }
  const now = await suggestionsTable.get(suggestion_id);
  if (!applied) {
    return conflict(
      now?.status === "stale"
        ? "That field changed while you were deciding. Reload and look again."
        : `This suggestion was ${now?.status ?? "removed"} while you were deciding. Reload and look again.`,
    );
  }
  if (status === "accepted") revalidate(account_id, product_id);
  LOGGER.info("Suggestion decided", {
    operation: "decideSuggestion",
    metadata: { account_id, product_id, suggestion_id, status, by },
  });
  return ok(now!);
}

/**
 * Accepts or rejects several suggestions, each on its own. One already decided
 * is passed over without comment, since it is as the caller wants it; one that
 * went out of date is left waiting and counted, so the caller can say where
 * it went.
 */
export async function decideSuggestions(
  session: UserSession | null,
  account_id: string,
  product_id: string,
  ids: string[],
  status: "accepted" | "rejected",
): Promise<
  OperationResult<{ decided: number; out_of_date: number; failed: number }>
> {
  const first = await readable(session, account_id, product_id);
  if (!first.ok) return first;
  const tally = { decided: 0, out_of_date: 0, failed: 0 };
  for (const id of ids) {
    const s = await suggestionsTable.get(id);
    if (s?.status === "accepted" || s?.status === "rejected") continue;
    if (s?.status === "stale") {
      tally.out_of_date++;
      continue;
    }
    const r = await decideSuggestion(session, account_id, product_id, id, {
      status,
    });
    if (r.ok) tally.decided++;
    else tally.failed++;
  }
  return ok(tally);
}
