import { Text, VisuallyHidden } from "@radix-ui/themes";
import { wordDiff } from "./wordDiff";

const style = {
  added: { background: "var(--green-4)", color: "var(--green-11)" },
  removed: {
    background: "var(--red-4)",
    color: "var(--red-11)",
    textDecoration: "line-through",
  },
  same: {},
} as const;

/**
 * Text changed from one value to another, with the words that went marked in
 * red and struck through and the words that came in marked in green. The
 * marks are not colour alone: removed words are struck through, and a screen
 * reader is told which is which.
 */
export function Diff({ from, to }: { from: string; to: string }) {
  return (
    <Text as="div" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
      {wordDiff(from, to).map((p, i) =>
        p.kind === "same" ? (
          <span key={i}>{p.text}</span>
        ) : (
          <span key={i} style={style[p.kind]}>
            <VisuallyHidden>
              {p.kind === "added" ? "added: " : "removed: "}
            </VisuallyHidden>
            {p.text}
          </span>
        ),
      )}
    </Text>
  );
}
