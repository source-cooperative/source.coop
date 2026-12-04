import { describeEvent, describeSuggestion, showValue } from "./describe";

const event = (attribute: string, old_value: unknown, new_value: unknown) =>
  ({ attribute, old_value, new_value }) as never;

test("a suggestion reads as what it asks for", () => {
  expect(describeSuggestion({ attribute: "title", op: "replace", value: "New" })).toBe("Change the title to “New”");
  expect(describeSuggestion({ attribute: "doi", op: "remove", value: null })).toBe("Remove the DOI");
  expect(describeSuggestion({ attribute: "doi", op: "replace", value: "10.1234/x" })).toBe("Set the DOI to 10.1234/x");
  expect(describeSuggestion({ attribute: "keywords", op: "append", value: "ocean" })).toBe("Add the tag ocean");
  expect(describeSuggestion({ attribute: "keywords", op: "remove", value: "ocean" })).toBe("Remove the tag ocean");
});

test("a value is shown the way a person reads it", () => {
  expect(showValue(null)).toBe("nothing");
  expect(showValue([])).toBe("none");
  expect(showValue(["a", "b"])).toBe("a, b");
  expect(showValue({ x: 1 })).toBe("1 entries");
  expect(showValue("hi")).toBe("“hi”");
  expect(showValue(true)).toBe("true");
});

test("a change in the history says what it did", () => {
  expect(describeEvent(event("title", "A", "B"))).toBe("Changed the title from “A” to “B”");
  expect(describeEvent(event("primary_mirror", null, "c"))).toBe("Set the primary mirror to “c”");
  expect(describeEvent(event("tags", ["a"], ["a", "b"]))).toBe("Changed the tags from a to a, b");
  expect(describeEvent(event("product", "a/p", null))).toBe("Deleted the product");
});
