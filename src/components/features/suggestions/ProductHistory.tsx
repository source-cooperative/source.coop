import Link from "next/link";
import { Badge, Box, Button, Flex, Text } from "@radix-ui/themes";
import type { PublicAccount } from "@/types";
import type { ProductEventResponse } from "@/lib/operations/product-events";
import { ActorName } from "./ActorName";
import { Diff } from "./Diff";
import { describeEvent } from "./describe";

const NAMES: Record<string, string> = { title: "Title", description: "Description", doi: "DOI", tags: "Tags" };

/** The attributes the filter offers; anything else is under All. */
export const HISTORY_FILTERS = ["title", "description", "doi", "tags"] as const;

const day = (at: string) => new Date(at).toLocaleDateString("en-US", { dateStyle: "long" });
const time = (at: string) => new Date(at).toLocaleTimeString("en-US", { timeStyle: "short" });

const asList = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

/** What one change did, drawn as a diff for text and as marked tags for a list. */
function Change({ event: e }: { event: ProductEventResponse }) {
  if (e.attribute === "tags") {
    const before = asList(e.old_value);
    const after = asList(e.new_value);
    return (
      <Flex gap="2" wrap="wrap">
        {after.filter((t) => !before.includes(t)).map((t) => (
          <Badge key={`+${t}`} color="green" variant="soft">+ {t}</Badge>
        ))}
        {before.filter((t) => !after.includes(t)).map((t) => (
          <Badge key={`-${t}`} color="red" variant="soft">− {t}</Badge>
        ))}
      </Flex>
    );
  }
  if (e.attribute === "title" || e.attribute === "description" || e.attribute === "doi") {
    const text = (v: unknown) => (v === null || v === undefined ? "" : String(v));
    return <Diff from={text(e.old_value)} to={text(e.new_value)} />;
  }
  return <Text>{describeEvent(e)}</Text>;
}

/** Where a change came from, when that is worth saying. */
function Source({ event: e }: { event: ProductEventResponse }) {
  if (e.source === "accepted-suggestion") return <Badge color="blue" variant="soft">Accepted suggestion</Badge>;
  if (e.source === "migration") return <Badge color="gray" variant="soft">Migration</Badge>;
  if (e.actor.startsWith("pipeline:")) return <Badge color="gray" variant="soft">Pipeline</Badge>;
  return null;
}

/** Filter chips: All, then one per attribute. Each is a link, so a filter can be shared. */
export function HistoryFilter({ current, href }: { current?: string; href: (attribute?: string) => string }) {
  const chip = (attribute: string | undefined, label: string) => (
    <Button key={label} asChild size="1" variant={current === attribute ? "solid" : "outline"} color="gray" highContrast={current === attribute}>
      <Link href={href(attribute)} aria-current={current === attribute ? "true" : undefined}>
        {label}
      </Link>
    </Button>
  );
  return (
    <Flex gap="2" wrap="wrap" role="group" aria-label="Filter the history">
      {chip(undefined, "All")}
      {HISTORY_FILTERS.map((a) => chip(a, NAMES[a]))}
    </Flex>
  );
}

/**
 * Every change made to a product, newest first, grouped by day: who made it,
 * how, and what it did. `suggestedBy` names who proposed each accepted
 * suggestion, by suggestion id.
 */
export function ProductHistory({
  events,
  accounts,
  suggestedBy = {},
}: {
  events: ProductEventResponse[];
  accounts: Record<string, PublicAccount>;
  suggestedBy?: Record<string, string>;
}) {
  if (!events.length) return <Text color="gray">No changes are recorded yet.</Text>;

  const days: { label: string; events: ProductEventResponse[] }[] = [];
  for (const e of events) {
    const label = day(e.at);
    if (days.at(-1)?.label === label) days.at(-1)!.events.push(e);
    else days.push({ label, events: [e] });
  }

  return (
    <Flex direction="column" gap="4">
      {days.map(({ label, events }) => (
        <section key={label} aria-label={label}>
          <Text as="div" size="1" weight="bold" color="gray" mb="2" style={{ letterSpacing: "0.08em", textTransform: "uppercase" }}>
            {label}
          </Text>
          <Flex direction="column" gap="3" asChild>
            <ol style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {events.map((e) => {
                const proposer = e.suggestion_id ? suggestedBy[e.suggestion_id] : undefined;
                return (
                  <li key={e.id}>
                    <Flex direction="column" gap="1">
                      <Flex gap="2" align="center" wrap="wrap">
                        <Text>
                          <ActorName id={e.actor} accounts={accounts} />{" "}
                          {e.attribute === "product"
                            ? "deleted the product"
                            : e.source === "accepted-suggestion"
                              ? "accepted a suggestion"
                              : `changed the ${NAMES[e.attribute] ?? e.attribute.replace("_", " ")}`}
                          {proposer && (
                            <>
                              {" "}from <ActorName id={proposer} accounts={accounts} />
                            </>
                          )}
                        </Text>
                        <Text size="1" color="gray">
                          <time dateTime={e.at}>{time(e.at)}</time>
                        </Text>
                        <Source event={e} />
                      </Flex>
                      <Box p="2" style={{ background: "var(--gray-2)", border: "1px solid var(--gray-5)" }}>
                        <Text as="div" size="1" weight="bold" color="gray" mb="1" style={{ letterSpacing: "0.08em", textTransform: "uppercase" }}>
                          {NAMES[e.attribute] ?? e.attribute.replace("_", " ")}
                        </Text>
                        <Change event={e} />
                      </Box>
                    </Flex>
                  </li>
                );
              })}
            </ol>
          </Flex>
        </section>
      ))}
    </Flex>
  );
}
