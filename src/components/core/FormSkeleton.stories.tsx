import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { FormSkeleton } from "./FormSkeleton";

/**
 * What a settings or form page shows in its content area while its data loads.
 * On the settings pages the header, selectors and side menu stay on screen and
 * only this pane is replaced. It is a heading, a line of description and a
 * stack of field-sized blocks, announced to assistive technology as a busy
 * status region with the hidden text "Loading…". Worth comparing against a real
 * form: a skeleton whose proportions do not match what replaces it produces a
 * visible jump on load.
 */
const meta = {
  title: "Components/Forms/FormSkeleton",
  component: FormSkeleton,
  parameters: { layout: "padded" },
} satisfies Meta<typeof FormSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Four fields, the default for a form page. */
export const Default: Story = {};

/** A longer form, as on a product's details page. */
export const ManyFields: Story = { args: { fieldCount: 6 } };

/** At phone width the blocks keep to the pane without overflowing it. */
export const Narrow: Story = {
  globals: { viewport: { value: "mobile1", isRotated: false } },
};
