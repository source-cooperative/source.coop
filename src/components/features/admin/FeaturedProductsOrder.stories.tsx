import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, mocked, userEvent, within } from "storybook/test";
import type { ProductWithAccount } from "@/types";
import { storyAccounts } from "@/components/core/story-accounts";
import { searchProductsToFeature } from "@/lib/actions/products";
import { FeaturedProductsOrder } from "./FeaturedProductsOrder";

/**
 * Orders the featured products, on the admin Featured Products page. The
 * first comes first in the product list, and the home page picks four at
 * random from the first 20. Saving numbers the list from the top, and a
 * product removed from it stops being featured. A product that isn't public
 * can be featured but is never listed, so it carries a badge.
 *
 * `saveFeaturedOrder` and `searchProductsToFeature` are `fn()` stubs, so
 * saving changes nothing stored.
 */
const meta = {
  title: "Features/Admin/FeaturedProductsOrder",
  component: FeaturedProductsOrder,
  parameters: { layout: "padded" },
} satisfies Meta<typeof FeaturedProductsOrder>;

export default meta;
type Story = StoryObj<typeof meta>;

const product = (account_id: string, product_id: string, title: string, visibility = "public") =>
  ({
    account_id,
    product_id,
    title,
    visibility,
    featured: 1,
    account: storyAccounts[account_id],
  }) as unknown as ProductWithAccount;

const featured = [
  product("fiboa", "field-boundaries", "Field boundaries"),
  product("polar-lab", "sea-ice-extent", "Sea ice extent"),
  product("miskatonic", "abyssal-acoustics", "Abyssal acoustics", "restricted"),
  product("ftw", "fields-of-the-world", "Fields of The World"),
];

/** Four featured products, one of them restricted and so never listed. */
export const Default: Story = { args: { products: featured } };

/** Nothing featured yet. */
export const Empty: Story = { args: { products: [] } };

/** Moving a product down leaves the order unsaved until Save order. */
export const Reordered: Story = {
  args: Default.args,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Move Field boundaries down" }));
    await expect(canvas.getByText("Unsaved changes")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Save order" })).toBeEnabled();
  },
};

/** Searching offers products that aren't on the list yet, to add at the bottom. */
export const Adding: Story = {
  args: Default.args,
  beforeEach: () => {
    mocked(searchProductsToFeature).mockResolvedValue([
      product("polar-lab", "sea-ice-extent", "Sea ice extent"),
      product("polar-lab", "permafrost", "Permafrost temperature"),
    ]);
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText("Add a product"), "polar");
    await userEvent.click(await canvas.findByRole("button", { name: "Add Permafrost temperature" }));
    await expect(canvas.getByRole("link", { name: "Permafrost temperature" })).toBeVisible();
  },
};
