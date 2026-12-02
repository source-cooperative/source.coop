import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { PublicAccount } from "@/types";
import { HistoryFilter, ProductHistory } from "./ProductHistory";

/**
 * What changed on a product, newest first and grouped by day.
 *
 * Each change says who made it, when, and how: a change from an accepted
 * suggestion says whose suggestion it was, and the pipeline is named as the
 * pipeline. The change itself is drawn as a diff for text and as marked tags
 * for a list. The chips above filter by attribute, and are links, so a
 * filtered view can be shared.
 */
const meta = {
  title: "Features/Suggestions/ProductHistory",
  component: ProductHistory,
  parameters: { layout: "padded" },
} satisfies Meta<typeof ProductHistory>;

export default meta;
type Story = StoryObj<typeof meta>;

const accounts = {
  alice: { account_id: "alice", name: "Alice Arkham", type: "individual" },
  bob: { account_id: "bob", name: "Bob Innsmouth", type: "individual" },
} as unknown as Record<string, PublicAccount>;

const event = (id: number, attribute: string, old_value: unknown, new_value: unknown, extra = {}) => ({
  id,
  actor: "alice",
  attribute,
  old_value,
  new_value,
  source: "user" as const,
  suggestion_id: null,
  at: "2026-11-03T09:00:00.000Z",
  ...extra,
});

export const History: Story = {
  args: {
    accounts,
    suggestedBy: { s1: "bob" },
    events: [
      event(5, "title", "Sea Ice", "Sea Ice Extent, monthly", { source: "accepted-suggestion", suggestion_id: "s1" }),
      event(4, "tags", ["ocean"], ["ocean", "sea-ice"], {
        actor: "pipeline:github:source-cooperative/metadata-catalog-pipeline",
        at: "2026-11-03T06:05:00.000Z",
      }),
      event(3, "doi", null, "10.5067/NSIDC-0051", { at: "2026-11-02T16:20:00.000Z" }),
      event(2, "visibility", "restricted", "public", { at: "2026-11-02T10:00:00.000Z" }),
      event(1, "title", null, "Sea Ice", { at: "2026-10-12T08:00:00.000Z" }),
    ],
  },
};

export const NoHistory: Story = { args: { accounts, events: [] } };

/** The attribute chips; the current one is filled. */
export const Filter: Story = {
  args: { accounts, events: [] },
  render: () => <HistoryFilter current="tags" href={(a) => (a ? `?attribute=${a}` : "?")} />,
};
