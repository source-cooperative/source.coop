import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { userEvent, within } from "storybook/test";
import { LoggedOutMobileMenu, MobileMenu } from "./MobileMenu";
import { publicView } from "@/types";
import {
  type Account,
  AccountFlags,
  AccountType,
  type UserSession,
} from "@/types";

/**
 * The header menu on a phone: a hamburger that opens a full-screen sheet with
 * Products, Docs, and then you and each organization you belong to, each
 * expanding to its products. Invitations, the admin tools and Log out follow.
 *
 * The sheet fills the screen without scrolling sideways, however many rows it
 * has. Every story pins a phone viewport and opens the sheet.
 */
const meta = {
  title: "Features/App shell/MobileMenu",
  component: MobileMenu,
  parameters: { layout: "fullscreen" },
  globals: { viewport: { value: "mobile1", isRotated: false } },
} satisfies Meta<typeof MobileMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

const account = (account_id: string, name: string, type: AccountType) =>
  ({
    account_id,
    name,
    type,
    flags: [AccountFlags.CREATE_REPOSITORIES],
    disabled: false,
    created_at: "2026-03-12T00:00:00Z",
    updated_at: "2026-03-12T00:00:00Z",
  }) as unknown as Account;

const alice = account("acoltrane", "Alice Coltrane", AccountType.INDIVIDUAL);

const session = (flags: AccountFlags[]) =>
  ({
    identity_id: "identity-1",
    account: { ...alice, flags },
    memberships: [],
  }) as unknown as UserSession;

// Enough organizations that the sheet is taller than a phone screen.
const accounts = [
  {
    account: publicView(alice),
    isSelf: true,
    products: [{ product_id: "abyssal-acoustics", title: "Abyssal Acoustics" }],
  },
  ...[
    ["miskatonic", "Miskatonic University"],
    ["harvard-library-innovation-lab", "Harvard Library Innovation Lab"],
    ["example", "Example"],
    ["source-cooperative", "Source Cooperative"],
    ["org-creation-test", "Org Creation Test"],
    ["development-seed", "Development Seed"],
  ].map(([id, name]) => ({
    account: publicView(account(id, name, AccountType.ORGANIZATION)),
    isSelf: false,
    products: [],
  })),
];

const openMenu = async (canvasElement: HTMLElement) =>
  userEvent.click(within(canvasElement).getByLabelText("Open menu"));

/** Signed in, with enough organizations to scroll. */
export const Default: Story = {
  args: { session: session([]), accounts, pendingInvitations: [] },
  play: ({ canvasElement }) => openMenu(canvasElement),
};

/** An invitation puts a dot on Invitations; an admin also gets Admin. */
export const InvitedAdmin: Story = {
  args: {
    session: session([AccountFlags.ADMIN]),
    accounts,
    pendingInvitations: [{ href: "/miskatonic", label: "Miskatonic University" }],
    hasPendingTags: true,
  },
  play: ({ canvasElement }) => openMenu(canvasElement),
};

/** Signed out: Products, Docs and the login button. */
export const LoggedOut: StoryObj = {
  render: () => <LoggedOutMobileMenu />,
  play: ({ canvasElement }) => openMenu(canvasElement),
};
