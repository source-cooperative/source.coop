import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { Actions, type ProductWithAccount, type UserSession } from "@/types";
import { isAuthorized } from "@/lib/api/authz";
import { observationsTable, productsTable } from "@/lib/clients/database";
import { LOGGER } from "@/lib/logging";
import {
  decodeCursor,
  deny,
  encodeCursor,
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

/** The largest value one observation may carry, as JSON. */
const MAX_VALUE_CHARS = 100_000;
/** How far ahead of now an observation may claim to have been made, for clocks that differ. */
const CLOCK_SKEW_MS = 5 * 60_000;

const key = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,63}$/, "A key is lowercase letters, digits and underscores, starting with a letter")
  .openapi({ example: "object_count" });

export const ObservationSchema = z
  .object({
    id: z.number().int(),
    key,
    value: z.unknown().openapi({ description: "Any JSON value." }),
    source: z.string().openapi({ description: "What measured it.", example: "s3-inventory" }),
    scope: z.string().openapi({
      description: "The prefix the value covers. Empty for the whole product.",
    }),
    coverage: z.enum(["complete", "sampled", "estimate"]).openapi({
      description: "Whether the source looked at everything it describes, a sample of it, or guessed.",
    }),
    evidence: z.string().nullable().openapi({
      description: "How to check it: a snapshot ID, a sample size, a query.",
    }),
    observed_at: z.string().datetime().openapi({ description: "When the source saw it." }),
    created_by: z.string().openapi({ description: "An account ID, or `pipeline:github:<repository>`." }),
  })
  .openapi("Observation");

export type ObservationResponse = z.infer<typeof ObservationSchema>;

export const CreateObservationSchema = z
  .object({
    key,
    value: z.unknown().refine((v) => v !== undefined, "A value is required"),
    source: z.string().trim().min(1, "A source is required").max(64),
    scope: z.string().max(512).default(""),
    coverage: ObservationSchema.shape.coverage,
    evidence: z.string().trim().max(2000).optional(),
    observed_at: z.string().datetime().optional().openapi({
      description: "When the source saw it. Defaults to now.",
    }),
  })
  .openapi("CreateObservation");

export const ListObservationsQuerySchema = PageQuerySchema.extend({
  key: key.optional().openapi({
    description: "Only this key, with every observation of it instead of the latest.",
  }),
});

const cursor = z.object({ before: z.number().int().positive() });

const actorOf = (session: UserSession | null) =>
  session?.pipeline?.actor ?? session?.account?.account_id ?? null;

/** The product, when `session` may read it. */
async function readable(
  session: UserSession | null,
  account_id: string,
  product_id: string
): Promise<OperationResult<ProductWithAccount>> {
  const product = await productsTable.fetchById(account_id, product_id);
  if (!product) return notFound(`Product ${account_id}/${product_id} not found`);
  const allowed = session?.pipeline ? !product.disabled : isAuthorized(session, product, Actions.GetRepository);
  return allowed ? ok(product) : deny(session, "You may not view this product");
}

/**
 * Records what a source saw in a product's data. Observations are facts, not
 * proposals, so they need no approval: the catalog pipeline, and people who
 * may edit the product, record them. Recording the same observation again
 * returns the one already there, so a run that is retried records it once.
 */
export async function createObservation(
  session: UserSession | null,
  account_id: string,
  product_id: string,
  input: unknown
): Promise<OperationResult<{ observation: ObservationResponse; created: boolean }>> {
  const created_by = actorOf(session);
  if (!created_by) return unauthenticated();
  const parsed = CreateObservationSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const { observed_at: given, evidence, ...rest } = parsed.data;
  // One spelling of the instant, so the same moment written two ways is one
  // observation, and "latest" (a string comparison in SQL) orders by time.
  const observed_at = new Date(given ?? Date.now()).toISOString();
  if (Date.parse(observed_at) > Date.now() + CLOCK_SKEW_MS) {
    return invalid("An observation cannot be from the future", "observed_at");
  }
  if (JSON.stringify(rest.value).length > MAX_VALUE_CHARS) {
    return invalid(`A value may be at most ${MAX_VALUE_CHARS} characters of JSON`, "value");
  }

  const found = await readable(session, account_id, product_id);
  if (!found.ok) return found;
  if (!session!.pipeline && !isAuthorized(session, found.value, Actions.PutRepository)) {
    return deny(session, "You may not record observations for this product");
  }
  const result = await observationsTable.record({
    ...rest,
    product_id: `${account_id}/${product_id}`,
    account_id,
    evidence: evidence ?? null,
    observed_at,
    created_by,
  });
  if (result.created) {
    LOGGER.info("Observation recorded", {
      operation: "createObservation",
      metadata: { account_id, product_id, key: rest.key, source: rest.source, created_by },
    });
  }
  return ok(result);
}

/**
 * What is known about a product's data: the latest observation of each key, or
 * with `key`, every observation of it. Anyone who may read the product may.
 */
export async function listObservations(
  session: UserSession | null,
  account_id: string,
  product_id: string,
  query: unknown
): Promise<OperationResult<Page<ObservationResponse>>> {
  const parsed = ListObservationsQuerySchema.safeParse(query);
  if (!parsed.success) return fromZodError(parsed.error);
  const start = parsed.data.cursor ? decodeCursor(parsed.data.cursor, cursor) : undefined;
  if (start === null) return invalid("Invalid cursor", "cursor");

  const found = await readable(session, account_id, product_id);
  if (!found.ok) return found;
  const { items, last } = await observationsTable.list(`${account_id}/${product_id}`, {
    key: parsed.data.key,
    limit: parsed.data.limit,
    before: start ? Number(start.before) : undefined,
  });
  return ok({ items, next_cursor: last ? encodeCursor({ before: last }) : null });
}
