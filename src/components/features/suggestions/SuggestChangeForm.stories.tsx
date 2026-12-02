import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { SuggestChangeForm } from "./SuggestChangeForm";

/**
 * How anyone who can read a product proposes a change to it.
 *
 * They choose what to change, and a field for the new value appears, with a
 * hint about what it takes. Removing a DOI needs no value. The suggestion
 * changes nothing on its own; a maintainer accepts or rejects it.
 *
 * **Choose "Add a tag"** to see the field appear. The send button does
 * nothing here, since the server action is mocked.
 */
const meta = {
  title: "Features/Suggestions/SuggestChangeForm",
  component: SuggestChangeForm,
  parameters: { layout: "padded" },
  args: { account_id: "alice", product_id: "sea-ice" },
} satisfies Meta<typeof SuggestChangeForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
