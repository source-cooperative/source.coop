"use client";

import { useActionState, useCallback, useEffect, useRef, useState } from "react";
import { Button, Checkbox, Flex, Text } from "@radix-ui/themes";
import { decideSuggestions } from "@/lib/actions/suggestions";
import type { FormState } from "@/components/core/DynamicForm";

const idle: FormState<unknown> = {
  fieldErrors: {},
  data: new FormData(),
  message: "",
  success: false,
};

/** The id the ticks on suggestion cards point their `form` attribute at. */
export const BULK_FORM = "bulk-decide";

/** A tick for one suggestion, belonging to the bulk form wherever it sits in the page. */
export function SelectSuggestion({ id, label }: { id: string; label: string }) {
  return (
    // eslint-disable-next-line no-restricted-syntax -- A native checkbox is what lets it belong to the bulk form from outside it (`form=`) and be ticked for a whole group by setting `checked`; Themes' Checkbox keeps its state inside, and renders no form value outside a <form>.
    <input
      type="checkbox"
      form={BULK_FORM}
      name="suggestion_id"
      value={id}
      aria-label={label}
      style={{ width: 18, height: 18, margin: 0 }}
    />
  );
}

/** Ticks or clears every suggestion in the group around it. */
export function SelectGroup({ label }: { label: string }) {
  return (
    <Checkbox
      aria-label={label}
      onCheckedChange={(on) => {
        // The group's cards are the checkboxes inside the nearest [data-group].
        const group = document.activeElement?.closest("[data-group]");
        group
          ?.querySelectorAll<HTMLInputElement>(`input[form="${BULK_FORM}"]`)
          .forEach((box) => {
            box.checked = on === true;
          });
        document
          .getElementById(BULK_FORM)
          ?.dispatchEvent(new Event("change", { bubbles: true }));
      }}
    />
  );
}

/**
 * Accepts or rejects every ticked suggestion. Only waiting suggestions have a
 * tick. One decided in another tab meanwhile is passed over, and one whose
 * field was changed meanwhile moves to Out of date, which the message says.
 */
export function BulkDecide({
  account_id,
  product_id,
}: {
  account_id: string;
  product_id: string;
}) {
  const [state, action, pending] = useActionState(decideSuggestions, idle);
  const form = useRef<HTMLFormElement>(null);
  const [selected, setSelected] = useState(0);

  const count = useCallback(
    () =>
      setSelected(
        form.current
          ? [...form.current.elements].filter(
              (e) =>
                (e as HTMLInputElement).name === "suggestion_id" &&
                (e as HTMLInputElement).checked,
            ).length
          : 0,
      ),
    [],
  );

  useEffect(() => {
    document.addEventListener("change", count);
    return () => document.removeEventListener("change", count);
  }, [count]);

  // React resets the form once an action has run, and the decided suggestions
  // leave the list. Neither fires `change`, so the count is taken again here,
  // or the bar would go on saying how many were ticked.
  useEffect(count, [state, count]);

  return (
    <form
      ref={form}
      id={BULK_FORM}
      action={action}
      style={{
        position: "sticky",
        bottom: 16,
        background: "var(--gray-12)",
        color: "var(--gray-1)",
        padding: "12px 16px",
        display: selected || state.message ? "block" : "none",
      }}
    >
      <input type="hidden" name="account_id" value={account_id} />
      <input type="hidden" name="product_id" value={product_id} />
      <Flex align="center" gap="3" wrap="wrap">
        {!!selected && <Text weight="medium">{selected} selected</Text>}
        <Text
          size="2"
          style={{ flexGrow: 1 }}
          role={state.success ? "status" : "alert"}
        >
          {/* What the last action did shows until something is ticked again. */}
          {selected ? "Accept or reject everything ticked." : state.message}
        </Text>
        {/* The bar is dark, so the buttons are light on it rather than the
            theme's. With nothing ticked there is nothing to decide, so they
            are left out. */}
        {!!selected && (
          <>
            <Button
              type="submit"
              name="status"
              value="accepted"
              color="gray"
              style={{ background: "var(--gray-1)", color: "var(--gray-12)" }}
              disabled={pending}
            >
              Accept {selected}
            </Button>
            <Button
              type="submit"
              name="status"
              value="rejected"
              color="gray"
              disabled={pending}
            >
              Reject {selected}
            </Button>
          </>
        )}
      </Flex>
    </form>
  );
}
