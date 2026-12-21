import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { CodeBoundary } from "./CodeBoundary";

/**
 * A README code block that is still readable when highlighting fails.
 *
 * Highlighting runs on the server and can fail on some requests (on
 * Cloudflare Workers the highlighter's WASM compile is refused now and then).
 * The boundary then shows the code as plain text, so a README never takes the
 * rest of the product page down with it.
 */
const meta = {
  title: "Features/Markdown/CodeBoundary",
  component: CodeBoundary,
  parameters: { layout: "padded" },
} satisfies Meta<typeof CodeBoundary>;

export default meta;
type Story = StoryObj<typeof meta>;

const code = "duckdb -c \"SELECT count(*) FROM 'fwa-wetlands.parquet'\"";

/** Highlighting worked, so the block renders as its children draw it. */
export const Highlighted: Story = {
  args: {
    code,
    children: (
      <pre>
        <code style={{ color: "var(--blue-11)" }}>{code}</code>
      </pre>
    ),
  },
};

function Broken(): never {
  throw new Error("Highlighting failed");
}

/** Highlighting threw while rendering, so the code appears as plain text. */
export const PlainFallback: Story = {
  args: { code, children: <Broken /> },
};
