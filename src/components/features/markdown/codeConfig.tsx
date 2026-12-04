import type { ComponentProps } from "react";
import { Code as BrightCode } from "bright";
import { CodeBoundary } from "./CodeBoundary";

// Configure Bright once at module level
BrightCode.theme = {
  dark: "github-dark",
  light: "github-light",
};
BrightCode.lineNumbers = true;

/** A highlighted code block that falls back to plain text if highlighting fails. */
export function Code(props: ComponentProps<typeof BrightCode>) {
  return (
    <CodeBoundary code={String(props.children)}>
      <BrightCode {...props} />
    </CodeBoundary>
  );
}
