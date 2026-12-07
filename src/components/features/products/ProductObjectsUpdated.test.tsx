import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DataList, Theme } from "@radix-ui/themes";
import { useCatalog } from "@/hooks/useCatalog";
import { ProductObjectsUpdated } from "./ProductObjectsUpdated";
import { FULL } from "@/hooks/useWhen";

jest.mock("@/hooks/useCatalog", () => ({ useCatalog: jest.fn() }));
// jsdom has no ResizeObserver, which an open Radix tooltip measures with.
global.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
const catalogHook = jest.mocked(useCatalog);

const renderRow = () =>
  render(
    <Theme>
      <DataList.Root>
        <ProductObjectsUpdated accountId="org" productId="data" />
      </DataList.Root>
    </Theme>,
  );

const entry = { account_id: "org", product_id: "data" };

it("shows the local date, with the full time and how long ago and the UTC time in a tooltip", async () => {
  const updated = new Date(Date.now() - 3 * 86_400_000);
  catalogHook.mockReturnValue(new Map([["org/data", { ...entry, objects_updated_at: updated.toISOString() }]]));
  renderRow();
  expect(screen.getByText("Objects Updated")).toBeInTheDocument();
  const value = screen.getByText(updated.toLocaleDateString(undefined, { dateStyle: "medium" }));
  await userEvent.hover(value);
  const tip = (await screen.findAllByText(/\(3 days ago\) · \d{4}-\d\d-\d\d [\d:]+ UTC$/))[0];
  expect(tip).toHaveTextContent(updated.toLocaleString(undefined, FULL));
});

it("renders nothing until the catalog loads, or when it has no date", () => {
  catalogHook.mockReturnValue(undefined);
  const { container, rerender } = renderRow();
  expect(container).not.toHaveTextContent("Objects Updated");
  catalogHook.mockReturnValue(new Map([["org/data", entry]]));
  rerender(<Theme><DataList.Root><ProductObjectsUpdated accountId="org" productId="data" /></DataList.Root></Theme>);
  expect(container).not.toHaveTextContent("Objects Updated");
});
