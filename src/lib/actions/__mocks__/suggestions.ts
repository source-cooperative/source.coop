import { fn } from "storybook/test";
import type * as Real from "../suggestions";
import type { FormState } from "@/components/core/DynamicForm";

/**
 * Storybook stand-in for the suggestion server actions. They do nothing and
 * report no state, so a story shows the form as it is before anyone submits it.
 */
const idle = (): FormState<Record<string, unknown>> => ({
  fieldErrors: {},
  data: new FormData(),
  message: "",
  success: false,
});

export const suggestChange: typeof Real.suggestChange = fn(async () => idle()).mockName("suggestChange");

export const decideSuggestion: typeof Real.decideSuggestion = fn(async () => idle()).mockName("decideSuggestion");

export const decideSuggestions: typeof Real.decideSuggestions = fn(async () => idle()).mockName("decideSuggestions");
