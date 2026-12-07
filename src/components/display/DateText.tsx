'use client';

import { Tooltip } from '@radix-ui/themes';
import { useWhen } from '@/hooks/useWhen';

/**
 * A date with its full time, age and UTC instant on hover. `tooltip` makes it
 * a focusable Tooltip for keyboard users; without it the hover is a plain
 * `title`, so a list of dates doesn't add a tab stop per row.
 */
export function DateText({ date, tooltip }: { date: string; tooltip?: boolean }) {
  const { text, hover } = useWhen(date);
  if (!tooltip) return <span title={hover}>{text}</span>;
  return (
    <Tooltip content={hover}>
      <span tabIndex={0}>{text}</span>
    </Tooltip>
  );
}
