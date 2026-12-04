import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { SuggestChangeForm } from "./SuggestChangeForm";

/**
 * How anyone who can read a product proposes a change to it.
 *
 * They pick what to change, and the form shows what the product has now and
 * starts the field from it, so a small edit is a small edit. As they type, a
 * preview draws their change against the current value, with removed words
 * struck through and added words marked. A counter says how many of their
 * suggestions already wait on the product. The suggestion changes nothing on
 * its own; a maintainer accepts or rejects it.
 *
 * **Pick DOI or Tags** to see the choice between setting and removing. The
 * send button does nothing here, since the server action is mocked.
 */
const meta = {
  title: "Features/Suggestions/SuggestChangeForm",
  component: SuggestChangeForm,
  parameters: { layout: "padded" },
  args: {
    account_id: "alice",
    product_id: "sea-ice",
    current: {
      title: "Sea Ice Extent",
      description:
        "Monthly sea ice extent for the Arctic and Antarctic, since 1979.",
      doi: null,
      tags: ["ocean", "polar"],
    },
    waiting: 3,
    limit: 5,
  },
} satisfies Meta<typeof SuggestChangeForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** With the limit reached, the button is off and the counter says why. */
export const TooManyWaiting: Story = { args: { waiting: 5 } };
