import type { ReactNode } from "react";
import { Badge, Card, Flex, Text } from "@radix-ui/themes";
import type { PublicAccount } from "@/types";
import type { SuggestionResponse } from "@/lib/operations/suggestions";
import { ActorName } from "./ActorName";
import { Diff } from "./Diff";
import { formatObservation } from "./format";

const STATUS: Record<
  SuggestionResponse["status"],
  { label: string; color: "amber" | "green" | "gray" | "red" }
> = {
  pending: { label: "Awaiting review", color: "amber" },
  accepted: { label: "Accepted", color: "green" },
  rejected: { label: "Rejected", color: "red" },
  stale: { label: "Out of date", color: "gray" },
};

const ATTRIBUTE: Record<string, string> = {
  title: "Title",
  description: "Description",
  doi: "DOI",
  keywords: "Tags",
  providers: "Providers",
  license: "License",
};

const mono = { fontFamily: "var(--code-font-family)" };

/** The change itself: a diff for text, and a marked chip for a tag. */
function Change({
  suggestion: s,
  current,
}: {
  suggestion: SuggestionResponse;
  current?: unknown;
}) {
  const value =
    s.value === null || s.value === undefined ? "" : String(s.value);
  if (s.attribute === "keywords") {
    const adding = s.op === "append";
    return (
      <Badge
        size="2"
        color={adding ? "green" : "red"}
        variant="soft"
        style={{ alignSelf: "flex-start" }}
      >
        {adding ? "+" : "−"} {value}
      </Badge>
    );
  }
  // The product has no such field, so there is nothing to compare with.
  if (s.attribute === "providers" || s.attribute === "license") {
    return (
      <Text as="div" style={{ whiteSpace: "pre-line" }}>
        {s.attribute === "license"
          ? value
          : formatObservation("providers", s.value)}
      </Text>
    );
  }
  // With nothing to compare to (a decided suggestion), show what was asked for.
  const from = current === undefined || current === null ? "" : String(current);
  const to = s.op === "remove" ? "" : value;
  return (
    <div style={s.attribute === "doi" ? mono : undefined}>
      <Diff from={current === undefined ? "" : from} to={to} />
      {current === undefined && s.op === "remove" && (
        <Text color="gray">Remove the DOI</Text>
      )}
    </div>
  );
}

/**
 * One suggested change, as a maintainer reviews it: the change drawn as a
 * diff against what the product has now, who proposed it and why, and who
 * decided it. `actions` is where Accept and Reject go, and `select` is where a
 * checkbox for deciding several at once goes.
 */
export function SuggestionItem({
  suggestion: s,
  current,
  accounts,
  actions,
  select,
  acceptable = true,
  hideReasoning = false,
}: {
  suggestion: SuggestionResponse;
  /** What the product has now for the attribute, to compare with. */
  current?: unknown;
  accounts: Record<string, PublicAccount>;
  actions?: ReactNode;
  select?: ReactNode;
  /** False when the product has no field for the attribute yet. */
  acceptable?: boolean;
  /** True when the page already says this reason once for the whole group. */
  hideReasoning?: boolean;
}) {
  const { label, color } = STATUS[s.status];
  const stale = s.status === "stale";
  return (
    <Card style={stale ? { borderStyle: "dashed", opacity: 0.85 } : undefined}>
      <Flex direction="column" gap="3">
        <Flex justify="between" align="center" gap="3">
          <Flex align="center" gap="3">
            {select}
            <Text
              size="1"
              weight="bold"
              color="gray"
              style={{ letterSpacing: "0.08em", textTransform: "uppercase" }}
            >
              {ATTRIBUTE[s.attribute] ?? s.attribute}
            </Text>
          </Flex>
          <Badge color={color}>{label}</Badge>
        </Flex>
        {stale && (
          <Text color="gray">
            This {ATTRIBUTE[s.attribute]?.toLowerCase()} changed after it was
            suggested, so accepting it would overwrite that edit. What was asked
            for:
          </Text>
        )}
        <Change suggestion={s} current={stale ? undefined : current} />
        {/* The reasoning is the suggester's own words, so it is set as a quotation they are credited for. */}
        <blockquote
          style={{
            margin: 0,
            paddingLeft: "var(--space-3)",
            borderLeft: "3px solid var(--gray-6)",
            color: "var(--gray-11)",
          }}
        >
          {s.reasoning && !hideReasoning && (
            <Text as="p" size="2" style={{ margin: 0 }}>
              {s.reasoning}
            </Text>
          )}
          <Text as="p" size="1" style={{ margin: 0 }}>
            {s.reasoning && !hideReasoning && "— "}
            <ActorName id={s.created_by} accounts={accounts} /> ·{" "}
            <time dateTime={s.created_at}>
              {new Date(s.created_at).toLocaleDateString("en-US", {
                dateStyle: "medium",
              })}
            </time>
          </Text>
        </blockquote>
        {s.decided_by && (
          <Text size="1" color="gray">
            {s.status === "accepted" ? "Accepted" : "Rejected"} by{" "}
            <ActorName id={s.decided_by} accounts={accounts} />
            {s.decision_note && <>: {s.decision_note}</>}
          </Text>
        )}
        {actions}
      </Flex>
    </Card>
  );
}
