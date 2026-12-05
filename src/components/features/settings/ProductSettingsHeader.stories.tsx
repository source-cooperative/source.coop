import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ProductVisibility, publicView, type Account, type Product } from "@/types";
import { ProductSettingsHeader } from "./ProductSettingsHeader";

/**
 * The bar above a product's settings pages. On the left, the account and the
 * product being edited, each opening a menu to switch to another you manage; on
 * the right, a link to the product page.
 *
 * When the three don't fit on one line, View Product moves to a line of its own
 * rather than squeezing the names, and a product title too long for the screen
 * is cut with an ellipsis.
 */
const meta = {
  title: "Features/Settings/ProductSettingsHeader",
  component: ProductSettingsHeader,
  parameters: { layout: "padded" },
} satisfies Meta<typeof ProductSettingsHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

const account = {
  account_id: "miskatonic",
  name: "Miskatonic University",
  type: "organization",
} as unknown as Account;

const product = (title: string) =>
  ({
    account_id: "miskatonic",
    product_id: "abyssal-acoustics",
    title,
    created_at: "2026-03-12T00:00:00Z",
    updated_at: "2026-06-01T09:00:00Z",
    visibility: ProductVisibility.Public,
    metadata: { mirrors: {}, primary_mirror: "" },
    disabled: false,
    featured: 0,
    account,
  }) as unknown as Product;

const args = (title: string) => ({
  currentProduct: product(title),
  manageableAccounts: [publicView(account)],
  manageableProducts: [product(title)],
  productHref: "/miskatonic/abyssal-acoustics",
});

/** Everything fits on one line. */
export const Default: Story = { args: args("Abyssal Acoustics") };

/**
 * On a phone a long title leaves no room for View Product beside it, so the
 * link wraps below and the title is cut with an ellipsis.
 */
export const LongTitleOnMobile: Story = {
  args: args(
    "Hydrophone recordings of the abyssal plain and its surrounding seamounts, 2019 to 2025"
  ),
  globals: { viewport: { value: "mobile1", isRotated: false } },
};
