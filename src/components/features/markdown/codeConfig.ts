import { createElement, type ComponentProps } from "react";
import { Code as BrightCode } from "bright";

// Configure Bright once at module level
BrightCode.theme = {
  dark: "github-dark",
  light: "github-light",
};
BrightCode.lineNumbers = true;

/**
 * Bright's highlighter compiles Oniguruma WASM at request time, which
 * Cloudflare Workers refuses some of the time. A README's code block then
 * renders plain instead of taking the whole product page down with it.
 */
export async function Code(props: ComponentProps<typeof BrightCode>) {
  try {
    return await BrightCode(props);
  } catch {
    return createElement(
      "pre",
      null,
      createElement("code", null, props.children),
    );
  }
}
