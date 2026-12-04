"use server";

import { revalidatePath } from "next/cache";
import { getPageSession } from "../api/utils";
import { LOGGER } from "@/lib/logging";
import { FormState } from "@/components/core/DynamicForm";
import * as ops from "@/lib/operations/suggestions";
import { OperationResult, toFormState } from "@/lib/operations/result";
import { editProductSuggestionsUrl, productUrl } from "@/lib/urls";

const field = (formData: FormData, name: string) =>
  String(formData.get(name) ?? "");

/** What each choice on the suggestion form asks the operation for. */
const CHANGES = {
  title: { attribute: "title", op: "replace" },
  description: { attribute: "description", op: "replace" },
  "doi-set": { attribute: "doi", op: "replace" },
  "doi-remove": { attribute: "doi", op: "remove" },
  "tag-add": { attribute: "keywords", op: "append" },
  "tag-remove": { attribute: "keywords", op: "remove" },
} as const;

async function run(
  formData: FormData,
  successMessage: string,
  redirectTo: string | undefined,
  operation: () => Promise<OperationResult<unknown>>,
): Promise<FormState<unknown>> {
  try {
    return toFormState(await operation(), formData, successMessage, redirectTo);
  } catch (error) {
    LOGGER.error("Error with a product suggestion", {
      operation: "suggestions",
      error,
    });
    return {
      success: false,
      data: formData,
      message: "Failed to save. Please try again.",
      fieldErrors: {},
    };
  }
}

export async function suggestChange(
  _prevState: FormState<unknown>,
  formData: FormData,
): Promise<FormState<unknown>> {
  const account_id = field(formData, "account_id");
  const product_id = field(formData, "product_id");
  const change = CHANGES[field(formData, "change") as keyof typeof CHANGES];
  if (!change) {
    return {
      success: false,
      data: formData,
      message: "Choose what to change",
      fieldErrors: { change: ["Choose what to change"] },
    };
  }
  return run(
    formData,
    "Thanks. A maintainer will look at your suggestion.",
    productUrl(account_id, product_id),
    async () =>
      ops.createSuggestion(await getPageSession(), account_id, product_id, {
        ...change,
        value:
          change.op === "remove" && change.attribute === "doi"
            ? null
            : field(formData, "value"),
        reasoning: field(formData, "reasoning") || undefined,
      }),
  );
}

export async function decideSuggestion(
  _prevState: FormState<unknown>,
  formData: FormData,
): Promise<FormState<unknown>> {
  const account_id = field(formData, "account_id");
  const product_id = field(formData, "product_id");
  const result = await run(formData, "Decided.", undefined, async () =>
    ops.decideSuggestion(
      await getPageSession(),
      account_id,
      product_id,
      field(formData, "suggestion_id"),
      {
        status: field(formData, "status"),
        decision_note: field(formData, "decision_note") || undefined,
      },
    ),
  );
  if (result.success)
    revalidatePath(editProductSuggestionsUrl(account_id, product_id));
  return result;
}

/**
 * Decides every suggestion ticked on the review page the same way, each in its
 * own transaction. The message says how many were decided, and how many went
 * out of date meanwhile and so moved to the Out of date section.
 */
export async function decideSuggestions(
  _prevState: FormState<unknown>,
  formData: FormData,
): Promise<FormState<unknown>> {
  const account_id = field(formData, "account_id");
  const product_id = field(formData, "product_id");
  const ids = formData.getAll("suggestion_id").map(String);
  if (!ids.length) {
    return {
      success: false,
      data: formData,
      message: "Tick the suggestions to decide first.",
      fieldErrors: {},
    };
  }
  const status =
    field(formData, "status") === "accepted" ? "accepted" : "rejected";
  try {
    const r = await ops.decideSuggestions(
      await getPageSession(),
      account_id,
      product_id,
      ids,
      status,
    );
    revalidatePath(editProductSuggestionsUrl(account_id, product_id));
    if (!r.ok)
      return {
        success: false,
        data: formData,
        message: r.message,
        fieldErrors: {},
      };
    const { decided, out_of_date, failed } = r.value;
    const message = [
      `${decided} ${status}.`,
      out_of_date &&
        `${out_of_date} went out of date and moved to Out of date below.`,
      failed && `${failed} could not be decided. Reload to see them.`,
    ]
      .filter(Boolean)
      .join(" ");
    return { success: failed === 0, data: formData, message, fieldErrors: {} };
  } catch (error) {
    LOGGER.error("Error with a product suggestion", {
      operation: "suggestions",
      error,
    });
    return {
      success: false,
      data: formData,
      message: "Failed to save. Please try again.",
      fieldErrors: {},
    };
  }
}
