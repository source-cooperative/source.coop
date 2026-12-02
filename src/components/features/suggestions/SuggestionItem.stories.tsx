import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { PublicAccount } from "@/types";
import { DecideSuggestion } from "./DecideSuggestion";
import { SuggestionItem } from "./SuggestionItem";

/**
 * One suggested change to a product, as a maintainer reviews it.
 *
 * It says what is asked for, what the product has now, who proposed it and
 * why, and, once decided, who decided it. A suggestion from the catalog
 * pipeline names the pipeline rather than an account. A person's name opens
 * their card on hover.
 *
 * A pending suggestion is **out of date** once the title, description or DOI
 * it would replace has changed since it was made, and can then only be
 * rejected: accepting it would overwrite a change its author never saw. Tag
 * suggestions are never out of date.
 */
const meta = {
  title: "Features/Suggestions/SuggestionItem",
  component: SuggestionItem,
  parameters: { layout: "padded" },
} satisfies Meta<typeof SuggestionItem>;

export default meta;
type Story = StoryObj<typeof meta>;

const accounts = {
  alice: { account_id: "alice", name: "Alice Arkham", type: "individual" },
  bob: { account_id: "bob", name: "Bob Innsmouth", type: "individual" },
} as unknown as Record<string, PublicAccount>;

const base = {
  id: "s1",
  attribute: "title",
  op: "replace",
  value: "Sea Ice Extent, monthly",
  reasoning: "The title says nothing about the time step.",
  created_by: "bob",
  created_at: "2026-11-02T10:00:00.000Z",
  status: "pending",
  decided_by: null,
  decided_at: null,
  decision_note: null,
} as const;

/** What a maintainer sees: the change, the current value, and the buttons. */
export const Pending: Story = {
  args: {
    suggestion: base,
    current: "Sea Ice Extent",
    accounts,
    actions: <DecideSuggestion account_id="alice" product_id="sea-ice" suggestion_id="s1" />,
  },
};

/** From the catalog pipeline, which has no account to show. */
export const FromThePipeline: Story = {
  args: {
    suggestion: {
      ...base,
      attribute: "keywords",
      op: "append",
      value: "sea-ice",
      reasoning: "Appears in 14 of the 20 sampled README files.",
      created_by: "pipeline:github:source-cooperative/metadata-catalog-pipeline",
    },
    accounts,
    actions: <DecideSuggestion account_id="alice" product_id="sea-ice" suggestion_id="s1" />,
  },
};

/** Only Reject is offered. */
export const OutOfDate: Story = {
  args: {
    suggestion: { ...base, status: "stale" },
    current: "Sea Ice Extent (revised)",
    accounts,
    actions: <DecideSuggestion account_id="alice" product_id="sea-ice" suggestion_id="s1" stale />,
  },
};

export const Accepted: Story = {
  args: {
    suggestion: { ...base, status: "accepted", decided_by: "alice", decided_at: "2026-11-03T09:00:00.000Z" },
    accounts,
  },
};

export const Rejected: Story = {
  args: {
    suggestion: {
      ...base,
      attribute: "doi",
      op: "remove",
      value: null,
      reasoning: null,
      status: "rejected",
      decided_by: "alice",
      decided_at: "2026-11-03T09:00:00.000Z",
      decision_note: "The DOI is correct; it resolves to this dataset.",
    },
    accounts,
  },
};
