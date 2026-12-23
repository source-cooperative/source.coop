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

test("the publishing guide follows the selected location", async ({ page }) => {
  await page.goto("/iframe.html?id=marketing-explainer--upload&viewMode=story");
  const guide = page.frameLocator('iframe[title="Source Cooperative explained"]');
  const where = guide.locator("#where");
  await expect(where.getByRole("button", { name: "Your computer" })).toHaveAttribute("aria-pressed", "true");
  await expect(where.getByRole("link", { name: "Upload guide" })).toHaveAttribute("href", /\/upload-in-the-browser$/);
  await where.getByRole("button", { name: "Your bucket" }).focus();
  await expect(where.getByRole("link", { name: "Upload guide" })).toHaveCount(0);
  await expect(where.getByRole("link", { name: "Bucket setup guide" })).toHaveAttribute("href", /\/bring-your-own-bucket$/);
  await expect(guide.getByRole("link", { name: "Apply to publish" })).toHaveAttribute("href", /^https:\/\/forms\.gle\//);
});

test("the analytics note stays below the chart for both audiences", async ({ page }) => {
  await page.goto("/iframe.html?id=marketing-explainer--analytics&viewMode=story");
  const guide = page.frameLocator('iframe[title="Source Cooperative explained"]');
  const chart = guide.locator("#measure figure");
  const note = chart.locator("figcaption");
  await expect(chart).toBeInViewport();
  await expect(note).toHaveText("Direct bucket requests aren’t counted.");
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const role of ["anyone", "manager"]) {
      await guide.locator(`#measure [data-role="${role}"]`).focus();
      await expect(chart.locator(`[data-view="${role}"]`)).toBeVisible();
      await expect(note).toBeVisible();
      expect(await note.evaluate(el =>
        el.getBoundingClientRect().top >= el.previousElementSibling!.getBoundingClientRect().bottom
      )).toBe(true);
    }
  }
});

test("the active dot follows the section at the viewport midpoint in both directions", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(base + "/index.html");
  await page.evaluate(() => document.fonts.ready);
  for (const top of [315, -285, 315, 510]) {
    await page.locator("#storage").evaluate((el, y) => scrollBy(0, el.getBoundingClientRect().top - y), top);
    await expect(page.locator('.rail [aria-current="true"]')).toHaveAttribute("data-go", top === 510 ? "1" : "2");
  }
});

test("slides open by URL and Escape restores the current section", async ({ page }) => {
  await page.goto(base + "/index.html?slides#storage");
  // The page is drawn at a fixed size inside a stage that scales to the window.
  const stage = page.frameLocator('iframe[name="source-stage"]');
  await expect(stage.locator("#storage")).toBeVisible();
  await expect(stage.locator("header")).toBeHidden();
  await expect(stage.locator("footer")).toBeHidden();
  await page.keyboard.press("PageDown");
  await expect(stage.locator("#product")).toBeVisible();
  await expect(stage.locator("#storage")).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(page.locator('iframe[name="source-stage"]')).toHaveCount(0);
  await expect(page.locator("header")).toBeVisible();
  await expect(page.locator('.rail [aria-current="true"]')).toHaveAttribute("data-go", "3");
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
  await page.getByRole("button", { name: "RapidAI4EO" }).click();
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

test("Permissions compares roles and leads to the three visibility levels", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(base + "/accounts.html#roles");
  const matrix = page.getByRole("table", { name: "Permissions" });
  await expect(matrix.getByText("Product", { exact: true })).toBeVisible();
  await expect(matrix.getByText("Organization", { exact: true })).toBeVisible();
  await matrix.getByRole("button", { name: "Writer" }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(matrix.getByRole("button", { name: "Maintainer" })).toHaveAttribute("aria-pressed", "true");
  await page.locator("#roles").getByRole("link", { name: "Visibility" }).click();
  const levels = page.locator("#visibility dt");
  await expect(levels).toHaveText(["Public", "Unlisted", "Restricted¹"]);
  await expect(levels.first()).toBeInViewport();
});

test("product access never promotes the organization role", async ({ page }) => {
  const account_id = "alex";
  const member = { account_id, state: "member", membership_account_id: "ftw" };
  await page.route("**/api/v1/whoami", route => route.fulfill({ json: {
    account: { account_id },
    memberships: [
      { ...member, role: "read_data" },
      { ...member, product_id: "global-data-2e", role: "maintainers" },
      { ...member, membership_account_id: "fika", role: "write_data" },
      { ...member, membership_account_id: "invited-org", state: "invited", role: "owners" },
      { ...member, membership_account_id: "other-org", account_id: "other", role: "owners" },
    ],
  } }));
  await page.goto(base + "/accounts.html#roles");
  const highlighted = (name: string) => page.locator("#roles tr").filter({ hasText: name }).locator("td.role-highlight");
  await expect(highlighted("Edit details")).toHaveText("Yes");
  await expect(highlighted("Create products")).toContainText("No");
  const org = page.getByRole("combobox", { name: "Organization" });
  await expect(org.locator("option")).toHaveCount(2);
  await org.selectOption("fika");
  await expect(highlighted("Upload or edit")).toHaveText("Yes");
  await expect(highlighted("Edit details")).toContainText("No");
  await expect(page.locator("#use")).toContainText("Use your data");
  await org.selectOption("ftw");
  await expect(highlighted("Edit details")).toHaveText("Yes");
});

test("the picker is opt-in and only lists public products from the chosen account", async ({ page }) => {
  let signedIn = true;
  const calls: string[] = [];
  await page.route("**/api/v1/**", route => {
    const url = new URL(route.request().url());
    const path = url.pathname.slice("/api/v1/".length);
    calls.push(path);
    if (path === "whoami") return route.fulfill(signedIn ? { json: {
      account: { account_id: "alex" },
      memberships: [
        { account_id: "alex", membership_account_id: "fika", role: "write_data", state: "member" },
        { account_id: "alex", membership_account_id: "ftw", role: "owners", state: "revoked" },
        { account_id: "alex", membership_account_id: "planet", product_id: "rapidai4eo", role: "owners", state: "member" },
      ],
    } } : { status: 401 });
    const data = { account_id: "alex", product_id: "lake", visibility: "public", title: "Lakes" };
    if (path === "products/alex/lake") return route.fulfill({ json: data });
    if (path === "products/alex") return route.fulfill({ json: url.searchParams.has("cursor") ? {
      items: [data],
    } : {
      items: [
        { ...data, visibility: "unlisted" }, { ...data, visibility: "restricted" },
        { ...data, disabled: true }, { ...data, account_id: "other" },
      ],
      next_cursor: "more",
    } });
    return route.fulfill({ json: { items: [] } });
  });
  await page.route("https://data.source.coop/**", route => route.fulfill({ body: "<ListBucketResult/>" }));
  await page.goto(base + "/index.html");
  await expect(page.locator("#volume-chart")).toBeVisible();
  expect(calls).toEqual([]);
  await page.locator("#use").click();
  const accounts = page.locator(".picker-accounts button");
  await expect(accounts).toHaveCount(2);
  expect(calls).toEqual(["whoami"]);
  await accounts.last().click();
  await expect(page.locator("#notice")).toContainText("No public datasets");
  await page.getByText("All options", { exact: false }).click();
  await accounts.first().click();
  await expect(page.locator("#more-products")).toBeVisible();
  await expect(page.locator("#results button")).toHaveCount(1);
  await page.locator("#more-products").click();
  await page.locator("#results").getByText("Lakes").click();
  await expect(page.locator("#use")).toContainText("alex");
  await expect(page.locator("#product")).toContainText("Lakes");
  await page.locator('header nav a[href="accounts.html"]').click();
  await expect(page.locator("#roles th.role-highlight span")).toHaveText("Owner");
  await expect(page.locator("#roles tbody")).toHaveCount(1);
  expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toContain("memberships");
  signedIn = false;
  await page.locator("#use").click();
  await expect(page.locator("#roles [data-role]")).toHaveCount(5);
  await expect(accounts).toHaveCount(0);
  await expect(page.locator(".picks button")).toHaveCount(3);
});

test("a product-only role stays with that product", async ({ page }) => {
  await page.route("**/api/v1/whoami", route => route.fulfill({ json: {
    account: { account_id: "alex" },
    memberships: [
      { account_id: "alex", membership_account_id: "ftw", product_id: "global-data-2e", role: "owners", state: "member" },
      { account_id: "alex", membership_account_id: "fika", product_id: "other", role: "owners", state: "member" },
    ],
  } }));
  await page.goto(base + "/accounts.html#roles");
  await expect(page.locator("#roles th.role-highlight span")).toHaveText("Owner");
  await expect(page.locator("#roles .role-context")).toContainText("No organization role");
  await expect(page.locator("#roles select")).toHaveCount(0);
  await page.locator("#use").click();
  await page.getByRole("button", { name: "WaterNet" }).click();
  await expect(page.locator("#roles th.role-highlight span")).toHaveText("Visitor");
  await expect(page.locator("#roles h2")).toBeInViewport();
});

test("signed-in stories use sample memberships without a session", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", r => { if (r.url().includes("/api/v1/")) calls.push(r.url()); });
  for (const story of ["your-roles", "your-data"]) {
    await page.goto(`/iframe.html?id=marketing-explainer--${story}&viewMode=story`);
    const guide = page.frameLocator('iframe[title="Source Cooperative explained"]');
    if (story === "your-roles") {
      await expect(guide.locator("#roles th.role-highlight span")).toHaveText("Maintainer");
      await guide.locator("#roles select").selectOption("fika");
      await expect(guide.locator("#roles th.role-highlight span")).toHaveText("Writer");
      await guide.locator("#roles select").selectOption("planet");
      await expect(guide.locator("#roles th.role-highlight span")).toHaveText("Owner");
    } else {
      await guide.getByRole("button", { name: "Fika", exact: true }).click();
      await guide.locator("#results button").first().click();
      await expect(guide.locator("#use")).toContainText("fika");
      await guide.locator('header nav a[href="accounts.html"]').click();
      await expect(guide.locator(".role-context")).toContainText("Writer on fika/waternet");
      await expect(guide.locator("#picker")).not.toBeVisible();
    }
  }
  expect(calls).toEqual([]);
});
