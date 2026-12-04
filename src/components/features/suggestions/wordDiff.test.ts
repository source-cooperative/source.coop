import { wordDiff } from "./wordDiff";

describe("wordDiff", () => {
  it("marks only the words that changed", () => {
    expect(wordDiff("one two three", "one 2 three")).toEqual([
      { kind: "same", text: "one " },
      { kind: "removed", text: "two" },
      { kind: "added", text: "2" },
      { kind: "same", text: " three" },
    ]);
  });

  it("treats punctuation as its own word", () => {
    expect(wordDiff("Sea Ice Extent", "Sea Ice Extent, monthly")).toEqual([
      { kind: "same", text: "Sea Ice Extent" },
      { kind: "added", text: ", monthly" },
    ]);
  });

  it("shows a whole new value as added, and a removed one as removed", () => {
    expect(wordDiff("", "new")).toEqual([{ kind: "added", text: "new" }]);
    expect(wordDiff("old", "")).toEqual([{ kind: "removed", text: "old" }]);
  });

  it("finds nothing in identical text", () => {
    expect(wordDiff("same words", "same words")).toEqual([{ kind: "same", text: "same words" }]);
  });
});
