import type { ReactNode } from "react";
import { Badge, Card, Flex, Text } from "@radix-ui/themes";
import type { PublicAccount } from "@/types";
import type { SuggestionResponse } from "@/lib/operations/suggestions";
import { ActorName } from "./ActorName";
import { describeSuggestion, showValue } from "./describe";

const STATUS: Record<SuggestionResponse["status"], { label: string; color: "amber" | "green" | "gray" | "red" }> = {
  pending: { label: "Awaiting review", color: "amber" },
  accepted: { label: "Accepted", color: "green" },
  rejected: { label: "Rejected", color: "red" },
  stale: { label: "Out of date", color: "gray" },
};

/**
 * One suggested change: what it asks for, what the product has now, who
 * proposed it and why, and who decided it. `actions` is where a maintainer's
 * Accept and Reject go.
 */
export function SuggestionItem({
  suggestion: s,
  current,
  accounts,
  actions,
}: {
  suggestion: SuggestionResponse;
  /** What the product has now for the attribute, to compare with. */
  current?: unknown;
  accounts: Record<string, PublicAccount>;
  actions?: ReactNode;
}) {
  const { label, color } = STATUS[s.status];
  return (
    <Card>
      <Flex direction="column" gap="2">
        <Flex justify="between" align="start" gap="3" wrap="wrap">
          <Text weight="bold">{describeSuggestion(s)}</Text>
          <Badge color={color}>{label}</Badge>
        </Flex>
        {current !== undefined && s.attribute !== "keywords" && (
          <Text size="2" color="gray">
            Now: {showValue(current)}
          </Text>
        )}
        {s.reasoning && <Text size="2">{s.reasoning}</Text>}
        <Text size="1" color="gray">
          Suggested by <ActorName id={s.created_by} accounts={accounts} /> on{" "}
          <time dateTime={s.created_at}>{new Date(s.created_at).toLocaleDateString("en-US", { dateStyle: "medium" })}</time>
          {s.decided_by && (
            <>
              . {s.status === "accepted" ? "Accepted" : "Rejected"} by{" "}
              <ActorName id={s.decided_by} accounts={accounts} />
              {s.decision_note && <>: {s.decision_note}</>}
            </>
          )}
        </Text>
        {actions}
      </Flex>
    </Card>
  );
}
