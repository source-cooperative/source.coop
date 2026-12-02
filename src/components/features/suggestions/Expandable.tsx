"use client";

import { useState, type ReactNode } from "react";
import { Box, Button, Flex } from "@radix-ui/themes";

/**
 * A row that is one line until it is opened. `lead` and `trail` stay on the
 * line, around the `summary`, which gives way to `children` when it opens, so
 * what the row says is never said twice. The line wraps on a narrow screen
 * and the summary keeps at least the width of a short phrase.
 */
export function Expandable({
  lead,
  summary,
  trail,
  children,
  muted = false,
}: {
  lead?: ReactNode;
  summary: ReactNode;
  trail?: ReactNode;
  children: ReactNode;
  /** A row that can no longer be acted on, set back. */
  muted?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div
      style={{
        borderBottom: "1px solid var(--gray-5)",
        opacity: muted ? 0.85 : 1,
      }}
    >
      <Flex align="center" gap="3" wrap="wrap" py="2">
        {lead}
        <Button
          type="button"
          variant="ghost"
          color="gray"
          highContrast
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          style={{
            flex: "1 1 14rem",
            minWidth: 0,
            justifyContent: "flex-start",
            margin: 0,
            fontWeight: 400,
          }}
        >
          <span aria-hidden>{open ? "▾" : "▸"}</span>
          <span
            style={{
              minWidth: 0,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {open ? "Hide details" : summary}
          </span>
        </Button>
        {trail}
      </Flex>
      {open && (
        <Box pb="3" pl="5">
          {children}
        </Box>
      )}
    </div>
  );
}
