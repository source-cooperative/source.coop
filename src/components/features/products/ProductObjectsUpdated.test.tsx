import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DataList, Theme } from "@radix-ui/themes";
import { useCatalog } from "@/hooks/useCatalog";
import { ProductObjectsUpdated } from "./ProductObjectsUpdated";

jest.mock("@/hooks/useCatalog", () => ({ useCatalog: jest.fn() }));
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

it("shows the local date, with the UTC time and how long ago in a tooltip", async () => {
  const updated = new Date(Date.now() - 3 * 86_400_000);
  catalogHook.mockReturnValue(new Map([["org/data", { ...entry, objects_updated_at: updated.toISOString() }]]));
  renderRow();
  expect(screen.getByText("Objects Updated")).toBeInTheDocument();
  const value = screen.getByText(updated.toLocaleDateString(undefined, { dateStyle: "medium" }));
  await userEvent.hover(value);
  const tip = (await screen.findAllByText(/^\d{4}-\d\d-\d\d [\d:]+ UTC \(3 days ago\)$/))[0];
  expect(tip).toBeInTheDocument();
});

it("renders nothing until the catalog loads, or when it has no date", () => {
  catalogHook.mockReturnValue(undefined);
  const { container, rerender } = renderRow();
  expect(container).not.toHaveTextContent("Objects Updated");
  catalogHook.mockReturnValue(new Map([["org/data", entry]]));
  rerender(<Theme><DataList.Root><ProductObjectsUpdated accountId="org" productId="data" /></DataList.Root></Theme>);
  expect(container).not.toHaveTextContent("Objects Updated");
});
