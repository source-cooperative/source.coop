import { Metadata } from "next";
import { Box } from "@radix-ui/themes";
import { FormTitle } from "@/components/core";
import { FeaturedProductsOrder } from "@/components/features/admin/FeaturedProductsOrder";
import { getPageSession } from "@/lib/api/utils";
import { listFeatured } from "@/lib/operations/products";

export const metadata: Metadata = { title: "Admin — Featured products" };

// Access is gated by the /admin layout.
export default async function AdminFeaturedPage() {
  const featured = await listFeatured(await getPageSession());
  if (!featured.ok) throw new Error(featured.message);
  return (
    <Box>
      <FormTitle
        title="Featured products"
        description="In the order they come first in the product list. The home page picks four at random from the first 20."
      />
      <FeaturedProductsOrder products={featured.value.items} />
    </Box>
  );
}
