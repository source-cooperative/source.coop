import type { Meta, StoryObj } from "@storybook/nextjs-vite";

type Page = "index" | "publish" | "use" | "accounts" | "hood";

type Example = "picker" | "roles" | "upload" | "icechunk" | "newYear";

// Only Storybook supplies a fictional membership. No sign-in or API calls in the frame.
function preview(frame: HTMLIFrameElement, example: Example) {
  if (example === "newYear") {
    const view = frame.contentWindow as (Window & typeof globalThis & {
      EXPLAINER_DATA: { platform: object };
    }) | null;
    if (!view?.EXPLAINER_DATA) return;
    // Keep the example clock and dates inside this Storybook frame.
    const checked = "2027-01-11T00:05:00Z";
    view.Date.now = () => Date.parse(checked);
    const platform = { ...view.EXPLAINER_DATA.platform, start: "2026-12-14", end: "2027-01-10", checked };
    view.dispatchEvent(new CustomEvent("platformusage", { detail: { platform, state: "ready" } }));
    return;
  }
  if (example === "icechunk") {
    const doc = frame.contentDocument;
    const index = doc?.querySelector('[data-sample="ocean"]')?.getAttribute("data-pane");
    doc?.querySelector<HTMLButtonElement>(`.formats [data-pick="${index}"]`)?.click();
    return;
  }
  if (example === "upload") {
    frame.contentDocument?.querySelector<HTMLButtonElement>('#where [data-path="local"]')?.click();
    return;
  }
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
      ...(example === "roles" ? [{ ...member, membership_account_id: "org-b", role: "owners" }] : []),
    ],
  });
  guide.render();
  if (example === "picker" && !frame.dataset.started) {
    frame.dataset.started = "true";
    guide.document.getElementById("use")?.click();
  }
}

function Explainer({ page, slides = false, example, section }: {
  page: Page;
  slides?: boolean;
  example?: Example;
  section?: "gain" | "roles" | "visibility" | "measure" | "ways" | "connection";
}) {
  return (
    <iframe
      title="Source Cooperative explained"
      src={`/-/explainer/${page}.html${slides ? "?slides" : ""}${section ? "#" + section : ""}`}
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

/** Explore 28 days of analytics, publishing options and the parts of a data product. */
export const Overview: Story = { args: { page: "index" } };
/** Sample dates show how the greeting follows January 1 across the chart. */
export const NewYear: Story = { args: { page: "index", example: "newYear" } };
/** Hover over a label or tap it to highlight the matching part of the product page. */
export const WhatSourceAdds: Story = { args: { page: "index", section: "gain" } };
/** Step through the overview with the arrow keys. Escape returns to the current section. */
export const Slides: Story = { args: { page: "index", slides: true } };
/** Compare connecting a bucket with uploading a copy to Source. */
export const Publish: Story = { args: { page: "publish" } };
/** See how to upload from your computer through the product page. */
export const Upload: Story = { args: { page: "publish", example: "upload" } };
/** See what a read-only connection allows, then switch to a writable bucket. */
export const DataConnection: Story = { args: { page: "publish", section: "connection" } };
/** Switch roles above the chart. The question mark explains what counts in each view. */
export const Analytics: Story = { args: { page: "publish", section: "measure" } };
/** Preview objects, compare access methods and explore case studies. */
export const UseData: Story = { args: { page: "use" } };
/** Zoom in on NOAA sea surface temperatures from an Icechunk store. */
export const Icechunk: Story = { args: { page: "use", example: "icechunk" } };
/** Compare access methods. Select AWS CLI to see the setup link for restricted data. */
export const AccessData: Story = { args: { page: "use", section: "ways" } };
/** See how one person can be a Writer in Org A and an Owner in Org B. */
export const Accounts: Story = { args: { page: "accounts" } };
/** Compare roles across products within the same organization. */
export const Permissions: Story = { args: { page: "accounts", section: "roles" } };
/** See who can find or access public, unlisted and restricted products. */
export const Visibility: Story = { args: { page: "accounts", section: "visibility" } };
/** Trace product metadata and a file request through the website and data proxy. */
export const UnderTheHood: Story = { args: { page: "hood" } };

/** Browse public products with example memberships. Select an organization to see its saved dataset. */
export const YourData: Story = { args: { page: "index", example: "picker" } };
/** Compare a Reader's organization role with their Maintainer role on a single product. */
export const YourRoles: Story = { args: { page: "accounts", example: "roles", section: "roles" } };
