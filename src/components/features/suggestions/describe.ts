import type { SuggestionResponse } from "@/lib/operations/suggestions";
import type { ProductEventResponse } from "@/lib/operations/product-events";

const quoted = (v: unknown) => `“${String(v)}”`;

/** What a suggestion asks for, as a sentence. */
export function describeSuggestion({ attribute, op, value }: Pick<SuggestionResponse, "attribute" | "op" | "value">) {
  switch (attribute) {
    case "title":
    case "description":
      return `Change the ${attribute} to ${quoted(value)}`;
    case "doi":
      return op === "remove" ? "Remove the DOI" : `Set the DOI to ${value}`;
    case "providers":
      return "Record the providers of this data";
    case "license":
      return `Record the license as ${quoted(value)}`;
    case "keywords":
      return `${op === "append" ? "Add" : "Remove"} the tag ${value}`;
  }
}

/** A recorded value as a person reads it: text quoted, a list joined, nothing as "nothing". */
export function showValue(value: unknown): string {
  if (value === null || value === undefined) return "nothing";
  if (Array.isArray(value)) return value.length ? value.join(", ") : "none";
  if (typeof value === "object") return `${Object.keys(value).length} entries`;
  return typeof value === "string" ? quoted(value) : String(value);
}

/** What a change in a product's history did, as a sentence. */
export function describeEvent({ attribute, old_value, new_value }: Pick<ProductEventResponse, "attribute" | "old_value" | "new_value">) {
  if (attribute === "product") return "Deleted the product";
  const name = attribute === "tags" ? "tags" : attribute.replace("_", " ");
  return old_value === null || old_value === undefined
    ? `Set the ${name} to ${showValue(new_value)}`
    : `Changed the ${name} from ${showValue(old_value)} to ${showValue(new_value)}`;
}
