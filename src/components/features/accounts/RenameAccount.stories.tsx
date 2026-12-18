import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { RenameAccount } from "./RenameAccount";

/**
 * Gives a person or an organization a new ID, on its Manage settings page.
 * Only admins see it. The account moves with its products, memberships and
 * data connections, and no object in storage moves. A person stays signed in.
 * The old ID is freed, unless the admin keeps it as a redirect so its pages,
 * API URLs and data paths keep working.
 *
 * To rename, the admin types the new ID, then the current one to confirm, and
 * chooses whether to keep the old ID as a redirect.
 * `renameAccount` is an `fn()` stub, so renaming does nothing.
 */
const meta = {
  title: "Features/Settings/Manage/RenameAccount",
  component: RenameAccount,
  parameters: { layout: "padded" },
} satisfies Meta<typeof RenameAccount>;

export default meta;
type Story = StoryObj<typeof meta>;

/** An organization that can be renamed, and what would move with it. */
export const Default: Story = {
  args: {
    accountId: "tge-labs",
    plan: { products: 12, memberships: 4, data_connections: 1, keep_required: false },
  },
};

/**
 * The confirmation, filled in: the new ID, the old one typed to confirm, and
 * the old ID kept as a redirect, as for an organization whose links are cited.
 */
export const Confirming: Story = {
  args: Default.args,
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Rename account" }));
    const [newId, confirm] = await body.findAllByRole("textbox");
    await userEvent.type(newId, "taylor-geospatial");
    await userEvent.type(confirm, "tge-labs");
    await userEvent.click(body.getByRole("checkbox"));
    await expect(body.getByRole("button", { name: "Rename" })).toBeEnabled();
  },
};

/**
 * An account that owns service accounts can't be renamed yet: their IDs, API
 * keys and trusts all name it.
 */
export const OwnsServiceAccounts: Story = {
  args: {
    accountId: "tge-labs",
    plan: {
      products: 12,
      memberships: 4,
      data_connections: 1,
      blocked: "It owns 2 service accounts, whose IDs name it. Delete them first.",
      keep_required: false,
    },
  },
};

/**
 * Products keep their objects under the old ID's prefix, as on a shared data
 * connection, so the old ID can't be freed: whoever took it could make a
 * product of the same name and reach those objects. The redirect is kept,
 * and its checkbox can't be cleared.
 */
export const KeepRequired: Story = {
  args: { ...Default.args, plan: { ...Default.args!.plan!, keep_required: true } },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Rename account" }));
    const dialog = within(await within(document.body).findByRole("dialog"));
    const keep = dialog.getByRole("checkbox");
    await expect(keep).toBeChecked();
    await expect(keep).toBeDisabled();
  },
};
