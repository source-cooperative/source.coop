import { render, screen } from "@testing-library/react";
import type { HistoryEntry } from "@/lib/operations/product-history";
import { batches, HistoryFeed } from "./HistoryFeed";

const entry = (over: Partial<HistoryEntry>): HistoryEntry => ({
  kind: "observation",
  at: "2026-10-08T04:30:10.000Z",
  actor: "pipeline:github:o/r",
  field: "object_count",
  old_value: 1,
  new_value: 2,
  source: "s3-inventory",
  suggested_by: null,
  coverage: "complete",
  ...over,
});

const sizes = (entries: HistoryEntry[]) =>
  batches(entries).flatMap((d) => d.batches.map((b) => b.length));

describe("batches", () => {
  it("joins consecutive entries of one act", () => {
    expect(
      sizes([
        entry({}),
        entry({ field: "total_bytes" }),
        entry({ field: "bbox", at: "2026-10-08T04:30:50.000Z" }),
      ]),
    ).toEqual([3]);
  });

  it("splits at a different kind, actor, source or suggester", () => {
    expect(sizes([entry({}), entry({ source: "metadata-catalog" })])).toEqual([
      1, 1,
    ]);
    expect(sizes([entry({}), entry({ actor: "alice" })])).toEqual([1, 1]);
    expect(
      sizes([
        entry({ kind: "suggestion", suggested_by: "a" }),
        entry({ kind: "suggestion", suggested_by: "b" }),
      ]),
    ).toEqual([1, 1]);
  });

  it("splits at a new minute and at a new day", () => {
    expect(
      sizes([entry({}), entry({ at: "2026-10-08T04:31:00.000Z" })]),
    ).toEqual([1, 1]);
    expect(
      batches([entry({}), entry({ at: "2026-10-07T04:30:00.000Z" })]),
    ).toHaveLength(2);
  });
});

describe("HistoryFeed", () => {
  it("says who did a batch once, however many lines it has", () => {
    render(
      <HistoryFeed
        accounts={{}}
        entries={[entry({}), entry({ field: "total_bytes" })]}
      />,
    );
    expect(screen.getAllByText(/Observed/)).toHaveLength(1);
    expect(screen.getByText("object_count")).toBeInTheDocument();
    expect(screen.getByText("total_bytes")).toBeInTheDocument();
    expect(screen.getByText(/2 values measured/)).toBeInTheDocument();
  });

  it("names both people for an accepted suggestion", () => {
    render(
      <HistoryFeed
        accounts={{}}
        entries={[
          entry({
            kind: "suggestion",
            actor: "alice",
            suggested_by: "bob",
            field: "title",
            old_value: "a",
            new_value: "b",
            source: "accepted-suggestion",
          }),
        ]}
      />,
    );
    expect(screen.getByText(/Accepted/)).toBeInTheDocument();
    expect(screen.getByText(/Suggested by/)).toHaveTextContent(/bob/);
    expect(screen.getByText(/Suggested by/)).toHaveTextContent(
      /accepted by alice/,
    );
  });

  it("says in words when a value has no earlier one or was only estimated", () => {
    render(
      <HistoryFeed
        accounts={{}}
        entries={[
          entry({ old_value: null, coverage: "estimate" }),
          entry({ field: "total_bytes", coverage: "sampled" }),
        ]}
      />,
    );
    expect(
      screen.getByText(
        /No earlier value to compare with · Estimate: the source did not check everything this describes/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Sample: the source checked only part of what this describes",
      ),
    ).toBeInTheDocument();
  });

  it("says when there is nothing yet", () => {
    render(<HistoryFeed accounts={{}} entries={[]} />);
    expect(screen.getByText("Nothing has changed yet.")).toBeInTheDocument();
  });
});
