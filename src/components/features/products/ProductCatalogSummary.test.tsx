import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Theme } from "@radix-ui/themes";
import { loadProductCatalogEntry } from "@/lib/catalog";
import type { CatalogEntry } from "@/types/catalog";
import { ProductCatalogSummary } from "./ProductCatalogSummary";

jest.mock("@/lib/catalog", () => ({ loadProductCatalogEntry: jest.fn() }));
const loadEntry = jest.mocked(loadProductCatalogEntry);

const tifAndJson: CatalogEntry = {
  account_id: "org", product_id: "data", total_bytes: 2048, object_count: 4,
  exts: { tif: 1, json: 3 }, ext_bytes: { tif: 1536, json: 512 },
};

// One promise per product, as the real loader's cache gives, so a re-render
// reads the same one rather than suspending again.
const renderSummary = (entry: CatalogEntry | null, productId = "data") => {
  loadEntry.mockReturnValue(Promise.resolve(entry));
  return render(<ProductCatalogSummary accountId="org" productId={productId} />, { wrapper: Theme });
};

beforeEach(() => loadEntry.mockReset());

it("asks for the current product's entry only", async () => {
  renderSummary(tifAndJson);
  expect(await screen.findByText("2 KB")).toBeInTheDocument();
  expect(loadEntry).toHaveBeenCalledWith("org", "data");
  expect(screen.getByText("4")).toBeInTheDocument();
  expect(screen.getByRole("img")).toHaveAccessibleName("Object types by byte volume: tif 75%, json 25%");
});

it("tables each type's byte volume and object count, ordered by byte volume", async () => {
  renderSummary(tifAndJson);
  await screen.findByText("2 KB");
  const rows = screen.getAllByRole("row").slice(1);
  expect(rows.map((row) => [...row.children].map((cell) => cell.textContent)))
    .toEqual([["tif", "1.5 KB", "1", "25%"], ["json", "512 B", "3", "75%"]]);
  expect(screen.getByRole("columnheader", { name: "Bytes" })).toBeInTheDocument();
  expect(screen.getByRole("columnheader", { name: "Objects" })).toBeInTheDocument();
});

it("highlights a type in both the bar and the table when either is hovered", async () => {
  renderSummary(tifAndJson);
  await screen.findByText("2 KB");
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

it("holds the card's place with a skeleton while the entry loads", () => {
  loadEntry.mockReturnValue(new Promise(() => {}));
  render(<ProductCatalogSummary accountId="org" productId="data" />, { wrapper: Theme });
  expect(screen.getByText("Object types")).toBeInTheDocument();
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
});

// Without the Theme wrapper, whose own element would never be empty.
const renderBare = (entry: CatalogEntry | null) => {
  loadEntry.mockReturnValue(Promise.resolve(entry));
  return render(<ProductCatalogSummary accountId="org" productId="data" />);
};

it("renders nothing once it loads with no entry", async () => {
  const { container } = renderBare(null);
  await waitFor(() => expect(container).toBeEmptyDOMElement());
});

it.each([
  {},
  { exts: {} },
  { exts: { "": 0, tif: 0 } },
])("renders nothing for an entry with no displayable statistics: %j", async (statistics) => {
  const { container } = renderBare({ account_id: "org", product_id: "data", ...statistics });
  await waitFor(() => expect(container).toBeEmptyDOMElement());
});

it("loads the next product's entry when navigating between products", async () => {
  const view = renderSummary({ account_id: "org", product_id: "data", object_count: 2 });
  expect(await screen.findByText("2")).toBeInTheDocument();
  loadEntry.mockReturnValue(Promise.resolve({ account_id: "org", product_id: "next", object_count: 3 }));
  view.rerender(<ProductCatalogSummary accountId="org" productId="next" />);
  expect(await screen.findByText("3")).toBeInTheDocument();
  expect(screen.queryByText("2")).not.toBeInTheDocument();
});
