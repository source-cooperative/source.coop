import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { PublicAccount } from "@/types";
import { ObservationList, ProductHistory } from "./ProductHistory";

/**
 * What changed on a product, and what is known about its data.
 *
 * **History** lists every change, newest first, with who made it and when. A
 * change that came from an accepted suggestion says so. The pipeline is named
 * as the pipeline, and a person's name opens their card on hover.
 *
 * **Observations** are facts a source recorded about the data itself, such as
 * an object count: the latest of each key, with who recorded it and how much
 * of the data it covers.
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
    events: [
      event(4, "tags", ["ocean"], ["ocean", "sea-ice"], { source: "accepted-suggestion", suggestion_id: "s1" }),
      event(3, "title", "Sea Ice", "Sea Ice Extent", { actor: "pipeline:github:source-cooperative/metadata-catalog-pipeline" }),
      event(2, "visibility", "restricted", "public"),
      event(1, "title", null, "Sea Ice"),
    ],
  },
};

export const NoHistory: Story = { args: { accounts, events: [] } };

export const Observations: Story = {
  args: { accounts, events: [] },
  render: () => (
    <ObservationList
      accounts={accounts}
      observations={[
        {
          id: 2,
          key: "object_count",
          value: 1280,
          source: "s3-inventory",
          scope: "",
          coverage: "complete",
          evidence: "inventory 2026-11-01",
          observed_at: "2026-11-01T00:00:00.000Z",
          created_by: "pipeline:github:source-cooperative/metadata-catalog-pipeline",
        },
        {
          id: 1,
          key: "bbox",
          value: [-180, -90, 180, -50],
          source: "probe",
          scope: "",
          coverage: "sampled",
          evidence: null,
          observed_at: "2026-10-20T12:00:00.000Z",
          created_by: "alice",
        },
      ]}
    />
  ),
};

export const NoObservations: Story = {
  args: { accounts, events: [] },
  render: () => <ObservationList accounts={accounts} observations={[]} />,
};
