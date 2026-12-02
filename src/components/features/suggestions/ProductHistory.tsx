import { Box, Flex, Table, Text } from "@radix-ui/themes";
import type { PublicAccount } from "@/types";
import type { ProductEventResponse } from "@/lib/operations/product-events";
import type { ObservationResponse } from "@/lib/operations/observations";
import { ActorName } from "./ActorName";
import { describeEvent } from "./describe";

const when = (at: string) => (
  <time dateTime={at}>{new Date(at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}</time>
);

/** Every change made to a product, newest first, and who made it. */
export function ProductHistory({
  events,
  accounts,
}: {
  events: ProductEventResponse[];
  accounts: Record<string, PublicAccount>;
}) {
  if (!events.length) return <Text color="gray">No changes are recorded yet.</Text>;
  return (
    <Flex direction="column" gap="3" asChild>
      <ol style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {events.map((e) => (
          <li key={e.id}>
            <Box>
              <Text as="div">{describeEvent(e)}</Text>
              <Text as="div" size="1" color="gray">
                <ActorName id={e.actor} accounts={accounts} /> · {when(e.at)}
                {e.source === "accepted-suggestion" && " · from an accepted suggestion"}
              </Text>
            </Box>
          </li>
        ))}
      </ol>
    </Flex>
  );
}

const show = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v));

/** What sources have seen in a product's data: the latest of each key. */
export function ObservationList({
  observations,
  accounts,
}: {
  observations: ObservationResponse[];
  accounts: Record<string, PublicAccount>;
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
        </Table.Row>
      </Table.Header>
      <Table.Body>
        {observations.map((o) => (
          <Table.Row key={o.id}>
            <Table.RowHeaderCell>
              <Text style={{ fontFamily: "var(--code-font-family)" }}>{o.key}</Text>
            </Table.RowHeaderCell>
            <Table.Cell style={{ maxWidth: 320, overflowWrap: "anywhere" }}>{show(o.value)}</Table.Cell>
            <Table.Cell>
              <ActorName id={o.created_by} accounts={accounts} />
              <Text as="div" size="1" color="gray">
                {o.source}
              </Text>
            </Table.Cell>
            <Table.Cell>{o.coverage}</Table.Cell>
            <Table.Cell>{when(o.observed_at)}</Table.Cell>
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
  );
}
