import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { MarkdownViewer } from "./MarkdownViewer";

/** Renders user-written markdown: READMEs, object previews and product descriptions. */
const meta = {
  title: "Features/Markdown/MarkdownViewer",
  component: MarkdownViewer,
  parameters: { layout: "padded" },
} satisfies Meta<typeof MarkdownViewer>;

export default meta;
type Story = StoryObj<typeof meta>;

const content =
  "This repository includes a **geospatial** dataset of [Places](https://overturemaps.org).\n\n# You can navigate to @tabaqat to explore our repositories.";

/** Headings keep their full size and get permalinks, as in a README. */
export const Default: Story = { args: { content } };

/**
 * A product description sits under the page title, so a `#` heading in it
 * renders as a bold line at body size instead of outshouting the title.
 */
export const FlatHeadings: Story = { args: { content, flatHeadings: true } };
