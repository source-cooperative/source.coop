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
    })
  );
  if (result.success) revalidatePath(editProductSuggestionsUrl(account_id, product_id));
  return result;
}
