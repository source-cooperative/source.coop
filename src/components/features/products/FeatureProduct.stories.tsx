import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { FeatureProduct } from "./FeatureProduct";

/**
 * Features a product, on its Manage settings page. Only admins see it.
 * Featured public products appear on the home page and first in the product
 * list. A product the switch features goes to the bottom of the list, and the
 * link opens the page that orders them. `setProductFeatured` is an `fn()`
 * stub, so the switch changes nothing stored.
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
  args: { accountId: "tge-labs", productId: "climate" },
};

/** A featured product, and where it is among the others. */
export const Featured: Story = {
  args: { ...Default.args, position: { rank: 2, of: 6 } },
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
