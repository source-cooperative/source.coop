import { render, screen } from "@testing-library/react";
import { DataList, Theme } from "@radix-ui/themes";
import { ProductObjectsUpdated } from "./ProductObjectsUpdated";
import { FULL } from "@/hooks/useWhen";

const renderRow = (updated?: string) =>
  render(
    <Theme>
      <DataList.Root>
        <ProductObjectsUpdated updated={updated} />
      </DataList.Root>
    </Theme>,
  );

it("shows the local date, with the full time and how long ago as its title", () => {
  const updated = new Date(Date.now() - 3 * 86_400_000);
  renderRow(updated.toISOString());
  expect(screen.getByText("Objects Updated")).toBeInTheDocument();
  const value = screen.getByTitle(/\(3 days ago\)$/);
  expect(value).toHaveTextContent(updated.toLocaleDateString(undefined, { dateStyle: "medium" }));
  expect(value.title).toContain(updated.toLocaleString(undefined, FULL));
});

it("renders nothing when the catalog has no date", () => {
  const { container } = renderRow();
  expect(container).not.toHaveTextContent("Objects Updated");
});
