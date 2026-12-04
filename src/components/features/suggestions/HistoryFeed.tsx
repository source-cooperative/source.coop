import Link from "next/link";
import { Badge, Box, Flex, Text } from "@radix-ui/themes";
import type { PublicAccount } from "@/types";
import type { HistoryEntry } from "@/lib/operations/product-history";
import { ActorName } from "./ActorName";
import { Diff } from "./Diff";
import { describeEvent } from "./describe";
import { observationChange } from "./format";

const NAMES: Record<string, string> = {
  title: "Title",
  description: "Description",
  doi: "DOI",
  tags: "Tags",
};

/** The kinds the filter offers, in the order it shows them. */
export const HISTORY_KINDS = [
  ["edit", "Edits"],
  ["suggestion", "Suggestions"],
  ["observation", "Observations"],
] as const;

const LEAD = {
  suggestion: { mark: "✓", label: "Accepted", color: "green" },
  edit: { mark: "✎", label: "Edited", color: "gray" },
  observation: { mark: "◉", label: "Observed", color: "blue" },
} as const;

/** Observed values are data, so they are set as code: columns of digits line up and nothing is mistaken for prose. */
const MONO = {
  fontFamily: "var(--code-font-family)",
  fontSize: "var(--font-size-1)",
} as const;

const day = (at: string) =>
  new Date(at).toLocaleDateString("en-US", { dateStyle: "long" });
const time = (at: string) =>
  new Date(at).toLocaleTimeString("en-US", { timeStyle: "short" });
const asList = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(String) : [];

/** Entries that read as one act: the same kind, actor and source, a moment apart. */
const sameAct = (a: HistoryEntry, b: HistoryEntry) =>
  a.kind === b.kind &&
  a.actor === b.actor &&
  a.source === b.source &&
  a.suggested_by === b.suggested_by &&
  a.at.slice(0, 16) === b.at.slice(0, 16);

/** `entries` as days of batches, newest first. A lone entry is a batch of one. */
export function batches(
  entries: HistoryEntry[],
): { label: string; batches: HistoryEntry[][] }[] {
  const days: { label: string; batches: HistoryEntry[][] }[] = [];
  for (const e of entries) {
    const label = day(e.at);
    if (days.at(-1)?.label !== label) days.push({ label, batches: [] });
    const list = days.at(-1)!.batches;
    if (list.length && sameAct(list.at(-1)![0], e)) list.at(-1)!.push(e);
    else list.push([e]);
  }
  return days;
}

/** What one field did: a diff for text, marked tags for a list, old → new for an observation. */
function Change({ entry: e }: { entry: HistoryEntry }) {
  if (e.kind === "observation") {
    const c = observationChange(e.field, e.old_value, e.new_value);
    // A value of several lines (providers, boxes) is a block, with what it replaced under it.
    const block = c.to.includes("\n");
    // What a reader needs to weigh the value, on a line of its own and in words.
    const caveats = [
      c.from === null && "No earlier value to compare with",
      e.coverage === "estimate" &&
        "Estimate: the source did not check everything this describes",
      e.coverage === "sampled" &&
        "Sample: the source checked only part of what this describes",
    ].filter(Boolean);
    return (
      <Flex direction="column" gap="1" style={{ minWidth: 0 }}>
        <Text
          as="div"
          style={{ ...MONO, overflowWrap: "anywhere", whiteSpace: "pre-line" }}
        >
          {c.from !== null && !block && (
            <>
              <Text color="gray">{c.from}</Text>
              <Text color="gray" mx="1" aria-label="became">
                →
              </Text>
            </>
          )}
          {c.to}
          {c.delta && (
            <Text size="1" color="gray" ml="2">
              {c.delta}
            </Text>
          )}
        </Text>
        {block && c.from !== null && (
          <Text
            as="div"
            size="1"
            color="gray"
            style={{
              ...MONO,
              overflowWrap: "anywhere",
              whiteSpace: "pre-line",
            }}
          >
            Before:{"\n"}
            {c.from}
          </Text>
        )}
        {caveats.length > 0 && (
          <Text as="div" size="1" color="gray">
            {caveats.join(" · ")}
          </Text>
        )}
      </Flex>
    );
  }
  if (e.field === "tags") {
    const before = asList(e.old_value);
    const after = asList(e.new_value);
    return (
      <Flex gap="2" wrap="wrap">
        {after
          .filter((t) => !before.includes(t))
          .map((t) => (
            <Badge key={`+${t}`} color="green" variant="soft">
              + {t}
            </Badge>
          ))}
        {before
          .filter((t) => !after.includes(t))
          .map((t) => (
            <Badge key={`-${t}`} color="red" variant="soft">
              − {t}
            </Badge>
          ))}
      </Flex>
    );
  }
  if (e.field === "title" || e.field === "description" || e.field === "doi") {
    const text = (v: unknown) =>
      v === null || v === undefined ? "" : String(v);
    return <Diff from={text(e.old_value)} to={text(e.new_value)} />;
  }
  return (
    <Text>
      {describeEvent({
        attribute: e.field,
        old_value: e.old_value,
        new_value: e.new_value,
      })}
    </Text>
  );
}

/** Who and how, once for the batch. */
function Meta({
  batch,
  accounts,
}: {
  batch: HistoryEntry[];
  accounts: Record<string, PublicAccount>;
}) {
  const first = batch[0];
  const n = batch.length;
  const at = <time dateTime={first.at}>{time(first.at)}</time>;
  if (first.kind === "suggestion") {
    return (
      <>
        {n === 1 ? "Suggested" : `${n} suggestions`} by{" "}
        {first.suggested_by ? (
          <ActorName id={first.suggested_by} accounts={accounts} />
        ) : (
          "someone"
        )}{" "}
        · accepted by <ActorName id={first.actor} accounts={accounts} /> · {at}
      </>
    );
  }
  if (first.kind === "edit") {
    return (
      <>
        {first.source === "migration" ? "Migrated by" : "Edited directly by"}{" "}
        <ActorName id={first.actor} accounts={accounts} /> · {at}
      </>
    );
  }
  return (
    <>
      {n === 1 ? "Measured" : `${n} values measured`} by{" "}
      <ActorName id={first.actor} accounts={accounts} /> · {first.source} · {at}
    </>
  );
}

/** Filter tabs: All, then one per kind. Each is a link, so a filter can be shared. */
export function HistoryFilter({
  current,
  href,
}: {
  current?: string;
  href: (kind?: string) => string;
}) {
  const tab = (kind: string | undefined, label: string) => (
    <Link
      key={label}
      href={href(kind)}
      aria-current={current === kind ? "true" : undefined}
      style={{
        color: current === kind ? "var(--gray-12)" : "var(--gray-11)",
        borderBottom: `2px solid ${current === kind ? "var(--gray-12)" : "transparent"}`,
        padding: "0 0 6px",
        marginBottom: -1,
        textDecoration: "none",
        fontSize: "var(--font-size-2)",
      }}
    >
      {label}
    </Link>
  );
  return (
    <Flex
      gap="4"
      role="group"
      aria-label="Filter the history"
      style={{ borderBottom: "1px solid var(--gray-5)" }}
    >
      {tab(undefined, "All")}
      {HISTORY_KINDS.map(([kind, label]) => tab(kind, label))}
    </Flex>
  );
}

/**
 * Everything that changed about a product, newest first, grouped by day. One
 * line per field. Lines that read as one act (a pipeline run, a bulk accept)
 * share a batch, which says what it was and who did it once. An accepted
 * suggestion names who proposed it and who accepted it.
 */
export function HistoryFeed({
  entries,
  accounts,
}: {
  entries: HistoryEntry[];
  accounts: Record<string, PublicAccount>;
}) {
  if (!entries.length)
    return <Text color="gray">Nothing has changed yet.</Text>;
  return (
    <Flex direction="column" gap="2">
      {batches(entries).map(({ label, batches: list }) => (
        <section key={label} aria-label={label}>
          <Text
            as="div"
            size="1"
            weight="bold"
            color="gray"
            mt="3"
            mb="1"
            style={{ letterSpacing: "0.08em", textTransform: "uppercase" }}
          >
            {label}
          </Text>
          <ol style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {list.map((batch) => {
              const lead = LEAD[batch[0].kind];
              return (
                <li
                  key={`${batch[0].kind}-${batch[0].at}-${batch[0].field}`}
                  style={{
                    borderBottom: "1px solid var(--gray-4)",
                    padding: "var(--space-2) 0",
                  }}
                >
                  {/* Side by side from the small breakpoint up; stacked below it, where three columns leave the value no room. */}
                  <Flex
                    gap={{ initial: "1", sm: "3" }}
                    direction={{ initial: "column", sm: "row" }}
                    align="start"
                  >
                    <Box width={{ initial: "auto", sm: "88px" }} flexShrink="0">
                      <Text size="1" weight="bold" color={lead.color}>
                        <span aria-hidden>{lead.mark}</span> {lead.label}
                      </Text>
                    </Box>
                    <Flex
                      direction="column"
                      gap="2"
                      style={{ minWidth: 0, width: "100%" }}
                    >
                      {batch.map((e) => (
                        <Flex
                          key={`${e.field}-${e.at}`}
                          gap={{ initial: "0", sm: "2" }}
                          direction={{ initial: "column", sm: "row" }}
                          align={{ initial: "start", sm: "baseline" }}
                        >
                          <Box
                            width={{ initial: "auto", sm: "120px" }}
                            flexShrink="0"
                          >
                            <Text
                              size="1"
                              weight="bold"
                              style={
                                e.kind === "observation"
                                  ? { fontFamily: "var(--code-font-family)" }
                                  : undefined
                              }
                            >
                              {e.kind === "observation"
                                ? e.field
                                : (NAMES[e.field] ?? e.field.replace("_", " "))}
                            </Text>
                          </Box>
                          <Change entry={e} />
                        </Flex>
                      ))}
                      <Text size="1" color="gray">
                        <Meta batch={batch} accounts={accounts} />
                      </Text>
                    </Flex>
                  </Flex>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </Flex>
  );
}
