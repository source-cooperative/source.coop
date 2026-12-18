import { CatalogEntrySchema, type CatalogEntry } from "@/types/catalog";

/** The full metadata catalog: STAC records, several MB. Read server-side only. */
export const CATALOG_URL =
  "https://data.source.coop/source/metadata-catalog/catalog.jsonl";

/** The app's cached, stats-only copy of the catalog (src/app/api/catalog). */
export const CATALOG_API = "/api/catalog";

const productKey = (entry: CatalogEntry) =>
  `${entry.account_id}/${entry.product_id}`;

/** One line of the catalog file as an entry, or undefined if it is not a valid one. */
export function parseCatalogLine(line: string): CatalogEntry | undefined {
  if (!line.trim()) return undefined;
  try {
    const result = CatalogEntrySchema.safeParse(JSON.parse(line));
    if (!result.success) return undefined;
    const entry = result.data;
    if (entry.id !== undefined && entry.id !== productKey(entry))
      return undefined;
    return entry;
  } catch {
    return undefined;
  }
}

export function parseCatalog(text: string): Map<string, CatalogEntry> {
  const entries = new Map<string, CatalogEntry>();
  for (const line of text.split(/\r?\n/)) {
    const entry = parseCatalogLine(line);
    if (entry) entries.set(productKey(entry), entry);
  }
  return entries;
}

let catalogRequest: Promise<Map<string, CatalogEntry>> | undefined;
let loadedCatalog: Map<string, CatalogEntry> | undefined;

/**
 * The catalog if it has already loaded. Components that remount on every
 * navigation (the product layout re-renders per path) start from this so they
 * don't blank for a frame while the cached promise resolves.
 */
export function peekCatalog() {
  return loadedCatalog;
}

export function loadCatalog(): Promise<Map<string, CatalogEntry>> {
  if (!catalogRequest) {
    catalogRequest = fetch(CATALOG_API)
      .then(async (response) => {
        if (!response.ok)
          throw new Error(`Catalog request: ${response.status}`);
        const entries: CatalogEntry[] = await response.json();
        return (loadedCatalog = new Map(
          entries.map((e) => [productKey(e), e]),
        ));
      })
      .catch((error: unknown) => {
        catalogRequest = undefined;
        throw error;
      });
  }
  return catalogRequest;
}

const productRequests = new Map<string, Promise<CatalogEntry | null>>();

/**
 * One product's catalog entry, or null when it has none or the request fails.
 * The promise is cached per product so ProductCatalogSummary's `read()` gets
 * the same one on every render, as suspending requires; a failure is
 * forgotten so the next visit retries.
 */
export function loadProductCatalogEntry(
  accountId: string,
  productId: string,
): Promise<CatalogEntry | null> {
  const key = `${accountId}/${productId}`;
  let request = productRequests.get(key);
  if (!request) {
    request = fetch(
      `${CATALOG_API}/${encodeURIComponent(accountId)}/${encodeURIComponent(productId)}`,
    )
      .then(async (response) => {
        if (response.status === 404) return null;
        if (!response.ok)
          throw new Error(`Catalog request: ${response.status}`);
        return (await response.json()) as CatalogEntry;
      })
      .catch(() => {
        productRequests.delete(key);
        return null;
      });
    productRequests.set(key, request);
  }
  return request;
}
