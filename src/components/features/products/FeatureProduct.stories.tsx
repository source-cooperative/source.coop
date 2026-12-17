import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { FeatureProduct } from "./FeatureProduct";

/**
 * Features a product, on its Manage settings page. Only admins see it.
 * Featured public products appear on the home page and first in the product
 * list. `setProductFeatured` is an `fn()` stub, so the switch changes nothing
 * stored.
 */
const meta = {
  title: "Features/Settings/Manage/FeatureProduct",
  component: FeatureProduct,
  parameters: { layout: "padded" },
} satisfies Meta<typeof FeatureProduct>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A product that isn't featured. */
export const Default: Story = {
  args: { accountId: "tge-labs", productId: "climate", featured: 0 },
};

/** A featured product. */
export const Featured: Story = {
  args: { ...Default.args, featured: 1 },
};

/** Turning the switch on features the product. */
export const Featuring: Story = {
  args: Default.args,
  play: async ({ canvasElement }) => {
    const toggle = within(canvasElement).getByRole("switch", { name: "Feature this product" });
    await userEvent.click(toggle);
    await expect(toggle).toBeChecked();
  },
};
