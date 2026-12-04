import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { PublicAccount } from "@/types";
import type { HistoryEntry } from "@/lib/operations/product-history";
import { HistoryFeed, HistoryFilter } from "./HistoryFeed";

/**
 * Everything that changed about a product, newest first and grouped by day,
 * with one line per field.
 *
 * Three kinds of entry share the feed, each with its own lead word: an edit
 * (a person or a migration changed the product), an accepted suggestion, and
 * an observation (a source saw a new value in the product's data). Lines that
 * read as one act, such as a pipeline run or a bulk accept, share a batch that
 * says what it was and who did it once. An accepted suggestion names who
 * proposed it and who accepted it. An observation shows the value it replaced
 * in grey, and for a number how far it moved. Rejected suggestions are not
 * here, because nothing changed; they are under Suggestions.
 */
const meta = {
  title: "Features/Suggestions/HistoryFeed",
  component: HistoryFeed,
  parameters: { layout: "padded" },
} satisfies Meta<typeof HistoryFeed>;

export default meta;
type Story = StoryObj<typeof meta>;

const accounts = {
  alice: { account_id: "alice", name: "Alice Arkham", type: "individual" },
  bob: { account_id: "bob", name: "Bob Innsmouth", type: "individual" },
} as unknown as Record<string, PublicAccount>;

const entry = (
  kind: HistoryEntry["kind"],
  field: string,
  old_value: unknown,
  new_value: unknown,
  extra: Partial<HistoryEntry> = {},
): HistoryEntry => ({
  kind,
  at: "2026-11-03T09:00:00.000Z",
  actor: "alice",
  field,
  old_value,
  new_value,
  source: kind === "suggestion" ? "accepted-suggestion" : "user",
  suggested_by: null,
  coverage: null,
  ...extra,
});

const catalog = {
  actor: "pipeline:github:source-cooperative/metadata-catalog-pipeline",
  source: "metadata-catalog",
  coverage: "estimate" as const,
};

const providers = [
  { name: "Province of British Columbia", roles: ["producer", "licensor"] },
  { name: "Anthony Lukach", roles: ["processor"] },
  {
    name: "Source Cooperative",
    roles: ["host"],
    url: "https://source.coop/alukach/bc-open-data",
  },
];

const run = {
  actor: "pipeline:github:source-cooperative/metadata-catalog-pipeline",
  source: "s3-inventory",
  coverage: "complete" as const,
};

export const History: Story = {
  args: {
    accounts,
    entries: [
      entry("suggestion", "title", "BC", "British Columbia Open Data", {
        suggested_by: "bob",
        source: "accepted-suggestion",
      }),
      entry(
        "suggestion",
        "description",
        "Open data from BC.",
        "Open data from the Province of British Columbia.",
        { suggested_by: "bob" },
      ),
      entry("edit", "tags", ["ocean"], ["ocean", "sea-ice"], {
        at: "2026-11-02T16:20:00.000Z",
      }),
      entry("observation", "object_count", 118, 124, {
        ...run,
        at: "2026-10-08T04:30:00.000Z",
      }),
      entry("observation", "total_bytes", 1_700_000_000, 1_800_000_000, {
        ...run,
        at: "2026-10-08T04:30:00.000Z",
      }),
      entry(
        "observation",
        "ext_histogram",
        { pmtiles: 12, parquet: 12, json: 51 },
        { pmtiles: 14, parquet: 14, json: 51 },
        {
          ...run,
          at: "2026-10-08T04:30:00.000Z",
        },
      ),
      entry("observation", "providers", null, providers, {
        ...catalog,
        at: "2026-10-08T04:12:00.000Z",
      }),
      entry(
        "observation",
        "bbox",
        null,
        [[-139.5189999, 45.1788168, -112.2320003, 60.7189389]],
        { ...catalog, at: "2026-10-08T04:12:00.000Z" },
      ),
    ],
  },
};

/**
 * The same feed on a phone. Below the small breakpoint each batch stacks: its
 * lead word, then each field above its value, so a long value has the whole
 * width instead of what is left beside two label columns.
 */
export const OnAPhone: Story = {
  ...History,
  globals: { viewport: { value: "mobile1", isRotated: false } },
};

export const NoHistory: Story = { args: { accounts, entries: [] } };

/** The kind tabs; the current one is underlined. Each is a link, so a filtered view can be shared. */
export const Filter: Story = {
  args: { accounts, entries: [] },
  render: () => (
    <HistoryFilter
      current="observation"
      href={(k) => (k ? `?kind=${k}` : "?")}
    />
  ),
};
