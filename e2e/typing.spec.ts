import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

// A baseline for every story, so no form author has to remember to ask for it:
// type into the first text field with real key events and expect the text to
// stay. A field that drops or rewrites what is typed is broken whatever form it
// sits in.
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
// A story whose field only appears after opening a dialog gets that opened
// first, and while a dialog is open the field is looked for inside it, since the
// page behind a modal can't be clicked.
const TEXT_FIELD =
  "input:not([type]), input[type=text], input[type=email], input[type=url]," +
  "input[type=search], input[type=password], input[type=tel], textarea";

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

    const editable = page.locator(":visible:enabled:not([readonly])");
    const fieldIn = (scope: Page | Locator) =>
      scope.locator(TEXT_FIELD).and(editable).first();

    if (!(await page.getByRole("dialog").count())) {
      if (!(await fieldIn(page).count())) {
        const trigger = page.locator("button[aria-haspopup=dialog]").first();
        if (await trigger.count()) {
          await trigger.click();
          // Counting fields before the dialog mounts would skip the story
          // silently, which is the one failure this test must not have.
          await page.getByRole("dialog").waitFor();
        }
      }
    }
    const dialog = page.getByRole("dialog");
    const field = fieldIn((await dialog.count()) ? dialog : page);
    test.skip(!(await field.count()), "no editable text field");

    await field.click();
    await field.clear();
    await page.keyboard.type("ab");
    await expect(field).toHaveValue("ab");
  });
}
