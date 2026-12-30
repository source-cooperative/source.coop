import type { ReactNode } from "react";
import { Tooltip } from "@radix-ui/themes";
import { exactCount, formatCount } from "@/lib/format";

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

/** A count, compact, with the exact figure in a tooltip once the two differ. */
export function Count({ n }: { n: number }) {
  const exact = exactCount(Math.round(n));
  const shown = formatCount(Math.round(n));
  return <Hint tip={exact === shown ? undefined : exact}>{shown}</Hint>;
}
