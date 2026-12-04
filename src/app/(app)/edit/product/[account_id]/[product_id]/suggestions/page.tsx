import { Metadata } from "next";
import { notFound } from "next/navigation";
import { Flex, Heading, Text } from "@radix-ui/themes";
import { Actions } from "@/types";
import { getPageSession } from "@/lib";
import { isAuthorized } from "@/lib/api/authz";
import { productsTable } from "@/lib/clients/database";
import { actorAccounts } from "@/lib/clients/lookups-actors";
import { listSuggestions, UNACCEPTABLE } from "@/lib/operations/suggestions";
import {
  ActorName,
  BulkDecide,
  DecideSuggestion,
  SelectGroup,
  SelectSuggestion,
  SuggestionItem,
} from "@/components/features/suggestions";

interface PageProps {
  params: Promise<{ account_id: string; product_id: string }>;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { account_id, product_id } = await params;
  const product = await productsTable.fetchById(account_id, product_id);
  return { title: `Suggestions for ${product?.title ?? product_id}` };
}

export default async function SuggestionsPage({ params }: PageProps) {
  const { account_id, product_id } = await params;
  const [session, product] = await Promise.all([
    getPageSession(),
    productsTable.fetchById(account_id, product_id),
  ]);
  if (!product || !isAuthorized(session, product, Actions.PutRepository))
    notFound();

  // Each state on its own, so a long run of decided suggestions can't push a
  // waiting one off the page: every waiting suggestion is shown, and the
  // decided ones are the latest few.
  const states = await Promise.all(
    (["pending", "stale", "accepted", "rejected"] as const).map((status) =>
      listSuggestions(session, account_id, product_id, {
        status,
        limit: status === "accepted" || status === "rejected" ? "20" : "100",
      }),
    ),
  );
  if (states.some((r) => !r.ok)) notFound();
  const [pending, stale, accepted, rejected] = states.map((r) =>
    r.ok ? r.value.items : [],
  );
  const waiting = pending;
  const decided = [...accepted, ...rejected]
    .sort((a, b) => (b.decided_at ?? "").localeCompare(a.decided_at ?? ""))
    .slice(0, 20);
  const accounts = await actorAccounts(
    [...waiting, ...decided, ...stale].flatMap((s) => [
      s.created_by,
      s.decided_by,
    ]),
  );
  const current = (attribute: string) =>
    attribute === "title"
      ? product.title
      : attribute === "description"
        ? product.description
        : (product.metadata.doi ?? null);

  const item = (s: (typeof waiting)[number], shared?: string) => {
    const open = s.status === "pending" || s.status === "stale";
    const acceptable = !(UNACCEPTABLE as readonly string[]).includes(
      s.attribute,
    );
    return (
      <SuggestionItem
        key={s.id}
        suggestion={s}
        current={open ? current(s.attribute) : undefined}
        accounts={accounts}
        hideReasoning={!!shared && s.reasoning === shared}
        select={
          s.status === "pending" && acceptable ? (
            <SelectSuggestion
              id={s.id}
              label={`Select this ${s.attribute} suggestion`}
            />
          ) : undefined
        }
        actions={
          open ? (
            <DecideSuggestion
              account_id={account_id}
              product_id={product_id}
              suggestion_id={s.id}
              stale={s.status === "stale"}
              acceptable={acceptable}
            />
          ) : s.status === "rejected" || s.status === "accepted" ? (
            <DecideSuggestion
              account_id={account_id}
              product_id={product_id}
              suggestion_id={s.id}
              decided={s.status}
              reconsiderable={s.reconsiderable}
            />
          ) : undefined
        }
      />
    );
  };

  // Everything one source sent sits together, so a pipeline's run can be
  // looked over, and decided, as a batch.
  const groups = new Map<string, typeof waiting>();
  for (const s of waiting)
    groups.set(s.created_by, [...(groups.get(s.created_by) ?? []), s]);

  return (
    <Flex direction="column" gap="4">
      <Heading size="5">Awaiting review ({waiting.length})</Heading>
      {waiting.length === 0 && (
        <Text color="gray">No suggestions are waiting.</Text>
      )}
      {[...groups].map(([creator, rows]) => {
        // A reason every card repeats is said once, under the source's name.
        const counts = new Map<string, number>();
        for (const r of rows)
          if (r.reasoning)
            counts.set(r.reasoning, (counts.get(r.reasoning) ?? 0) + 1);
        const [common, n] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [];
        const shared = n && n > 1 ? common : undefined;
        return (
          <Flex key={creator} direction="column" data-group>
            <Flex
              align="center"
              gap="3"
              p="3"
              style={{ background: "var(--gray-3)" }}
            >
              <SelectGroup label={`Select everything from ${creator}`} />
              <Text weight="bold">
                <ActorName id={creator} accounts={accounts} />
              </Text>
              <Text size="2" color="gray">
                {rows.length} suggestion{rows.length === 1 ? "" : "s"}
              </Text>
              {shared && (
                <Text size="2" color="gray">
                  “{shared}”
                </Text>
              )}
            </Flex>
            {rows.map((s) => item(s, shared))}
          </Flex>
        );
      })}
      <BulkDecide account_id={account_id} product_id={product_id} />
      {decided.length > 0 && (
        <>
          <Heading size="5" mt="4">
            Decided
          </Heading>
          {decided.map((s) => item(s))}
        </>
      )}
      {stale.length > 0 && (
        <>
          <Heading size="5" mt="4">
            Out of date ({stale.length})
          </Heading>
          <Text color="gray" size="2">
            The field was changed after these were suggested, so accepting them
            would overwrite that change. They can be rejected, or the suggester
            can propose again.
          </Text>
          {stale.map((s) => item(s))}
        </>
      )}
    </Flex>
  );
}
