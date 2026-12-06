import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { PublicAccount } from "@/types";
import { ObservationList } from "./ObservationList";

/**
 * What sources have recorded about a product's data, such as an object count.
 *
 * Values are shown as a person reads them: counts with separators, sizes with
 * units, a bounding box as its four numbers. **Seen** says how long ago, and
 * flags an observation more than a month old, since the data may have moved
 * on. Each key links to its full history.
 */
const meta = {
  title: "Features/Suggestions/ObservationList",
  component: ObservationList,
  parameters: { layout: "padded" },
  args: { now: Date.parse("2026-11-10T12:00:00Z"), historyHref: (key: string) => `?key=${key}` },
} satisfies Meta<typeof ObservationList>;

export default meta;
type Story = StoryObj<typeof meta>;

const accounts = {
  alice: { account_id: "alice", name: "Alice Arkham", type: "individual" },
} as unknown as Record<string, PublicAccount>;

const pipeline = "pipeline:github:source-cooperative/metadata-catalog-pipeline";
const observation = (id: number, key: string, value: unknown, observed_at: string, extra = {}) => ({
  id,
  key,
  value,
  source: "s3-inventory",
  scope: "",
  coverage: "complete" as "complete" | "sampled" | "estimate",
  evidence: null,
  observed_at,
  created_by: pipeline,
  ...extra,
});

export const Observations: Story = {
  args: {
    accounts,
    observations: [
      observation(3, "object_count", 1280, "2026-11-08T00:00:00.000Z"),
      observation(2, "total_bytes", 3_400_000_000_000, "2026-11-08T00:00:00.000Z"),
      observation(1, "bbox", [-180, 60, 180, 90], "2026-09-07T12:00:00.000Z", { source: "probe", coverage: "sampled", created_by: "alice" }),
    ],
  },
};

export const NoObservations: Story = { args: { accounts, observations: [] } };
