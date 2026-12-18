import { expect, test } from "@playwright/test";

const base = "/-/explainer";
const stories = [
  ["overview", "overview"],
  ["publish", "where"],
  ["use-data", "viewers"],
  ["accounts", "accounts"],
  ["under-the-hood", "request"],
];

for (const [story, scene] of stories) {
  test(`explainer / ${story}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("response", r => {
      if (r.url().includes(base) && r.status() >= 400) errors.push(r.url());
    });
    await page.goto(`/iframe.html?id=marketing-explainer--${story}&viewMode=story`);
    const guide = page.frameLocator('iframe[title="Source Cooperative explained"]');
    await expect(guide.locator("#" + scene)).toBeVisible();
    await expect(guide.locator("header nav a")).toHaveCount(5);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(guide.locator("body")).toBeVisible();
    expect(await guide.locator("body").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
}

test("the active dot follows the section at the viewport midpoint in both directions", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(base + "/index.html");
  await page.evaluate(() => document.fonts.ready);
  for (const top of [315, -285, 315, 510]) {
    await page.locator("#storage").evaluate((el, y) => scrollBy(0, el.getBoundingClientRect().top - y), top);
    await expect(page.locator('.rail [aria-current="true"]')).toHaveAttribute("data-go", top === 510 ? "0" : "1");
  }
});

test("slides open by URL and Escape restores the current section", async ({ page }) => {
  await page.goto(base + "/index.html?slides#storage");
  await expect(page.locator("#storage")).toBeVisible();
  await expect(page.locator("header")).toBeHidden();
  await expect(page.locator("footer")).toBeHidden();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#product")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("header")).toBeVisible();
  await expect(page.locator("#present")).toHaveCount(0);
  await expect(page.locator('.rail [aria-current="true"]')).toHaveAttribute("data-go", "2");
});

test("a product choice carries across pages and only active memberships apply", async ({ page }) => {
  await page.route("**/api/v1/whoami", route => route.fulfill({ json: {
    account: { account_id: "reader" },
    memberships: [
      { account_id: "reader", membership_account_id: "fika", role: "write_data", state: "member" },
      { account_id: "reader", membership_account_id: "fika", role: "owners", state: "revoked" },
    ],
  } }));
  await page.goto(base + "/index.html");
  await page.locator("#use").click();
  await page.getByRole("button", { name: "WaterNet" }).click();
  await page.locator('header nav a[href="accounts.html"]').click();
  await expect(page.locator(".role-context")).toContainText("fika/waternet");
  await expect(page.locator("#roles th.role-highlight span")).toHaveText("Writer");
  await page.locator("#use").click();
  await page.locator(".picks button").first().click();
  await expect(page.locator("#roles th.role-highlight span")).toHaveText("Visitor");
});

test("hover switches cloud addresses and keyboard focus follows it", async ({ page }) => {
  await page.goto(base + "/use.html#ways");
  const buttons = page.locator(".access-clouds button");
  const address = page.locator("#direct [data-lane=cloud] .copy:visible");
  await buttons.nth(1).hover();
  await expect(address).toHaveAttribute("data-copy", /^gs:\/\//);
  await buttons.nth(2).focus();
  await expect(address).toHaveAttribute("data-copy", /^s3:\/\//);
});
