import { z } from "zod";
import {
  Actions,
  DataConnection,
  Product,
  ProductWithAccount,
  ProductCreationRequestSchema,
  ProductSchema,
  ProductResponse,
  ProductResponseSchema,
  ProductVisibility,
  RepositoryPermissions,
  resolveMirrorPrefix,
  UserSession,
} from "@/types";
import { canListOnProfile, isAdmin, isAuthorized, isProductDisabled } from "@/lib/api/authz";
import { denyDataConnectionFor } from "@/lib/data-connections";
import { LOGGER } from "@/lib/logging";
import { getProxyCredentials } from "@/lib/actions/proxy-credentials";
import { getStorageClient } from "@/lib/clients/storage";
import { accountUrl, editProductDetailsUrl, productUrl } from "@/lib/urls";
import { revalidatePath } from "next/cache";
import {
  accountsTable,
  dataConnectionsTable,
  membershipsTable,
  productsTable,
  tagsTable,
  isUsable,
  hidePendingTags,
} from "@/lib/clients/database";
import {
  conflict,
  deny,
  forbidden,
  fromZodError,
  invalid,
  notFound,
  ok,
  OperationResult,
  type Page,
  pageSchema,
  PageQuerySchema,
  decodeCursor,
  encodeCursor,
  unauthenticated,
} from "./result";
import { canonTag } from "@/lib/tags/canon";
import { transactAll } from "@/lib/clients/database/base";
import { publicView } from "@/types";
import { planSuggestions } from "./tags";

export const ListProductsQuerySchema = PageQuerySchema.extend({
  q: z
    .string()
    .optional()
    .openapi({ description: "Text the title, description or IDs contain." }),
  tags: z
    .string()
    .optional()
    .openapi({
      description:
        "Comma-separated tags, every one of which a product has. Each is read in the tags' own spelling, so `New Zealand` finds `new-zealand`.",
    }),
  featured: z.enum(["true", "false"]).optional(),
  limit: PageQuerySchema.shape.limit.openapi({
    description: "At most this many, except with `q` or `tags`, whose pages can hold more.",
  }),
});

export const ProductPageSchema = pageSchema("ProductPage", ProductResponseSchema);

const TagsSchema = z.array(z.string()).openapi({
  description:
    "Topics people can filter products by. Each tag must be on Source's list of tags. Tags are lowercase with hyphens between words, and `New Zealand` is read as `new-zealand`.",
});

const SuggestTagsSchema = z.array(z.string()).openapi({
  description:
    "Tags to suggest for Source's list and add to the product in the same save. Each one the list lacks is added awaiting review, which counts toward your 5 suggestions awaiting review. A tag already on the list is just added. Nothing is suggested if the save fails.",
});

export const CreateProductSchema = ProductCreationRequestSchema.omit({
  search_text: true,
}).extend({
  description: ProductSchema.shape.description.default(""),
  data_connection_id: z
    .string({ required_error: "A data connection is required" })
    .min(1, "A data connection is required")
    .openapi({ description: "Where the product's data is stored. Fixed once created." }),
  tags: TagsSchema.optional(),
  suggest_tags: SuggestTagsSchema.optional(),
}).openapi("CreateProduct");

export const UpdateProductSchema = ProductSchema.pick({
  title: true,
  description: true,
  visibility: true,
  disabled: true,
})
  .extend({
    title: ProductSchema.shape.title.trim().min(1, "A title is required"),
    featured: ProductSchema.shape.featured.int().min(0).openapi({
      description:
        "0 for a product that is not featured. A featured product has a higher number, and the highest is listed first. Only an admin may change it. To order featured products, use `PUT /products/featured/order`.",
    }),
    tags: TagsSchema.openapi({
      description:
        "Replaces the product's tags. Each tag must be on Source's list of tags. Tags are lowercase with hyphens between words, and `New Zealand` is read as `new-zealand`. A tag the product already has is kept even if the list has dropped it. Omit the field to leave the tags as they are.",
    }),
    suggest_tags: SuggestTagsSchema.openapi({
      description:
        "Tags to suggest for Source's list and add to the product, on top of `tags` or, without it, the tags the product has. Each one the list lacks is added awaiting review, which counts toward your 5 suggestions awaiting review. Nothing is suggested if the save fails.",
    }),
  })
  .partial()
  .openapi("UpdateProduct");

/**
 * The tags as they are stored, one per spelling, or the error naming those
 * outside the corpus. Each tag is matched by its one spelling (canonTag): to
 * the corpus's entry if there is one, and otherwise to a tag the product
 * already carries, which is kept as it is even if the corpus has since dropped
 * it, so editing some other field isn't blocked by a tag nobody chose today.
 * The corpus includes tags still pending review, so a product can carry the
 * tag it suggested.
 */
async function checkTags(
  tags: string[],
  current: string[] = [],
  // Planned in this save and written just before the product, so the corpus
  // read here doesn't have them yet.
  suggested: string[] = []
): Promise<OperationResult<string[]>> {
  const keys = [...new Set([...tags, ...suggested].map(canonTag).filter(Boolean))];
  if (!keys.length) return ok([]);
  const bySpelling = (list: string[]) => new Map(list.map((t) => [canonTag(t), t]));
  const corpus = bySpelling([
    ...(await tagsTable.listAll()).filter(isUsable).map((tag) => tag.tag_id),
    ...suggested,
  ]);
  const carried = bySpelling(current);
  const unknown = keys.filter((key) => !corpus.has(key) && !carried.has(key));
  return unknown.length
    ? invalid(`Unknown tags: ${unknown.join(", ")}`, "tags")
    : ok(keys.map((key) => corpus.get(key) ?? carried.get(key)!));
}

export const DeleteProductQuerySchema = z.object({
  preserve_data: z.enum(["true", "false"]).default("false").openapi({
    description:
      "Keep the product's objects in storage. Allowed when the storage is read-only or belongs to an account; on Source-managed storage, only an admin may.",
  }),
});

// A cursor is DynamoDB's LastEvaluatedKey, base64url'd so it survives a query
// string unescaped: the key attributes of the table, plus the index's for the
// public listing. One that names other attributes, another partition, or a
// place outside the query (an unfeatured product, when listing featured ones)
// is refused here rather than by DynamoDB.
const accountCursor = (account_id: string) =>
  z.object({ account_id: z.literal(account_id), product_id: z.string() }).strict();
const publicCursor = (featuredOnly: boolean) =>
  z
    .object({
      account_id: z.string(),
      product_id: z.string(),
      visibility: z.literal("public"),
      featured: featuredOnly ? z.number().positive() : z.number(),
    })
    .strict();

/**
 * Whether a caller sees a product's pending tags: those who may edit it do,
 * so a tags list they send back doesn't drop them unseen.
 */
const editsTags = (session: UserSession | null) => (product: Product) =>
  isAuthorized(session, product, Actions.PutRepository);

// ponytail: filtering after the read can leave a page short of `limit`; the
// cursor still moves on correctly.
const page = (
  items: Product[],
  lastEvaluatedKey: unknown
): Page<ProductResponse> => ({
  items,
  next_cursor: encodeCursor(lastEvaluatedKey),
});

/** The refusal when `connection` doesn't allow `visibility`, or null when it does. */
export const refuseVisibility = (
  connection: DataConnection,
  visibility: ProductVisibility,
  field: string
) =>
  connection.allowed_visibilities.includes(visibility)
    ? null
    : invalid(
        `The "${connection.name}" data connection does not allow ${visibility} products`,
        field
      );

/**
 * Drops the cached pages that show a product, and its account's listing of
 * it, whichever adapter changed it.
 */
export function revalidate(account_id: string, product_id?: string) {
  revalidatePath(accountUrl(account_id));
  if (product_id) {
    revalidatePath(productUrl(account_id, product_id));
    revalidatePath(editProductDetailsUrl(account_id, product_id));
  }
}

/**
 * A refusal to act on `product`. A disabled product, deactivated or held by a
 * disabled account, is indistinguishable from a missing one to anyone not
 * allowed to see it.
 */
const refuse = (session: UserSession | null, product: ProductWithAccount, message: string) =>
  isProductDisabled(product) && !isAuthorized(session, product, Actions.GetRepository)
    ? notFound(`Product ${product.account_id}/${product.product_id} not found`)
    : deny(session, message);

/**
 * One page of products: an account's, when `account_id` is given, and
 * otherwise the public ones, searched and filtered by `query`.
 */
export async function listProducts(
  session: UserSession | null,
  query: unknown,
  account_id?: string
): Promise<OperationResult<Page<ProductResponse>>> {
  const parsed = (account_id ? PageQuerySchema : ListProductsQuerySchema).safeParse(query);
  if (!parsed.success) return fromZodError(parsed.error);
  const { cursor, limit } = parsed.data;
  const { q, tags, featured } = parsed.data as z.infer<typeof ListProductsQuerySchema>;
  const featuredOnly = featured === "true";
  const start = cursor
    ? decodeCursor(cursor, account_id ? accountCursor(account_id) : publicCursor(featuredOnly))
    : undefined;
  if (start === null) return invalid("Invalid cursor", "cursor");

  if (account_id) {
    const [account, result] = await Promise.all([
      accountsTable.fetchById(account_id),
      productsTable.listByAccount(account_id, limit, start),
    ]);
    if (!account) return notFound(`Account ${account_id} not found`);
    const shown = publicView(account);
    return ok(
      page(
        await hidePendingTags(
          result.products
            .map((p) => ({ ...p, account: shown }))
            .filter((p) => canListOnProfile(session, p)),
          editsTags(session)
        ),
        result.lastEvaluatedKey
      )
    );
  }

  // In the spelling tags are stored in, so `?tags=New Zealand` finds them.
  const wanted = tags?.split(",").map(canonTag).filter(Boolean) ?? [];
  const result = await productsTable.listPublic(limit, start, {
    search: q,
    tags: wanted.join(",") || undefined,
    featuredOnly,
  });
  const visible = await hidePendingTags(
    (await productsTable.attachAccounts(result.products)).filter((p) =>
      isAuthorized(session, p, Actions.ListRepository)
    ),
    editsTags(session)
  );
  return ok(
    page(
      // Matched again on the tags the caller sees, so filtering by a pending
      // tag doesn't reveal which products carry it.
      visible.filter((p) => wanted.every((t) => p.metadata?.tags?.includes(t))),
      result.lastEvaluatedKey
    )
  );
}

export async function getProduct(
  session: UserSession | null,
  account_id: string,
  product_id: string
): Promise<OperationResult<ProductResponse>> {
  const product = await productsTable.fetchById(account_id, product_id);
  if (!product) return notFound(`Product ${account_id}/${product_id} not found`);
  if (!isAuthorized(session, product, Actions.GetRepository)) {
    // Tells a token that didn't resolve to a session (see the
    // authenticateWithOidcToken warnings) from a session that may not read.
    LOGGER.warn("Product read authorization denied", {
      operation: "getProduct",
      metadata: {
        hasSession: !!session,
        sessionAccountId: session?.account?.account_id,
        productAccountId: account_id,
        productId: product_id,
        visibility: product.visibility,
      },
    });
    return refuse(session, product, "You may not view this product");
  }
  const [visible] = await hidePendingTags([product], editsTags(session));
  return ok(visible);
}

/**
 * Creates a product backed by a data connection, which fixes where its data
 * lives for good.
 */
export async function createProduct(
  session: UserSession | null,
  input: unknown
): Promise<OperationResult<Product>> {
  if (!session) return unauthenticated();
  const parsed = CreateProductSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const {
    data_connection_id,
    tags: requestedTags = [],
    suggest_tags: toSuggest = [],
    ...request
  } = parsed.data;
  const { account_id, product_id } = request;

  // Before any lookup, so a caller who may not create products here learns
  // nothing about which connections exist or what they allow.
  if (
    !isAuthorized(session, { account_id, product_id } as Product, Actions.CreateRepository)
  ) {
    return forbidden("You may not create products for this account");
  }
  const [account, existing, connection] = await Promise.all([
    accountsTable.fetchById(account_id),
    productsTable.fetchById(account_id, product_id),
    dataConnectionsTable.fetchById(data_connection_id),
  ]);
  if (!account) return notFound(`Account ${account_id} not found`);
  if (account.disabled) return forbidden("This account is disabled and takes no new products");
  // ponytail: check-then-put, so two simultaneous creates can still race;
  // a conditional put in productsTable.create closes it if that ever matters.
  if (existing) return conflict(`Product ${account_id}/${product_id} already exists`);
  if (!connection) {
    return invalid("Selected data connection was not found", "data_connection_id");
  }
  switch (denyDataConnectionFor(session, connection, account_id)) {
    case "not-usable":
      return forbidden("You are not permitted to use the selected data connection");
    case "wrong-account":
      return invalid(
        "Selected data connection is not available for this account",
        "data_connection_id"
      );
  }
  const refused = refuseVisibility(connection, request.visibility, "visibility");
  if (refused) return refused;
  const plan = await planSuggestions(session, toSuggest, "suggest_tags");
  if (!plan.ok) return plan;
  const tags = await checkTags(requestedTags, [], plan.value.tags);
  if (!tags.ok) return tags;
  // Every check has passed, so the suggestions land with the product.
  await plan.value.write();

  const now = new Date().toISOString();
  const product: Product = {
    ...request,
    created_at: now,
    updated_at: now,
    disabled: false,
    featured: 0,
    metadata: {
      tags: tags.value,
      primary_mirror: data_connection_id,
      mirrors: {
        [data_connection_id]: {
          connection_id: data_connection_id,
          prefix: resolveMirrorPrefix(connection.prefix_template, account_id, product_id),
          is_primary: true,
        },
      },
    },
  };
  await productsTable.create(product);
  revalidate(account_id);
  return ok(product);
}

export async function updateProduct(
  session: UserSession | null,
  account_id: string,
  product_id: string,
  input: unknown
): Promise<OperationResult<ProductResponse>> {
  if (!session) return unauthenticated();
  // DynamoDB rejects an empty key outright.
  const product =
    account_id && product_id && (await productsTable.fetchById(account_id, product_id));
  if (!product) return notFound(`Product ${account_id}/${product_id} not found`);
  // Reactivating a deactivated product is admin-only: PutRepository refuses
  // everyone else on a deactivated product.
  if (!isAuthorized(session, product, Actions.PutRepository)) {
    return refuse(session, product, "You may not edit this product");
  }
  const parsed = UpdateProductSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const { featured } = parsed.data;
  if (featured !== undefined && featured !== product.featured && !isAdmin(session)) {
    return deny(session, "Only an admin may feature a product");
  }

  const { tags: requestedTags, suggest_tags: toSuggest = [], ...fields } = parsed.data;
  // Zod keeps a key given as undefined, which would blank the stored value.
  const changes: Partial<Product> = Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined)
  );
  let writeSuggestions = async () => {};
  if (requestedTags || toSuggest.length) {
    const plan = await planSuggestions(session, toSuggest, "suggest_tags");
    if (!plan.ok) return plan;
    const current = product.metadata?.tags ?? [];
    const tags = await checkTags(requestedTags ?? current, current, plan.value.tags);
    if (!tags.ok) return tags;
    changes.metadata = { ...product.metadata, tags: tags.value };
    writeSuggestions = async () => void (await plan.value.write());
  }
  // The product is served from its primary mirror, so the allowed visibilities
  // come from that mirror's connection. Without it there's no knowing what's
  // allowed, so the visibility stays as it is.
  const { visibility } = parsed.data;
  if (visibility && visibility !== product.visibility) {
    // The primary is a key into `mirrors`, which on older products isn't the
    // connection's ID.
    const { mirrors, primary_mirror } = product.metadata ?? {};
    const id = mirrors?.[primary_mirror]?.connection_id;
    const connection = id ? await dataConnectionsTable.fetchById(id) : null;
    if (!connection) {
      return invalid(
        "This product's data connection could not be found, so its visibility cannot be changed",
        "visibility"
      );
    }
    const refused = refuseVisibility(connection, visibility, "visibility");
    if (refused) return refused;
  }

  // Every check has passed, so the suggestions land with the product.
  await writeSuggestions();
  const updated = {
    // The row as written, with the account it doesn't store.
    ...(await productsTable.update({ ...product, ...changes })),
    account: product.account,
  };
  revalidate(account_id, product_id);
  LOGGER.info("Product updated", {
    operation: "updateProduct",
    metadata: {
      account_id,
      product_id,
      by: session.account?.account_id,
      ...fields,
      ...(changes.metadata && { tags: changes.metadata.tags, suggested: toSuggest }),
    },
  });
  return ok(updated);
}

const ProductKeySchema = z.object({ account_id: z.string().min(1), product_id: z.string().min(1) });

export const FeaturedOrderSchema = z
  .object({
    items: z.array(ProductKeySchema).openapi({
      description:
        "Every product to feature, first to last. A featured product left out stops being featured.",
    }),
  })
  .openapi("FeaturedOrder");

export const FeaturedProductsSchema = z
  .object({ items: z.array(ProductResponseSchema) })
  .openapi("FeaturedProducts");

const productKey = (p: { account_id: string; product_id: string }) =>
  `${p.account_id}/${p.product_id}`;

/** Every featured product, whatever its visibility, first to last. Admins only. */
export async function listFeatured(
  session: UserSession | null
): Promise<OperationResult<{ items: ProductWithAccount[] }>> {
  if (!isAdmin(session)) return deny(session, "Only an admin may see every featured product");
  return ok({ items: await productsTable.attachAccounts(await productsTable.listFeatured()) });
}

/**
 * Replaces the featured products and their order. The first gets the highest
 * `featured`, down to 1 for the last, and a product left out goes back to 0,
 * so the order has no ties. Only values that change are written. Admins only.
 *
 * ponytail: past 100 changes the writes span transactions, so a save that
 * stops part way leaves a partial order; saving again finishes it.
 */
export async function orderFeatured(
  session: UserSession | null,
  input: unknown
): Promise<OperationResult<{ items: ProductWithAccount[] }>> {
  if (!isAdmin(session)) return deny(session, "Only an admin may order featured products");
  const parsed = FeaturedOrderSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const keys = parsed.data.items;
  if (new Set(keys.map(productKey)).size !== keys.length) {
    return invalid("A product is listed more than once", "items");
  }

  const current = new Map((await productsTable.listFeatured()).map((p) => [productKey(p), p]));
  const products = await Promise.all(
    keys.map(
      async (k) => current.get(productKey(k)) ?? productsTable.fetchById(k.account_id, k.product_id)
    )
  );
  const missing = keys.filter((_, i) => !products[i]);
  if (missing.length) {
    return invalid(`Not found: ${missing.map(productKey).join(", ")}`, "items");
  }

  const ordered = products.map((p, i) => ({ ...p!, featured: keys.length - i }));
  const listed = new Set(keys.map(productKey));
  const items = [
    ...ordered
      .filter((p) => current.get(productKey(p))?.featured !== p.featured)
      .map((p) => productsTable.featuredItem(p.account_id, p.product_id, p.featured)),
    ...[...current.values()]
      .filter((p) => !listed.has(productKey(p)))
      .map((p) => productsTable.featuredItem(p.account_id, p.product_id, 0)),
  ];
  if ((await transactAll(productsTable, items)) !== undefined) {
    return conflict("A product changed or was deleted while saving. Reload and save again.");
  }
  if (items.length) {
    revalidatePath("/");
    revalidatePath("/products");
    LOGGER.info("Featured products ordered", {
      operation: "orderFeatured",
      metadata: { by: session!.account?.account_id, items: keys.map(productKey) },
    });
  }
  return ok({ items: await productsTable.attachAccounts(ordered) });
}

/**
 * Deletes a product, its memberships and, unless asked to keep them, its
 * objects. The objects are deleted through the data proxy with the caller's
 * own credentials, so the proxy enforces per-object authorization.
 */
export async function deleteProduct(
  session: UserSession | null,
  account_id: string,
  product_id: string,
  query: unknown
): Promise<OperationResult<ProductResponse>> {
  if (!session) return unauthenticated();
  // DynamoDB rejects an empty key outright.
  const product =
    account_id && product_id && (await productsTable.fetchById(account_id, product_id));
  if (!product) return notFound(`Product ${account_id}/${product_id} not found`);
  if (!isAuthorized(session, product, Actions.DeleteRepository)) {
    return refuse(session, product, "You may not delete this product");
  }
  const parsed = DeleteProductQuerySchema.safeParse(query);
  if (!parsed.success) return fromZodError(parsed.error);
  const preserveData = parsed.data.preserve_data === "true";

  const mirror = product.metadata?.mirrors?.[product.metadata.primary_mirror];
  const connection = mirror
    ? await dataConnectionsTable.fetchById(mirror.connection_id)
    : undefined;
  // A read-only connection's data is never ours to delete, and an account's
  // own connection is its business; on Source-managed storage only an admin
  // may leave objects behind, so the platform doesn't collect orphans.
  if (preserveData && !connection?.read_only && !connection?.owner && !isAdmin(session)) {
    return forbidden("You are not permitted to keep this product's data when deleting it.");
  }

  // The proxy addresses every backend as bucket=account_id, key=product_id/….
  // The credentials are minted for this session's identity rather than read
  // from the cookie cache, which belongs to whoever's browser sent the
  // request, not necessarily to the bearer token it carries.
  if (!preserveData && connection && !connection.read_only) {
    if (!session.identity_id) {
      return forbidden("Only a person can delete a product's stored objects.");
    }
    const storage = await getStorageClient(await getProxyCredentials(session.identity_id));
    await storage.deleteByPrefix(account_id, `${product_id}/`);
  }
  await membershipsTable.deleteByProduct(account_id, product_id);
  await productsTable.delete(account_id, product_id);
  revalidate(account_id, product_id);

  LOGGER.info("Product deleted", {
    operation: "deleteProduct",
    metadata: { account_id, product_id, by: session.account?.account_id, preserveData },
  });
  return ok(product);
}

/**
 * What the caller may do with a product's data: `read`, `write` or both. A
 * caller who may read none of it is refused as `getProduct` refuses them, so
 * this reveals no more about a product than viewing it does.
 */
export async function getProductPermissions(
  session: UserSession | null,
  account_id: string,
  product_id: string
): Promise<OperationResult<RepositoryPermissions[]>> {
  const product = await productsTable.fetchById(account_id, product_id);
  if (!product) return notFound(`Product ${account_id}/${product_id} not found`);
  if (!isAuthorized(session, product, Actions.ReadRepositoryData)) {
    return refuse(session, product, "You may not read this product's data");
  }
  const permissions: RepositoryPermissions[] = [];
  if (isAuthorized(session, product, Actions.WriteRepositoryData)) {
    permissions.push(RepositoryPermissions.Write);
  }
  permissions.push(RepositoryPermissions.Read);
  return ok(permissions);
}
