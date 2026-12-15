import { expect, test } from "@playwright/test";

// Needs a real browser: the bug lived in the gap between two native listeners
// on one user-initiated event, where the engine runs a microtask checkpoint.
// Events dispatched from script (jsdom, fireEvent, userEvent) never get one, so
// no unit test can see it. Playwright's keyboard sends genuine key events.
test("the first keystrokes in the account field are kept", async ({ page }) => {
  await page.goto(
    "/iframe.html?id=features-settings-memberships-invitememberform--default&viewMode=story"
  );
  await page.getByRole("button", { name: "Invite Member" }).click();

  // The dialog focuses the Account field; type without touching Role first.
  const account = page.getByRole("combobox", { name: /Account/ });
  await expect(account).toBeFocused();
  await page.keyboard.type("abc");

  await expect(account).toHaveValue("abc");
});
