import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { PublicAccount } from "@/types";
import { Flex, Text } from "@radix-ui/themes";
import { userEvent, within } from "storybook/test";
import { BulkDecide, SelectGroup, SelectSuggestion } from "./BulkDecide";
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
  reconsiderable: true,
} as const;

/** What a maintainer sees: the change, the current value, and the buttons. */
export const Pending: Story = {
  args: {
    suggestion: base,
    current: "Sea Ice Extent",
    accounts,
    actions: (
      <DecideSuggestion
        account_id="alice"
        product_id="sea-ice"
        suggestion_id="s1"
      />
    ),
  },
};

/**
 * A suggestion is one line until it is opened: its type, what it would set,
 * and the buttons. Opening it replaces the line with the change against what
 * the product has now, and the suggester's reason as a quotation they are
 * credited for.
 */
export const Open: Story = {
  ...Pending,
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole("button", { expanded: false }),
    );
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
      created_by:
        "pipeline:github:source-cooperative/metadata-catalog-pipeline",
    },
    accounts,
    actions: (
      <DecideSuggestion
        account_id="alice"
        product_id="sea-ice"
        suggestion_id="s1"
      />
    ),
  },
};

/** A description is compared word by word, so a small edit reads as one. */
export const DescriptionDiff: Story = {
  args: {
    suggestion: {
      ...base,
      id: "s2",
      attribute: "description",
      value:
        "Monthly sea ice extent for the Arctic and Antarctic, derived from passive microwave imagery from 1978-10 onward.",
      reasoning: null,
      created_by:
        "pipeline:github:source-cooperative/metadata-catalog-pipeline",
    },
    current:
      "Monthly sea ice extent for the Arctic and Antarctic, derived from passive microwave imagery since 1979.",
    accounts,
    actions: (
      <DecideSuggestion
        account_id="alice"
        product_id="sea-ice"
        suggestion_id="s2"
      />
    ),
  },
};

/**
 * Suggestions grouped by who sent them, so a pipeline's run can be looked over
 * together. Tick any card, or the whole group, and **Accept** or **Reject**
 * decides them all. Only waiting suggestions have a tick, so decided and out of
 * date ones cannot be in a selection.
 */
export const ReviewQueue: Story = {
  args: { suggestion: base, accounts },
  render: () => (
    <Flex direction="column" data-group>
      <Flex
        align="center"
        gap="3"
        p="3"
        style={{ background: "var(--gray-3)" }}
      >
        <SelectGroup label="Select everything from Bob Innsmouth" />
        <Text weight="bold">Bob Innsmouth</Text>
        <Text size="2" color="gray">
          2 suggestions
        </Text>
      </Flex>
      <SuggestionItem
        suggestion={base}
        current="Sea Ice Extent"
        accounts={accounts}
        select={
          <SelectSuggestion id="s1" label="Select this title suggestion" />
        }
        actions={
          <DecideSuggestion
            account_id="alice"
            product_id="sea-ice"
            suggestion_id="s1"
          />
        }
      />
      <SuggestionItem
        suggestion={{
          ...base,
          id: "s3",
          attribute: "keywords",
          op: "remove",
          value: "ocean",
          reasoning: null,
        }}
        accounts={accounts}
        select={<SelectSuggestion id="s3" label="Select this tag suggestion" />}
        actions={
          <DecideSuggestion
            account_id="alice"
            product_id="sea-ice"
            suggestion_id="s3"
          />
        }
      />
      <BulkDecide account_id="alice" product_id="sea-ice" />
    </Flex>
  ),
};

/**
 * Out of date: the field was changed after this was suggested. It sits in its
 * own section below Decided, with no tick, and only Reject is offered. Opened,
 * it shows the value today against what was asked for.
 */
export const OutOfDate: Story = {
  args: {
    suggestion: { ...base, status: "stale" },
    current: "Sea Ice Extent (revised)",
    accounts,
    actions: (
      <DecideSuggestion
        account_id="alice"
        product_id="sea-ice"
        suggestion_id="s1"
        stale
      />
    ),
  },
};

/**
 * An accepted suggestion can be reconsidered: the field goes back to what it
 * was before, the suggestion goes back to waiting, and the product's history
 * records the revert. It asks first.
 */
export const Accepted: Story = {
  args: {
    suggestion: {
      ...base,
      status: "accepted",
      decided_by: "alice",
      decided_at: "2026-11-03T09:00:00.000Z",
    },
    accounts,
    actions: (
      <DecideSuggestion
        account_id="alice"
        product_id="sea-ice"
        suggestion_id="s1"
        decided="accepted"
      />
    ),
  },
};

/**
 * Accepted, then the field was changed by someone else. Restoring the old
 * value would overwrite that change, so Reconsider is off and its tooltip says
 * to edit the field directly.
 */
export const AcceptedThenEdited: Story = {
  args: {
    ...Accepted.args,
    suggestion: {
      ...base,
      status: "accepted",
      decided_by: "alice",
      decided_at: "2026-11-03T09:00:00.000Z",
      reconsiderable: false,
    },
    actions: (
      <DecideSuggestion
        account_id="alice"
        product_id="sea-ice"
        suggestion_id="s1"
        decided="accepted"
        reconsiderable={false}
      />
    ),
  },
};

/** A rejected suggestion can be put back to waiting, for when the decision was a slip or the facts changed. */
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
    actions: (
      <DecideSuggestion
        account_id="alice"
        product_id="sea-ice"
        suggestion_id="s1"
        decided="rejected"
      />
    ),
  },
};

/**
 * The catalog's providers, recorded for when products have a field for them.
 * Until then Accept is disabled, and its tooltip says why. Reject still works,
 * and the card has no tick for deciding several at once.
 */
export const NotYetAcceptable: Story = {
  args: {
    suggestion: {
      ...base,
      attribute: "providers",
      value: [
        {
          name: "Province of British Columbia",
          roles: ["producer", "licensor"],
        },
        { name: "Source Cooperative", roles: ["host"] },
      ],
      created_by: "pipeline:metadata-catalog-import",
    },
    accounts,
    actions: (
      <DecideSuggestion
        account_id="alice"
        product_id="sea-ice"
        suggestion_id="s1"
        acceptable={false}
      />
    ),
  },
};
