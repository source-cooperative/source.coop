import { Metadata } from "next";
import { notFound } from "next/navigation";
import { Flex, Heading, Text } from "@radix-ui/themes";
import { Actions } from "@/types";
import { getPageSession } from "@/lib";
import { isAuthorized } from "@/lib/api/authz";
import { productsTable } from "@/lib/clients/database";
import { actorAccounts } from "@/lib/clients/lookups-actors";
import { listSuggestions } from "@/lib/operations/suggestions";
import { DecideSuggestion, SuggestionItem } from "@/components/features/suggestions";

interface PageProps {
  params: Promise<{ account_id: string; product_id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { account_id, product_id } = await params;
  const product = await productsTable.fetchById(account_id, product_id);
  return { title: `Suggestions for ${product?.title ?? product_id}` };
}

export default async function SuggestionsPage({ params }: PageProps) {
  const { account_id, product_id } = await params;
  const [session, product] = await Promise.all([getPageSession(), productsTable.fetchById(account_id, product_id)]);
  if (!product || !isAuthorized(session, product, Actions.PutRepository)) notFound();

  const result = await listSuggestions(session, account_id, product_id, { limit: "100" });
  if (!result.ok) notFound();
  const { items } = result.value;
  const accounts = await actorAccounts(items.flatMap((s) => [s.created_by, s.decided_by]));
  const waiting = items.filter((s) => s.status === "pending" || s.status === "stale");
  const decided = items.filter((s) => s.status === "accepted" || s.status === "rejected");
  const current = (attribute: string) =>
    attribute === "title" ? product.title : attribute === "description" ? product.description : product.metadata.doi ?? null;

  const list = (rows: typeof items) =>
    rows.map((s) => (
      <SuggestionItem
        key={s.id}
        suggestion={s}
        current={current(s.attribute)}
        accounts={accounts}
        actions={
          s.status === "pending" || s.status === "stale" ? (
            <DecideSuggestion
              account_id={account_id}
              product_id={product_id}
              suggestion_id={s.id}
              stale={s.status === "stale"}
            />
          ) : undefined
        }
      />
    ));

  return (
    <Flex direction="column" gap="4">
      <Heading size="5">Awaiting review</Heading>
      {waiting.length ? list(waiting) : <Text color="gray">No suggestions are waiting.</Text>}
      {decided.length > 0 && (
        <>
          <Heading size="5" mt="4">
            Decided
          </Heading>
          {list(decided)}
        </>
      )}
    </Flex>
  );
}
