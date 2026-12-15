import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Card, Text } from "@radix-ui/themes";
import { SectionHeader } from "@/components/core";
import { ProductVisibility, type Product } from "@/types";
import { ProductMetaCard } from "./ProductMetaCard";
import { ProductPageColumns } from "./ProductPageColumns";

const product = {
  account_id: "miskatonic",
  product_id: "abyssal-acoustics",
  title: "Abyssal Acoustics",
  created_at: "2026-03-12T00:00:00Z",
  updated_at: "2026-06-01T09:00:00Z",
  visibility: ProductVisibility.Restricted,
  metadata: { mirrors: {}, primary_mirror: "" },
  disabled: false,
  featured: 0,
  account: { account_id: "miskatonic", name: "Miskatonic University", type: "organization" },
} as unknown as Product;

const main = (
  <Card style={{ flexGrow: 1 }}>
    <SectionHeader title="Contents">
      <Text as="p" color="gray">
        The objects in the product are listed here.
      </Text>
    </SectionHeader>
  </Card>
);

const aside = <ProductMetaCard product={product} />;

/**
 * The two columns of a product page: the summary and contents on the left, the
 * Details and Analytics cards on the right.
 *
 * From the `md` breakpoint they sit side by side, the left taking two of three
 * columns. Below it they stack into one column, and every card runs the full
 * width of the page.
 *
 * The Contents card grows to the height of the right column, so its bottom
 * edge lines up with the last card there and the README below starts on one
 * line across the page.
 */
const meta = {
  title: "Features/Product page/ProductPageColumns",
  component: ProductPageColumns,
  parameters: { layout: "padded" },
  args: { main, aside },
} satisfies Meta<typeof ProductPageColumns>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Side by side at desktop width. The Contents card is taller than its single
 * line of content because the Details card beside it is.
 */
export const Desktop: Story = {};

/**
 * Stacked on a phone. The Details card ends at the same right edge as the
 * Contents card above it, rather than short of it.
 */
export const Mobile: Story = {
  globals: { viewport: { value: "mobile1", isRotated: false } },
};
