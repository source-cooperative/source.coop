import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AdminAnalyticsSkeleton } from "./AdminAnalyticsSkeleton";

/**
 * What the admin analytics page shows while its traffic query runs, so that
 * clicking Analytics in the admin menu responds at once instead of staying on
 * the previous page. The admin header and side menu stay on screen and only
 * this pane is replaced. Three blocks stand in for the filters, the chart and
 * the ranking table.
 */
const meta = {
  title: "Features/Admin/AdminAnalyticsSkeleton",
  component: AdminAnalyticsSkeleton,
  parameters: { layout: "padded" },
} satisfies Meta<typeof AdminAnalyticsSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The placeholder at desktop width. */
export const Default: Story = {};

/** At phone width the blocks keep to the pane without overflowing it. */
export const Narrow: Story = {
  globals: { viewport: { value: "mobile1", isRotated: false } },
};
