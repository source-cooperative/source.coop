import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { CATALOG_URL, parseCatalogLine } from "@/lib/catalog";
import { edgeCached } from "@/lib/edge-cache";

// One product's stats-only catalog entry, for the product page's object-types
// card. The page needs a single record, so this reads the upstream file as a
// stream and stops at the first line that matches rather than parsing all of
// it. Cached at the edge per product, like the bulk route beside it.
export const dynamic = "force-dynamic";

const CACHE = "public, s-maxage=3600, stale-while-revalidate=86400";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ account_id: string; product_id: string }> },
) {
  const { account_id, product_id } = await params;
  return edgeCached(request, () => findEntry(account_id, product_id));
}

async function findEntry(account_id: string, product_id: string) {
  const response = await fetch(CATALOG_URL, { cache: "no-store" });
  if (!response.ok || !response.body) {
    return NextResponse.json(
      { error: `Catalog upstream returned ${response.status}` },
      {
        status: StatusCodes.BAD_GATEWAY,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  const find = (line: string) => {
    const entry = parseCatalogLine(line);
    return entry?.account_id === account_id && entry.product_id === product_id
      ? entry
      : undefined;
  };
  for (;;) {
    const { done, value } = await reader.read();
    pending += decoder.decode(value, { stream: !done });
    const lines = pending.split(/\r?\n/);
    // The last piece may be half a line unless the stream has ended.
    pending = done ? "" : lines.pop()!;
    for (const line of lines) {
      const entry = find(line);
      if (entry) {
        await reader.cancel();
        return NextResponse.json(entry, {
          headers: { "Cache-Control": CACHE },
        });
      }
    }
    if (done) break;
  }
  return NextResponse.json(
    { error: "No catalog entry for this product" },
    { status: StatusCodes.NOT_FOUND, headers: { "Cache-Control": CACHE } },
  );
}
