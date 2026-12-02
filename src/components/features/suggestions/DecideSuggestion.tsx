"use client";

import { useActionState } from "react";
import { Button, Flex, Text } from "@radix-ui/themes";
import { decideSuggestion } from "@/lib/actions/suggestions";
import type { FormState } from "@/components/core/DynamicForm";

const idle: FormState<unknown> = { fieldErrors: {}, data: new FormData(), message: "", success: false };

/**
 * Accept and Reject for one suggestion. A stale suggestion can only be
 * rejected, because accepting it would change a product that is no longer the
 * one it was written about.
 */
export function DecideSuggestion({
  account_id,
  product_id,
  suggestion_id,
  stale = false,
}: {
  account_id: string;
  product_id: string;
  suggestion_id: string;
  stale?: boolean;
}) {
  const [state, action, pending] = useActionState(decideSuggestion, idle);
  return (
    <form action={action}>
      <input type="hidden" name="account_id" value={account_id} />
      <input type="hidden" name="product_id" value={product_id} />
      <input type="hidden" name="suggestion_id" value={suggestion_id} />
      <Flex gap="2" align="center" wrap="wrap">
        {!stale && (
          <Button type="submit" name="status" value="accepted" size="2" highContrast disabled={pending}>
            Accept
          </Button>
        )}
        <Button type="submit" name="status" value="rejected" size="2" variant="soft" color="gray" disabled={pending}>
          Reject
        </Button>
        {state.message && !state.success && (
          <Text size="1" color="red" role="alert">
            {state.message}
          </Text>
        )}
      </Flex>
    </form>
  );
}
