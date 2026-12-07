import type { ReactNode } from "react";
import { Tooltip } from "@radix-ui/themes";

/**
 * Wraps a value so its raw form (exact bytes, a full count, a UTC time) shows
 * in a tooltip on hover or keyboard focus. The trigger is as wide as the value,
 * so the tooltip sits over the value rather than the cell around it.
 */
export function Hint({ tip, children }: { tip?: string; children: ReactNode }) {
  if (!tip) return <>{children}</>;
  return (
    <Tooltip content={tip}>
      <span tabIndex={0}>{children}</span>
    </Tooltip>
  );
}
