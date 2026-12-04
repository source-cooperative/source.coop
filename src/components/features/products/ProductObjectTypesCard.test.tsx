import { fireEvent, render, screen } from "@testing-library/react";
import { Theme } from "@radix-ui/themes";
import type { CatalogEntry } from "@/types/catalog";
import { ProductObjectTypesCard } from "./ProductObjectTypesCard";

const tifAndJson: CatalogEntry = {
  account_id: "org", product_id: "data", total_bytes: 2048, object_count: 4,
  exts: { tif: 1, json: 3 }, ext_bytes: { tif: 1536, json: 512 },
};

const renderCard = (entry?: CatalogEntry) => render(<ProductObjectTypesCard entry={entry} />, { wrapper: Theme });

it("shows the byte volume and object count of the whole product", () => {
  renderCard(tifAndJson);
  expect(screen.getByText("2 KB")).toBeInTheDocument();
  expect(screen.getByText("4")).toBeInTheDocument();
  expect(screen.getByRole("img")).toHaveAccessibleName("Object types by byte volume: tif 75%, json 25%");
});

it("tables each type's byte volume and object count, ordered by byte volume", () => {
  renderCard(tifAndJson);
  const rows = screen.getAllByRole("row").slice(1);
  expect(rows.map((row) => [...row.children].map((cell) => cell.textContent)))
    .toEqual([["tif", "1.5 KB", "1", "25%"], ["json", "512 B", "3", "75%"]]);
  expect(screen.getByRole("columnheader", { name: "Bytes" })).toBeInTheDocument();
  expect(screen.getByRole("columnheader", { name: "Objects" })).toBeInTheDocument();
});

it("highlights a type in both the bar and the table when either is hovered", () => {
  renderCard(tifAndJson);
  const segments = [...screen.getByRole("img").children];
  const label = screen.getByText("json");
  const row = label.closest("tr")!;

  fireEvent.mouseEnter(row);
  // Recolored, not replaced: the segment keeps its own fill's pattern.
  expect(segments[1]).toHaveClass("fill1", "hovered");
  expect(row.querySelector("[aria-hidden]")).toHaveClass("fill1", "hovered");
  expect(segments[0]).not.toHaveClass("hovered");
  fireEvent.mouseLeave(row.closest("table")!);
  expect(segments[1]).not.toHaveClass("hovered");

  fireEvent.mouseEnter(segments[1]);
  expect(label).toHaveAttribute("data-accent-color", "green");
  fireEvent.mouseLeave(screen.getByRole("img"));
  expect(label).not.toHaveAttribute("data-accent-color", "green");
});

// Without the Theme wrapper, whose own element would never be empty.
it.each([
  undefined,
  { account_id: "org", product_id: "data" },
  { account_id: "org", product_id: "data", exts: {} },
  { account_id: "org", product_id: "data", exts: { "": 0, tif: 0 } },
])("renders nothing for an entry with no displayable statistics: %j", (entry) => {
  const { container } = render(<ProductObjectTypesCard entry={entry} />);
  expect(container).toBeEmptyDOMElement();
});
