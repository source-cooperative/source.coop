import type { Meta, StoryObj } from "@storybook/nextjs-vite";

type Page = "index" | "publish" | "use" | "accounts" | "hood";

type Example = "picker" | "roles";

// Only Storybook supplies a fictional membership. No sign-in or API calls in the frame.
function preview(frame: HTMLIFrameElement, example: Example) {
  const guide = frame.contentWindow as (Window & {
    setViewer: (data: unknown) => void;
    render: () => void;
  }) | null;
  if (!guide || !guide.setViewer) return;
  const account_id = "alex-demo";
  const member = { account_id, state: "member" };
  guide.setViewer({
    account: { account_id },
    memberships: [
      { ...member, membership_account_id: "ftw", role: "read_data" },
      { ...member, membership_account_id: "ftw", role: "maintainers", product_id: "global-data-2e" },
      { ...member, membership_account_id: "fika", role: "write_data" },
      { ...member, membership_account_id: "planet", role: "owners" },
    ],
  });
  guide.render();
  if (example === "picker" && !frame.dataset.started) {
    frame.dataset.started = "true";
    guide.document.getElementById("use")?.click();
  }
}

function Explainer({ page, slides = false, example }: { page: Page; slides?: boolean; example?: Example }) {
  return (
    <iframe
      title="Source Cooperative explained"
      src={`/-/explainer/${page}.html${slides ? "?slides" : ""}${example === "roles" ? "#roles" : ""}`}
      onLoad={event => {
        if (example) preview(event.currentTarget, example);
      }}
      style={{ position: "fixed", inset: 0, width: "100%", height: "100dvh", border: 0 }}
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

/** Browse public products with example memberships. Select an organization to see its saved dataset. */
export const YourData: Story = { args: { page: "index", example: "picker" } };
/** Compare a Reader's organization role with their Maintainer role on a single product. */
export const YourRoles: Story = { args: { page: "accounts", example: "roles" } };
