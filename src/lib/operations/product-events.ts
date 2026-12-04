import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { Actions, type UserSession } from "@/types";
import { isAuthorized } from "@/lib/api/authz";
import { productEventsTable, productsTable } from "@/lib/clients/database";
import {
  decodeCursor,
  deny,
  encodeCursor,
  fromZodError,
  invalid,
  notFound,
  ok,
  PageQuerySchema,
  type OperationResult,
  type Page,
} from "./result";

extendZodWithOpenApi(z);

export const ProductEventSchema = z
  .object({
    id: z.number().int(),
    actor: z.string().openapi({
      description: "Who made the change: an account ID, or `pipeline:github:<repository>`.",
      example: "kerner-lab",
    }),
    attribute: z.string().openapi({ example: "title" }),
    old_value: z.unknown().nullable().openapi({ description: "The value before, or null if it had none." }),
    new_value: z.unknown().nullable().openapi({ description: "The value after, or null if it has none." }),
    source: z.enum(["user", "accepted-suggestion", "migration"]),
    suggestion_id: z.string().nullable().openapi({
      description: "The suggestion this change came from, when `source` is `accepted-suggestion`.",
    }),
    at: z.string().datetime(),
  })
  .openapi("ProductEvent");

export type ProductEventResponse = z.infer<typeof ProductEventSchema>;

const cursor = z.object({ before: z.number().int().positive() });

/** A product's history, newest first. Only people who may edit the product see it. */
export async function listProductEvents(
  session: UserSession | null,
  account_id: string,
  product_id: string,
  query: unknown
): Promise<OperationResult<Page<ProductEventResponse>>> {
  const parsed = PageQuerySchema.safeParse(query);
  if (!parsed.success) return fromZodError(parsed.error);
  const start = parsed.data.cursor ? decodeCursor(parsed.data.cursor, cursor) : undefined;
  if (start === null) return invalid("Invalid cursor", "cursor");

  const product = await productsTable.fetchById(account_id, product_id);
  if (!product) return notFound(`Product ${account_id}/${product_id} not found`);
  if (!isAuthorized(session, product, Actions.PutRepository)) {
    return deny(session, "You may not view this product's history");
  }
  const { limit } = parsed.data;
  const rows = await productEventsTable.list(
    `${account_id}/${product_id}`,
    limit + 1,
    start ? Number(start.before) : undefined
  );
  const items = rows.slice(0, limit).map(({ product_id: _, old_value, new_value, ...e }) => ({
    ...e,
    old_value: old_value === null ? null : JSON.parse(old_value),
    new_value: new_value === null ? null : JSON.parse(new_value),
  }));
  return ok({
    items,
    next_cursor: rows.length > limit ? encodeCursor({ before: items[items.length - 1].id }) : null,
  });
}
