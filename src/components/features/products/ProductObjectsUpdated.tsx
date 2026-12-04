"use client";

import { DataList, Tooltip } from "@radix-ui/themes";
import { useWhen } from "@/hooks/useWhen";

/**
 * The Details card's "Objects Updated" row: when any object in the product was
 * last written, as the viewer's local date, with the full time and how long ago
 * on hover. The date comes with the page, so the row is never added after the
 * fact, and it is left out when the catalog has none for the product.
 */
export function ProductObjectsUpdated({ updated }: { updated?: string }) {
  if (!updated) return null;
  return (
    <DataList.Item>
      <DataList.Label>Objects Updated</DataList.Label>
      <DataList.Value>
        <When iso={updated} />
      </DataList.Value>
    </DataList.Item>
  );
}

function When({ iso }: { iso: string }) {
  const { text, hover } = useWhen(iso);
  return (
    <Tooltip content={hover}>
      <span title={hover}>{text}</span>
    </Tooltip>
  );
}
