import Link from "next/link";
import { Badge, Link as RadixLink, Table, Text } from "@radix-ui/themes";
import type { PublicAccount } from "@/types";
import type { ObservationResponse } from "@/lib/operations/observations";
import { ActorName } from "./ActorName";
import { ago, daysSince, formatObservation } from "./format";

/** An observation older than this is flagged, since the data may have moved on. */
const STALE_AFTER_DAYS = 30;

/**
 * What sources have seen in a product's data: the latest of each key, with the
 * value in the form a person reads, how long ago it was seen (flagged once
 * it is a month old), and, with `historyHref`, a link to every observation of
 * that key.
 */
export function ObservationList({
  observations,
  accounts,
  historyHref,
  now = Date.now(),
}: {
  observations: ObservationResponse[];
  accounts: Record<string, PublicAccount>;
  historyHref?: (key: string) => string;
  now?: number;
}) {
  if (!observations.length) return <Text color="gray">Nothing has been observed about this product’s data yet.</Text>;
  return (
    <Table.Root size="1">
      <Table.Header>
        <Table.Row>
          <Table.ColumnHeaderCell>Key</Table.ColumnHeaderCell>
          <Table.ColumnHeaderCell>Value</Table.ColumnHeaderCell>
          <Table.ColumnHeaderCell>Source</Table.ColumnHeaderCell>
          <Table.ColumnHeaderCell>Coverage</Table.ColumnHeaderCell>
          <Table.ColumnHeaderCell>Seen</Table.ColumnHeaderCell>
          {historyHref && <Table.ColumnHeaderCell />}
        </Table.Row>
      </Table.Header>
      <Table.Body>
        {observations.map((o) => (
          <Table.Row key={o.id}>
            <Table.RowHeaderCell>
              <Text style={{ fontFamily: "var(--code-font-family)" }}>{o.key}</Text>
            </Table.RowHeaderCell>
            <Table.Cell style={{ maxWidth: 320, overflowWrap: "anywhere" }}>{formatObservation(o.key, o.value)}</Table.Cell>
            <Table.Cell>
              <ActorName id={o.created_by} accounts={accounts} />
              <Text as="div" size="1" color="gray">
                {o.source}
              </Text>
            </Table.Cell>
            <Table.Cell>{o.coverage}</Table.Cell>
            <Table.Cell>
              <time dateTime={o.observed_at} title={new Date(o.observed_at).toLocaleString("en-US")}>
                {daysSince(o.observed_at, now) > STALE_AFTER_DAYS ? (
                  <Badge color="amber" variant="soft">{ago(o.observed_at, now)}</Badge>
                ) : (
                  ago(o.observed_at, now)
                )}
              </time>
            </Table.Cell>
            {historyHref && (
              <Table.Cell>
                <RadixLink asChild size="1">
                  <Link href={historyHref(o.key)}>History</Link>
                </RadixLink>
              </Table.Cell>
            )}
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
  );
}
