"use server";

import { revalidatePath } from "next/cache";
import { getPageSession } from "../api/utils";
import { LOGGER } from "@/lib/logging";
import { FormState } from "@/components/core/DynamicForm";
import * as ops from "@/lib/operations/suggestions";
import { OperationResult, toFormState } from "@/lib/operations/result";
import { editProductSuggestionsUrl, productUrl } from "@/lib/urls";

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "");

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
  operation: () => Promise<OperationResult<unknown>>
): Promise<FormState<unknown>> {
  try {
    return toFormState(await operation(), formData, successMessage, redirectTo);
  } catch (error) {
    LOGGER.error("Error with a product suggestion", { operation: "suggestions", error });
    return { success: false, data: formData, message: "Failed to save. Please try again.", fieldErrors: {} };
  }
}

export async function suggestChange(
  _prevState: FormState<unknown>,
  formData: FormData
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
  return run(formData, "Thanks. A maintainer will look at your suggestion.", productUrl(account_id, product_id), async () =>
    ops.createSuggestion(await getPageSession(), account_id, product_id, {
      ...change,
      value: change.op === "remove" && change.attribute === "doi" ? null : field(formData, "value"),
      reasoning: field(formData, "reasoning") || undefined,
    })
  );
}

export async function decideSuggestion(
  _prevState: FormState<unknown>,
  formData: FormData
): Promise<FormState<unknown>> {
  const account_id = field(formData, "account_id");
  const product_id = field(formData, "product_id");
  const result = await run(formData, "Decided.", undefined, async () =>
    ops.decideSuggestion(await getPageSession(), account_id, product_id, field(formData, "suggestion_id"), {
      status: field(formData, "status"),
      decision_note: field(formData, "decision_note") || undefined,
    })
  );
  if (result.success) revalidatePath(editProductSuggestionsUrl(account_id, product_id));
  return result;
}

/**
 * Decides every suggestion ticked on the review page the same way. Each goes
 * through its own transaction, so one that went out of date is left alone and
 * named in the message while the others are applied.
 */
export async function decideSuggestions(
  _prevState: FormState<unknown>,
  formData: FormData
): Promise<FormState<unknown>> {
  const account_id = field(formData, "account_id");
  const product_id = field(formData, "product_id");
  const ids = formData.getAll("suggestion_id").map(String);
  if (!ids.length) {
    return { success: false, data: formData, message: "Tick the suggestions to decide first.", fieldErrors: {} };
  }
  const status = field(formData, "status");
  const session = await getPageSession();
  const failed: string[] = [];
  for (const id of ids) {
    try {
      const r = await ops.decideSuggestion(session, account_id, product_id, id, { status });
      if (!r.ok) failed.push(id);
    } catch (error) {
      LOGGER.error("Error with a product suggestion", { operation: "suggestions", error });
      failed.push(id);
    }
  }
  revalidatePath(editProductSuggestionsUrl(account_id, product_id));
  const done = ids.length - failed.length;
  return {
    success: failed.length === 0,
    data: formData,
    message: failed.length
      ? `${done} decided; ${failed.length} could not be (out of date or already decided). Reload to see them.`
      : `${done} decided.`,
    fieldErrors: {},
  };
}
