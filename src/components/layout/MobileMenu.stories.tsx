import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { userEvent, within } from "storybook/test";
import { MobileMenu } from "./MobileMenu";
import {
  publicView,
  type Account,
  AccountFlags,
  AccountType,
  type UserSession,
} from "@/types";

/**
 * The menu on a phone: a hamburger that opens a full-screen sheet with the
 * same things as the account menu on desktop. You, and each organization you
 * belong to, expand to show their products.
 *
 * A name too long for the screen wraps onto further lines. It never widens the
 * sheet, so the sheet doesn't scroll sideways and the chevron stays in view.
 */
const meta = {
  title: "Features/App shell/MobileMenu",
  component: MobileMenu,
  parameters: { layout: "fullscreen" },
  globals: { viewport: { value: "mobile1", isRotated: false } },
} satisfies Meta<typeof MobileMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

const alice = {
  account_id: "acoltrane",
  name: "Alice Coltrane",
  type: AccountType.INDIVIDUAL,
  flags: [AccountFlags.CREATE_REPOSITORIES],
  disabled: false,
  created_at: "2026-03-12T00:00:00Z",
  updated_at: "2026-03-12T00:00:00Z",
} as unknown as Account;

const session = {
  identity_id: "identity-1",
  account: alice,
  memberships: [],
} as unknown as UserSession;

const open = async (canvasElement: HTMLElement) => {
  const page = within(canvasElement.ownerDocument.body);
  await userEvent.click(await page.findByLabelText("Open menu"));
  await userEvent.click(await page.findByText("Alice Coltrane"));
};

/**
 * One of the products has a title far longer than the screen, and a long word
 * with no spaces to break at.
 */
export const LongProductNames: Story = {
  args: {
    session,
    pendingInvitations: [],
    accounts: [
      {
        account: publicView(alice),
        isSelf: true,
        products: [
          { product_id: "abyssal-acoustics", title: "Abyssal Acoustics" },
          {
            product_id: "cesm2-arise",
            title:
              "Experiment: Community Earth System Model 2 Assessing Responses and Impacts of Solar Intervention on the Climate System (CESM2 ARISE)",
          },
          {
            product_id: "long-word",
            title: "Supercalifragilisticexpialidocious-hydrophone-recordings-2019-2025",
          },
        ],
      },
    ],
  },
  play: ({ canvasElement }) => open(canvasElement),
};
