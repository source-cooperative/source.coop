import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { LoginRequired } from "./LoginRequired";

/**
 * What a visitor whose session has expired gets on a page that needs one: the
 * sign-in status page, with a button that knows where to send them back to.
 * Someone with no session at all goes straight to sign in instead.
 *
 * It is <StatusPage type="unauthenticated"> plus <LoginButton>, kept as its own
 * component so every gated page shows the same thing.
 */
const meta = {
  title: "Components/Feedback/LoginRequired",
  component: LoginRequired,
  parameters: { layout: "padded" },
} satisfies Meta<typeof LoginRequired>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
