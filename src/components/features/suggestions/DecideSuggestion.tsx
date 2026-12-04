"use client";

import { useActionState, useState } from "react";
import { Button, Flex, Text, TextArea, Tooltip } from "@radix-ui/themes";
import { decideSuggestion } from "@/lib/actions/suggestions";
import type { FormState } from "@/components/core/DynamicForm";

const idle: FormState<unknown> = {
  fieldErrors: {},
  data: new FormData(),
  message: "",
  success: false,
};

/**
 * Accept and Reject for one suggestion. Reject asks for a reason first, which
 * goes to the person who suggested it. A stale suggestion can only be
 * rejected, because accepting it would overwrite a change its author never saw.
 */
export function DecideSuggestion({
  account_id,
  product_id,
  suggestion_id,
  stale = false,
  acceptable = true,
  decided,
  reconsiderable = true,
}: {
  account_id: string;
  product_id: string;
  suggestion_id: string;
  stale?: boolean;
  /** False when the product has no field for the attribute yet: only Reject is offered. */
  acceptable?: boolean;
  /** Set for a decided suggestion: the one choice is to put it back to waiting. */
  decided?: "accepted" | "rejected";
  /** False for an accepted suggestion whose field was changed since: it cannot be undone. */
  reconsiderable?: boolean;
}) {
  const [state, action, pending] = useActionState(decideSuggestion, idle);
  const [rejecting, setRejecting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const reasonId = `reason-${suggestion_id}`;
  return (
    <form action={action}>
      <input type="hidden" name="account_id" value={account_id} />
      <input type="hidden" name="product_id" value={product_id} />
      <input type="hidden" name="suggestion_id" value={suggestion_id} />
      <Flex direction="column" gap="2">
        {decided && (
          <Flex gap="2" align="center" wrap="wrap">
            {decided === "accepted" && !reconsiderable ? (
              <Tooltip content="Changed after it was accepted, so restoring it would overwrite that change. Edit it directly instead.">
                {/* A disabled button gets no pointer events, so the span carries the tooltip. */}
                <span tabIndex={0}>
                  <Button
                    type="button"
                    size="2"
                    variant="soft"
                    color="gray"
                    disabled
                  >
                    Reconsider
                  </Button>
                </span>
              </Tooltip>
            ) : decided === "accepted" && !confirming ? (
              <Button
                type="button"
                size="2"
                variant="soft"
                color="gray"
                onClick={() => setConfirming(true)}
              >
                Reconsider
              </Button>
            ) : (
              <>
                {confirming && (
                  <Text size="2" color="gray">
                    Changes it back to what it was and puts this suggestion back
                    to waiting.
                  </Text>
                )}
                <Button
                  type="submit"
                  name="status"
                  value="pending"
                  size="2"
                  variant="soft"
                  color="gray"
                  disabled={pending}
                >
                  {confirming ? "Restore and reconsider" : "Reconsider"}
                </Button>
                {confirming && (
                  <Button
                    type="button"
                    size="2"
                    variant="ghost"
                    color="gray"
                    onClick={() => setConfirming(false)}
                  >
                    Cancel
                  </Button>
                )}
              </>
            )}
            {state.message && !state.success && (
              <Text size="1" color="red" role="alert">
                {state.message}
              </Text>
            )}
          </Flex>
        )}
        {!decided && rejecting && (
          <Flex
            direction="column"
            gap="2"
            p="3"
            style={{ background: "var(--gray-3)", minWidth: "18rem" }}
          >
            <Text as="label" size="2" weight="medium" htmlFor={reasonId}>
              Why are you rejecting it?{" "}
              <Text color="gray" weight="regular">
                Sent to the person who suggested it.
              </Text>
            </Text>
            <TextArea
              id={reasonId}
              name="decision_note"
              rows={2}
              maxLength={1000}
              autoFocus
            />
          </Flex>
        )}
        {!decided && (
          <Flex gap="2" align="center" wrap="wrap">
            {!stale && !acceptable && !rejecting && (
              <Tooltip content="Unable to accept: the data model doesn't yet support this field">
                {/* A disabled button gets no pointer events, so the span carries the tooltip. */}
                <span tabIndex={0}>
                  <Button type="button" size="2" highContrast disabled>
                    Accept
                  </Button>
                </span>
              </Tooltip>
            )}
            {!stale && acceptable && !rejecting && (
              <Button
                type="submit"
                name="status"
                value="accepted"
                size="2"
                highContrast
                disabled={pending}
              >
                Accept
              </Button>
            )}
            {rejecting ? (
              <>
                <Button
                  type="submit"
                  name="status"
                  value="rejected"
                  size="2"
                  color="red"
                  disabled={pending}
                >
                  Reject with this reason
                </Button>
                <Button
                  type="button"
                  size="2"
                  variant="ghost"
                  color="gray"
                  onClick={() => setRejecting(false)}
                >
                  Cancel
                </Button>
              </>
            ) : (
              <Button
                type="button"
                size="2"
                variant="soft"
                color="gray"
                disabled={pending}
                onClick={() => setRejecting(true)}
              >
                Reject…
              </Button>
            )}
            {state.message && !state.success && (
              <Text size="1" color="red" role="alert">
                {state.message}
              </Text>
            )}
          </Flex>
        )}
      </Flex>
    </form>
  );
}
