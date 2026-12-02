import { z } from "zod";
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { Actions, type UserSession } from "@/types";
import { isAuthorized } from "@/lib/api/authz";
import { observationsTable, productEventsTable, productsTable, suggestionsTable } from "@/lib/clients/database";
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

const KINDS = ["edit", "suggestion", "observation"] as const;

export const HistoryEntrySchema = z
  .object({
    kind: z.enum(KINDS).openapi({
      description:
        "`edit` is a change a person or a migration made, `suggestion` an accepted suggestion, and `observation` a new value that a source saw in the product's data.",
    }),
    at: z.string().datetime().openapi({ description: "When it was made, or for an observation, when the source saw it." }),
    actor: z.string().openapi({
      description: "Who made it: an account ID, or `pipeline:github:<repository>`. For a suggestion, who accepted it.",
    }),
    field: z.string().openapi({ description: "The attribute that changed, or the observation key.", example: "title" }),
    old_value: z.unknown().nullable().openapi({ description: "The value before, or null if there was none." }),
    new_value: z.unknown().nullable().openapi({ description: "The value after, or null if there is none." }),
    source: z.string().openapi({
      description:
        "For an edit, `user` or `migration`. For a suggestion, `accepted-suggestion`. For an observation, what measured it.",
    }),
    suggested_by: z.string().nullable().openapi({ description: "Who proposed an accepted suggestion; null for the rest." }),
    coverage: z.enum(["complete", "sampled", "estimate"]).nullable().openapi({
      description: "For an observation, whether the source looked at everything, a sample, or guessed; null for the rest.",
    }),
  })
  .openapi("HistoryEntry");

export type HistoryEntry = z.infer<typeof HistoryEntrySchema>;

export const ListHistoryQuerySchema = PageQuerySchema.extend({
  kind: z.enum(KINDS).optional().openapi({ description: "Only entries of this kind." }),
});

const cursor = z.object({ before: z.string().datetime() });

/**
 * Everything that changed about a product, newest first: edits, accepted
 * suggestions, and observations that moved a value. One entry per field.
 * Only people who may edit the product see it. A page ends after the last
 * entry of the moment it reaches, so the entries of one moment are never split.
 */
export async function listProductHistory(
  session: UserSession | null,
  account_id: string,
  product_id: string,
  query: unknown
): Promise<OperationResult<Page<HistoryEntry>>> {
  const parsed = ListHistoryQuerySchema.safeParse(query);
  if (!parsed.success) return fromZodError(parsed.error);
  const start = parsed.data.cursor ? decodeCursor(parsed.data.cursor, cursor) : undefined;
  if (start === null) return invalid("Invalid cursor", "cursor");

  const product = await productsTable.fetchById(account_id, product_id);
  if (!product) return notFound(`Product ${account_id}/${product_id} not found`);
  if (!isAuthorized(session, product, Actions.PutRepository)) {
    return deny(session, "You may not view this product's history");
  }

  const { limit, kind } = parsed.data;
  const id = `${account_id}/${product_id}`;
  const before = start ? String(start.before) : undefined;
  const [events, changes] = await Promise.all([
    kind === "observation" ? [] : productEventsTable.since(id, { limit: limit + 1, before, accepted: kind && kind === "suggestion" }),
    kind === "edit" || kind === "suggestion" ? [] : observationsTable.changes(id, { limit: limit + 1, before }),
  ]);

  const proposers = new Map<string, string>(
    (
      await Promise.all([...new Set(events.flatMap((e) => (e.suggestion_id ? [e.suggestion_id] : [])))].map((s) => suggestionsTable.get(s)))
    )
      .filter((s) => s !== null)
      .map((s) => [s.id, s.created_by])
  );
  const entries: HistoryEntry[] = [
    ...events.map((e): HistoryEntry => ({
      kind: e.source === "accepted-suggestion" ? "suggestion" : "edit",
      at: e.at,
      actor: e.actor,
      field: e.attribute,
      old_value: e.old_value === null ? null : JSON.parse(e.old_value),
      new_value: e.new_value === null ? null : JSON.parse(e.new_value),
      source: e.source,
      suggested_by: e.suggestion_id ? (proposers.get(e.suggestion_id) ?? null) : null,
      coverage: null,
    })),
    ...changes.map((o): HistoryEntry => ({
      kind: "observation",
      at: o.observed_at,
      actor: o.created_by,
      field: o.key,
      old_value: o.previous,
      new_value: o.value,
      source: o.source,
      suggested_by: null,
      coverage: o.coverage,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  // Each source was asked for one more than a page, so a full one may have more.
  const edge = entries[Math.min(limit, entries.length) - 1]?.at;
  const items = edge ? entries.filter((e, i) => i < limit || e.at === edge) : [];
  const more = events.length > limit || changes.length > limit || entries.some((e) => e.at < edge!);
  return ok({ items, next_cursor: more && edge ? encodeCursor({ before: edge }) : null });
}
