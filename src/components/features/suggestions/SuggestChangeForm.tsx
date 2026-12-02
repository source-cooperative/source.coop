"use client";

import { useState } from "react";
import { DynamicForm, type FormField } from "@/components/core";
import { suggestChange } from "@/lib/actions/suggestions";

interface SuggestChangeData {
  change: string;
  value: string;
  reasoning: string;
}

const CHANGES = [
  { value: "title", label: "Change the title", hint: "The new title" },
  { value: "description", label: "Change the description", hint: "The new description" },
  { value: "doi-set", label: "Set the DOI", hint: "A bare DOI, such as 10.1234/foo.bar" },
  { value: "doi-remove", label: "Remove the DOI" },
  { value: "tag-add", label: "Add a tag", hint: "A tag on Source's list, such as new-zealand" },
  { value: "tag-remove", label: "Remove a tag", hint: "A tag the product has" },
];

/**
 * Proposes a change to a product's title, description, DOI or tags. Nothing
 * changes until someone who maintains the product accepts it.
 */
export function SuggestChangeForm({ account_id, product_id }: { account_id: string; product_id: string }) {
  const [change, setChange] = useState("");
  const chosen = CHANGES.find((c) => c.value === change);

  const fields: FormField<SuggestChangeData>[] = [
    {
      label: "What would you change?",
      name: "change",
      type: "select",
      required: true,
      placeholder: "Choose one",
      options: CHANGES.map(({ value, label }) => ({ value, label })),
      controlled: true,
      value: change,
      onValueChange: setChange,
    },
    ...(chosen?.hint
      ? [
          {
            label: "To what?",
            name: "value" as const,
            type: change === "description" ? ("textarea" as const) : ("text" as const),
            required: true,
            description: chosen.hint,
          },
        ]
      : []),
    {
      label: "Why?",
      name: "reasoning",
      type: "textarea",
      description: "Optional. Helps the maintainer decide.",
      maxLength: 2000,
    },
  ];

  return (
    <DynamicForm<SuggestChangeData>
      fields={fields}
      action={suggestChange}
      submitButtonText="Send suggestion"
      hiddenFields={{ account_id, product_id }}
    />
  );
}
