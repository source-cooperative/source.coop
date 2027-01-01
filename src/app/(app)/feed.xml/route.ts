import { productsTable } from "@/lib/clients/database";
import { LOGGER } from "@/lib";
import { isProductDisabled } from "@/lib/api/authz";

// Titles and descriptions are whatever a publisher typed, so they go in as text:
// a bare `&` or `<` makes the whole feed invalid.
const XML_ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};
const escapeXml = (text: string) =>
  text
    // Control characters XML 1.0 has no way to write.
    .replace(/[^\P{Cc}\t\n\r]/gu, "")
    .replace(/[&<>"']/g, (c) => XML_ENTITIES[c]);

export async function GET() {
  try {
    // Fetch products for the feed
    const { products: productsWithoutAccounts } =
      await productsTable.listPublic();
    const products = (
      await productsTable.attachAccounts(productsWithoutAccounts)
    ).filter((product) => !isProductDisabled(product));

    // Generate RSS feed
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Source.coop Products</title>
    <link>https://source.coop</link>
    <description>Latest products on Source.coop</description>
    <language>en-us</language>
    ${products
      .map(
        (product) => `
      <item>
        <title>${escapeXml(product.title)}</title>
        <description>${escapeXml(product.description || "")}</description>
        <link>https://source.coop/${product.account_id}/${
          product.product_id
        }</link>
        <guid>https://source.coop/${product.account_id}/${
          product.product_id
        }</guid>
        <pubDate>${new Date(product.created_at).toUTCString()}</pubDate>
      </item>
    `
      )
      .join("")}
  </channel>
</rss>`;

    // Return feed with proper content type
    return new Response(xml, {
      headers: {
        "Content-Type": "application/xml",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (error) {
    LOGGER.error("Error generating feed", {
      operation: "feed.xml.GET",
      context: "feed generation",
      error: error,
    });
    return new Response("Error generating feed", { status: 500 });
  }
}
