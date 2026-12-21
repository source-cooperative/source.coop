import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

// Types into the first text field of every story with real key events and
// expects the text to stay, so no form author has to remember to ask for it.
//
// Real events are the point. The browser runs a microtask checkpoint between
// listeners only for events the user caused, so a state update made from a
// native capture listener can re-render a controlled input with its old value
// before React's own onChange runs, and drop the keystroke. Events dispatched
// from script (jsdom, fireEvent, userEvent) never see that checkpoint;
// Playwright's keyboard sends genuine ones.
//
// Skipped: a story with no editable text field, and one with a play function,
// which types into the page itself and would race this test for the keyboard.
// A story whose field is inside a dialog gets that opened first, and while a
// dialog is open the field is looked for inside it, since the page behind a
// modal can't be clicked. A disabled trigger opens nothing, so its story is
// skipped like one with no field.
const TEXT_FIELD =
  "input:not([type]), input[type=text], input[type=email], input[type=url]," +
  "input[type=search], input[type=password], input[type=tel], textarea";

// Stories the check must never skip: forms this bug has been seen in. A story
// that starts rendering its field late would otherwise drop out of coverage
// silently.
const MUST_TYPE = new Set([
  "features-settings-memberships-invitememberform--default",
  "features-settings-data-connections-dataconnectionform--create",
  "features-settings-service-accounts-create-serviceaccountform--default",
]);

const index = JSON.parse(readFileSync("storybook-static/index.json", "utf8"));
const ids: string[] = Object.values<{ type: string; id: string; tags: string[] }>(
  index.entries
)
  .filter((entry) => entry.type === "story" && !entry.tags.includes("play-fn"))
  .map((entry) => entry.id);

for (const id of ids) {
  test(id, async ({ page }) => {
    await page.goto(`/iframe.html?id=${id}&viewMode=story`);
    // Storybook marks the iframe once the story has rendered, or failed to.
    await page.locator("body.sb-show-main, body.sb-show-errordisplay").waitFor();
    // A story that fails to render has no field, which would read as a skip.
    await expect(page.locator("body")).not.toHaveClass(/sb-show-errordisplay/);
    // A story can open a dialog from an effect a frame or two after it renders,
    // and the field to type into is the dialog's, so let the page settle first.
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
    );

    const dialog = page.getByRole("dialog");
    const editable = page.locator(":visible:enabled:not([readonly])");
    const fieldIn = (scope: Page | Locator) =>
      scope.locator(TEXT_FIELD).and(editable).first();

    const trigger = page.locator("button[aria-haspopup=dialog]:enabled").first();
    if (!(await dialog.count()) && !(await fieldIn(page).count()) && (await trigger.count())) {
      await trigger.click();
      // The story is only skipped if the dialog never opens.
      await dialog.waitFor();
    }

    const field = fieldIn((await dialog.count()) ? dialog : page);
    const found = (await field.count()) > 0;
    expect(found || !MUST_TYPE.has(id), "this story must have a text field").toBe(true);
    test.skip(!found, "no editable text field");

    await field.click();
    await field.clear();
    await page.keyboard.type("ab");
    await expect(field).toHaveValue("ab");
  });
}
