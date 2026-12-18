import type { Meta, StoryObj } from "@storybook/nextjs-vite";

type Page = "index" | "publish" | "use" | "accounts" | "hood";

function Explainer({ page, slides = false }: { page: Page; slides?: boolean }) {
  return (
    <iframe
      title="Source Cooperative explained"
      src={`/-/explainer/${page}.html${slides ? "?slides" : ""}`}
      style={{ display: "block", width: "100%", height: "100dvh", border: 0 }}
    />
  );
}

/**
 * The walkthrough uses public examples that can be explored without signing in.
 * Append `?slides` to a walkthrough URL to present one section at a time.
 */
const meta = {
  title: "Marketing/Explainer",
  component: Explainer,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Explainer>;
export default meta;
type Story = StoryObj<typeof meta>;

/** See 28 days of usage and explore the parts of a data product. */
export const Overview: Story = { args: { page: "index" } };
/** Step through the overview with the arrow keys. Escape returns to the current section. */
export const Slides: Story = { args: { page: "index", slides: true } };
/** Compare storage connections, visibility and usage reporting. */
export const Publish: Story = { args: { page: "publish" } };
/** Try the object previews and compare access through Source with direct cloud access. */
export const UseData: Story = { args: { page: "use" } };
/** Compare roles for an individual product and across an organization. */
export const Accounts: Story = { args: { page: "accounts" } };
/** Follow a request from a tool to storage. */
export const UnderTheHood: Story = { args: { page: "hood" } };
