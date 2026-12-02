import { Metadata } from "next";
import { notFound } from "next/navigation";
import { Flex, Heading } from "@radix-ui/themes";
import { Actions } from "@/types";
import { getPageSession } from "@/lib";
import { isAuthorized } from "@/lib/api/authz";
import { productsTable } from "@/lib/clients/database";
import { actorAccounts } from "@/lib/clients/lookups-actors";
import { listProductEvents } from "@/lib/operations/product-events";
import { listObservations } from "@/lib/operations/observations";
import { ObservationList, ProductHistory } from "@/components/features/suggestions";

interface PageProps {
  params: Promise<{ account_id: string; product_id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { account_id, product_id } = await params;
  const product = await productsTable.fetchById(account_id, product_id);
  return { title: `History of ${product?.title ?? product_id}` };
}

export default async function HistoryPage({ params }: PageProps) {
  const { account_id, product_id } = await params;
  const [session, product] = await Promise.all([getPageSession(), productsTable.fetchById(account_id, product_id)]);
  if (!product || !isAuthorized(session, product, Actions.PutRepository)) notFound();

  const [events, observations] = await Promise.all([
    listProductEvents(session, account_id, product_id, { limit: "50" }),
    listObservations(session, account_id, product_id, { limit: "50" }),
  ]);
  if (!events.ok || !observations.ok) notFound();
  const accounts = await actorAccounts([
    ...events.value.items.map((e) => e.actor),
    ...observations.value.items.map((o) => o.created_by),
  ]);

  return (
    <Flex direction="column" gap="4">
      <Heading size="5">Changes</Heading>
      <ProductHistory events={events.value.items} accounts={accounts} />
      <Heading size="5" mt="4">
        Observations
      </Heading>
      <ObservationList observations={observations.value.items} accounts={accounts} />
    </Flex>
  );
}
