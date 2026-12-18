"use client";

import { Component, type ReactNode } from "react";

/**
 * Shows a code block as plain text when its highlighted version fails to
 * render.
 *
 * Bright highlights in async server components, so a failure surfaces as a
 * render error in the tree below this boundary rather than as an exception
 * from `Code` itself, and only an error boundary can catch it. On Cloudflare
 * Workers the highlighter's WASM compile fails some of the time, and without
 * this the whole product page errors with it.
 */
export class CodeBoundary extends Component<
  { code: string; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <pre>
        <code>{this.props.code}</code>
      </pre>
    );
  }
}
