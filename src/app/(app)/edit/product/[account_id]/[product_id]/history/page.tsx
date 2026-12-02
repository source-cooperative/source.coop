import { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button, Flex, Heading, Link as RadixLink, Text } from "@radix-ui/themes";
import { Actions } from "@/types";
import { getPageSession } from "@/lib";
import { isAuthorized } from "@/lib/api/authz";
import { productsTable, suggestionsTable } from "@/lib/clients/database";
import { actorAccounts } from "@/lib/clients/lookups-actors";
import { listProductEvents } from "@/lib/operations/product-events";
import { listObservations } from "@/lib/operations/observations";
import { HISTORY_FILTERS, HistoryFilter, ObservationList, ProductHistory } from "@/components/features/suggestions";
import { editProductHistoryUrl } from "@/lib/urls";

interface PageProps {
  params: Promise<{ account_id: string; product_id: string }>;
  searchParams: Promise<{ attribute?: string; cursor?: string; key?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { account_id, product_id } = await params;
  const product = await productsTable.fetchById(account_id, product_id);
  return { title: `History of ${product?.title ?? product_id}` };
}

export default async function HistoryPage({ params, searchParams }: PageProps) {
  const { account_id, product_id } = await params;
  const { attribute, cursor, key } = await searchParams;
  const [session, product] = await Promise.all([getPageSession(), productsTable.fetchById(account_id, product_id)]);
  if (!product || !isAuthorized(session, product, Actions.PutRepository)) notFound();

  const base = editProductHistoryUrl(account_id, product_id);
  const filter = HISTORY_FILTERS.find((a) => a === attribute);
  const href = (a?: string) => (a ? `${base}?attribute=${a}` : base);

  const [events, observations] = await Promise.all([
    listProductEvents(session, account_id, product_id, { limit: "50", cursor }),
    listObservations(session, account_id, product_id, key ? { key, limit: "50" } : { limit: "50" }),
  ]);
  if (!events.ok || !observations.ok) notFound();

  const shown = filter ? events.value.items.filter((e) => e.attribute === filter) : events.value.items;
  const suggestionIds = [...new Set(shown.flatMap((e) => (e.suggestion_id ? [e.suggestion_id] : [])))];
  const suggestedBy = Object.fromEntries(
    (await Promise.all(suggestionIds.map((id) => suggestionsTable.get(id))))
      .filter((s) => s !== null)
      .map((s) => [s.id, s.created_by])
  );
  const accounts = await actorAccounts([
    ...shown.map((e) => e.actor),
    ...Object.values(suggestedBy),
    ...observations.value.items.map((o) => o.created_by),
  ]);

  return (
    <Flex direction="column" gap="4">
      <Heading size="5">Changes</Heading>
      <HistoryFilter current={filter} href={href} />
      <ProductHistory events={shown} accounts={accounts} suggestedBy={suggestedBy} />
      {events.value.next_cursor && (
        <Flex>
          <Button asChild variant="outline" color="gray">
            <Link href={`${href(filter)}${filter ? "&" : "?"}cursor=${encodeURIComponent(events.value.next_cursor)}`}>
              Show older
            </Link>
          </Button>
        </Flex>
      )}
      {cursor && (
        <Text size="2">
          <RadixLink asChild>
            <Link href={href(filter)}>Back to the newest</Link>
          </RadixLink>
        </Text>
      )}

      <Heading size="5" mt="4">
        {key ? (
          <>
            Observations of <code>{key}</code>
          </>
        ) : (
          "Observations"
        )}
      </Heading>
      {key && (
        <Text size="2">
          <RadixLink asChild>
            <Link href={base}>All keys</Link>
          </RadixLink>
        </Text>
      )}
      <ObservationList
        observations={observations.value.items}
        accounts={accounts}
        historyHref={key ? undefined : (k) => `${base}?key=${encodeURIComponent(k)}`}
      />
    </Flex>
  );
}
