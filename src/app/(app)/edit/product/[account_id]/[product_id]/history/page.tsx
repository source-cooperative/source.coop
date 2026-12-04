import { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button, Flex, Heading, Link as RadixLink, Text } from "@radix-ui/themes";
import { Actions } from "@/types";
import { getPageSession } from "@/lib";
import { isAuthorized } from "@/lib/api/authz";
import { productsTable } from "@/lib/clients/database";
import { actorAccounts } from "@/lib/clients/lookups-actors";
import { listProductHistory } from "@/lib/operations/product-history";
import { HISTORY_KINDS, HistoryFeed, HistoryFilter } from "@/components/features/suggestions";
import { editProductHistoryUrl } from "@/lib/urls";

interface PageProps {
  params: Promise<{ account_id: string; product_id: string }>;
  searchParams: Promise<{ kind?: string; cursor?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { account_id, product_id } = await params;
  const product = await productsTable.fetchById(account_id, product_id);
  return { title: `History of ${product?.title ?? product_id}` };
}

export default async function HistoryPage({ params, searchParams }: PageProps) {
  const { account_id, product_id } = await params;
  const { kind, cursor } = await searchParams;
  const [session, product] = await Promise.all([getPageSession(), productsTable.fetchById(account_id, product_id)]);
  if (!product || !isAuthorized(session, product, Actions.PutRepository)) notFound();

  const base = editProductHistoryUrl(account_id, product_id);
  const filter = HISTORY_KINDS.find(([k]) => k === kind)?.[0];
  const href = (k?: string) => (k ? `${base}?kind=${k}` : base);

  const history = await listProductHistory(session, account_id, product_id, { kind: filter, cursor, limit: "50" });
  if (!history.ok) notFound();
  const { items, next_cursor } = history.value;
  const accounts = await actorAccounts(items.flatMap((e) => (e.suggested_by ? [e.actor, e.suggested_by] : [e.actor])));

  return (
    <Flex direction="column" gap="4">
      <Heading size="5">History</Heading>
      <HistoryFilter current={filter} href={href} />
      <HistoryFeed entries={items} accounts={accounts} />
      {next_cursor && (
        <Flex>
          <Button asChild variant="outline" color="gray">
            <Link href={`${href(filter)}${filter ? "&" : "?"}cursor=${encodeURIComponent(next_cursor)}`}>Show older</Link>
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
    </Flex>
  );
}
