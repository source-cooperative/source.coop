import { expect, test } from "@playwright/test";

const base = "/-/explainer";
const stories = [
  ["overview", "overview"],
  ["publish", "where"],
  ["use-data", "viewers"],
  ["accounts", "accounts"],
  ["under-the-hood", "parts"],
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
    const redundant = await guide.locator("main > .scene").evaluateAll(sections =>
      sections.slice(1).filter((next, i) =>
        sections[i].querySelector(`:scope > a[href="#${next.id}"]`),
      ).map(next => next.id),
    );
    expect(redundant).toEqual([]);
    await expect(guide.locator("header nav a")).toHaveCount(5);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(guide.locator("body")).toBeVisible();
    expect(await guide.locator("body").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
}

test("Analytics uses the same plain selection outline as Contents", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(base + "/index.html#product");
  const tour = page.locator("#product .tour");
  const selected = tour.locator(".panel.is-sel");
  await tour.getByRole("button", { name: "Contents" }).click();
  const outline = await selected.evaluate(el => getComputedStyle(el).boxShadow);
  expect(outline).not.toBe("none");
  await tour.getByRole("button", { name: "Analytics" }).click();
  await expect(selected).toHaveAttribute("data-part", "analytics");
  await expect(selected).toHaveCSS("box-shadow", outline);
  await expect(selected).toHaveCSS("background-image", "none");
});

test("Icechunk plots temperatures on a zoomable map and Parquet keeps its table", async ({ page }) => {
  await page.goto("/iframe.html?id=marketing-explainer--icechunk&viewMode=story");
  const guide = page.frameLocator('iframe[title="Source Cooperative explained"]');
  const ocean = guide.getByRole("article", { name: "Icechunk" });
  const points = ocean.getByRole("img", { name: /NOAA sea surface temperature/ }).locator("circle");
  await expect(points).toHaveCount(160);
  await points.last().hover();
  await expect(ocean.locator(".reading")).toHaveText("2.3 °C");
  await ocean.getByRole("button", { name: "Zoom in" }).click();
  await expect(ocean.getByRole("button", { name: /Reset view/ })).toHaveText("125%");
  await guide.getByRole("button", { name: "Parquet", exact: true }).click();
  await expect(guide.getByRole("table")).toBeVisible();
  await guide.getByRole("button", { name: "Cloud-optimized GeoTIFF" }).click();
  await expect(guide.locator('[data-sample="elevation"] .code-link code')).toHaveText(".tif");
});

test.describe("Icechunk on touch screens", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test("a temperature stays visible after tapping a point", async ({ page }) => {
    await page.goto(base + "/use.html");
    await page.getByRole("button", { name: "Icechunk" }).tap();
    const ocean = page.getByRole("article", { name: "Icechunk" });
    await ocean.locator(".ocean-map circle").last().tap();
    await expect(ocean.locator(".reading")).toBeVisible();
    await ocean.getByRole("button", { name: "Zoom in" }).tap();
    await expect(ocean.locator(".reading")).toBeHidden();
  });
});

test("the New Year marker follows January 1 and expires even on a saved chart", async ({ page }) => {
  await page.route("**/daily-usage.json", route => route.fulfill({ status: 404 }));
  await page.clock.install({ time: new Date("2027-01-29T23:59:30Z") });
  await page.goto(base + "/index.html");
  const marker = page.locator(".volume-new-year");
  const update = (start: string, end: string) => page.evaluate(({ start, end }) => {
    const checked = new Date(Date.parse(end) + 86400000).toISOString();
    const platform = {
      start, end, checked, products: 1, bytes: 2800, requests: 28,
      dailyBytes: Array(28).fill(100), dailyRequests: Array(28).fill(1),
    };
    window.dispatchEvent(new CustomEvent("platformusage", { detail: { platform, state: "ready" } }));
  }, { start, end });
  await update("2026-12-04", "2026-12-31");
  await expect(marker).toBeHidden();
  for (const [start, end] of [["2026-12-05", "2027-01-01"], ["2027-01-01", "2027-01-28"]]) {
    await update(start, end);
    await expect(marker).toBeVisible();
    const x = await marker.evaluate(el => parseFloat(getComputedStyle(el, "::after").left));
    await page.locator("#volume-chart").hover({ position: { x, y: 10 } });
    await expect(page.locator(".volume-day")).toHaveText("1 Jan");
  }
  await page.clock.fastForward(31000);
  await expect(marker).toBeHidden();
});

test("Storybook shows the New Year marker on a short screen", async ({ page }) => {
  await page.setViewportSize({ width: 780, height: 400 });
  await page.goto("/iframe.html?id=marketing-explainer--new-year&viewMode=story");
  const guide = page.frameLocator('iframe[title="Source Cooperative explained"]');
  await expect(guide.getByText("Happy New Year!")).toBeVisible();
  const marker = guide.locator(".volume-new-year");
  const line = await marker.evaluate(el => {
    const { width, left } = getComputedStyle(el, "::after");
    return { width, left };
  });
  expect(line.width).toBe("1px");
  await guide.locator("#volume-chart").hover({ position: { x: parseFloat(line.left), y: 10 } });
  await expect(guide.locator(".volume-day")).toHaveText("1 Jan");
});

test("the overview shows 28 completed UTC days, including a zero on the last day", async ({ page }) => {
  await page.route("**/daily-usage.json", route => route.fulfill({ status: 404 }));
  await page.goto(base + "/index.html");
  const chart = page.locator("#volume-chart");
  await expect(page.locator("#gain").getByRole("button", { name: "Analytics" })).toBeVisible();
  await expect(page.locator(".volume-span")).toHaveText("over the last 28 days", { timeout: 2000 });
  await expect(chart).toHaveAttribute("aria-valuemax", "28");
  await page.evaluate(() => {
    const platform = {
      start: "2026-12-05", end: "2027-01-01", checked: "2027-01-02T00:05:00Z",
      products: 1, bytes: 2700, requests: 27,
      dailyBytes: [...Array(27).fill(100), 0], dailyRequests: [...Array(27).fill(1), 0],
    };
    window.dispatchEvent(new CustomEvent("platformusage", { detail: { platform, state: "ready" } }));
  });
  await expect(chart).toHaveAttribute("aria-label", /5 Dec – 1 Jan 2027/);
  await expect(page.locator(".volume-span")).toHaveText("over the last 28 days");
  await chart.focus();
  await page.keyboard.press("End");
  await expect(chart).toHaveAttribute("aria-valuenow", "28");
  await expect(page.locator(".volume-day")).toHaveText("1 Jan");
  await expect(page.locator("#volume-requests")).toHaveText("0");
});

test("Under the hood follows the selected product through one architecture diagram", async ({ page }) => {
  await page.goto(base + "/hood.html");
  await expect(page.locator("main .scene")).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "How Source works" })).toBeVisible();
  await expect(page.locator(".rail")).toBeHidden();
  const graph = page.locator("#architecture");
  await expect(graph).toHaveAttribute("data-route-view", "0");
  await expect(graph.locator(".cloud-marks img")).toHaveCount(3);
  await page.locator("#use").click();
  await page.getByRole("button", { name: "RapidAI4EO" }).click();
  await page.getByRole("button", { name: "Product details" }).click();
  await expect(graph.locator('[data-id="database"] .part-example')).toContainText("planet/rapidai4eo");
  await page.keyboard.press("ArrowRight");
  await expect(graph).toHaveAttribute("data-route-view", "2");
  const object = graph.locator('[data-id="storage"] .part-example');
  await expect(object).toBeVisible();
  await expect(object).toContainText("Azure");
  await page.getByRole("button", { name: "Code", exact: true }).click();
  await expect(graph.getByRole("link", { name: /Lookup/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(graph).toHaveAttribute("data-route-view", "2");
  await page.setViewportSize({ width: 320, height: 640 });
  const proxy = graph.locator('[data-id="proxy"] b:visible');
  await expect(proxy).toHaveText("data.source.coop");
  await page.evaluate(() => document.fonts.ready);
  expect(await proxy.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test("architecture controls stay in the header and keep the diagram still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(base + "/hood.html");
  await page.evaluate(() => document.fonts.ready);
  const choices = page.getByRole("group", { name: "Trace a path" });
  const graph = page.locator("#architecture");
  for (const [width, height] of [[1800, 954], [1440, 900], [773, 480], [390, 844], [320, 640]]) {
    await page.setViewportSize({ width, height });
    const buttons = (await choices.boundingBox())!;
    const initial = (await graph.boundingBox())!;
    expect(buttons.y + buttons.height).toBeLessThan(initial.y);
    if (width === 1800) {
      const logo = (await page.locator("header .home-link").boundingBox())!;
      const picker = (await page.locator("header #use").boundingBox())!;
      expect(initial.x).toBeCloseTo(logo.x, 0);
      expect(initial.x + initial.width).toBeCloseTo(picker.x + picker.width, 0);
      expect(initial.y - buttons.y - buttons.height).toBeGreaterThan(48);
    }
    const heading = (await page.locator("#parts .heading").boundingBox())!;
    expect(buttons.x).toBeCloseTo(heading.x, 0);
    expect(buttons.y + buttons.height).toBeCloseTo(heading.y + heading.height - 1, 0);
    expect(heading.width).toBeCloseTo(initial.width, 0);
    for (const i of [1, 2, 0]) {
      const choice = choices.getByRole("button").nth(i);
      await choice.hover();
      await expect(choice).toHaveAttribute("aria-pressed", "true");
      await expect(graph).toHaveAttribute("data-route-view", String(i));
      expect(await graph.boundingBox()).toEqual(initial);
    }
  }
  await page.getByRole("button", { name: "Code", exact: true }).click();
  await page.keyboard.press("Tab");
  await expect(graph).toHaveAttribute("data-route-view", "code");
  await expect(graph.getByRole("link", { name: /Lookup/ })).toBeVisible();
});

test("architecture slides step through both paths and back", async ({ page }) => {
  await page.goto(base + "/hood.html?slides");
  const graph = page.frameLocator('iframe[name="source-stage"]').locator("#architecture");
  await expect(graph).toHaveAttribute("data-route-view", "0");
  for (const [key, view] of [["PageDown", "1"], ["PageDown", "2"], ["PageUp", "1"], ["PageUp", "0"]]) {
    await page.keyboard.press(key);
    await expect(graph).toHaveAttribute("data-route-view", view);
  }
});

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

test("analytics keeps both roles above the chart and the scope below it", async ({ page }) => {
  await page.goto("/iframe.html?id=marketing-explainer--analytics&viewMode=story");
  const guide = page.frameLocator('iframe[title="Source Cooperative explained"]');
  const chart = guide.locator("#measure figure");
  const note = chart.locator("figcaption");
  await expect(chart).toBeInViewport();
  for (const width of [820, 779, 1100, 1101, 1440, 390, 375, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const picker = guide.locator("#measure .role-picker");
    const start = await picker.evaluate(el => el.getBoundingClientRect().top + scrollY);
    for (const role of ["anyone", "manager"]) {
      await guide.locator(`#measure [data-role="${role}"]`).focus();
      await expect(chart.locator(`[data-view="${role}"]`)).toBeVisible();
      expect(await chart.evaluate(el =>
        el.previousElementSibling!.getBoundingClientRect().bottom <= el.getBoundingClientRect().top
      )).toBe(true);
      expect(await picker.evaluate(el => el.getBoundingClientRect().top + scrollY)).toBeCloseTo(start, 0);
      expect(await chart.locator(".stat b, .slot, .usage-title").evaluateAll(items =>
        items.every(el => el.scrollWidth <= el.clientWidth + 1)
      )).toBe(true);
      await expect(note).toContainText("direct bucket access");
      await expect(note).toBeVisible();
      const gap = await note.evaluate(el =>
        el.getBoundingClientRect().top - el.previousElementSibling!.getBoundingClientRect().bottom
      );
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThan(20);
    }
  }
});

test.describe("analytics on touch screens", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test("tap the question mark for help and tap outside to dismiss", async ({ page }) => {
    await page.goto(base + "/publish.html#measure");
    const help = page.getByRole("button", { name: "How are these stats counted?" });
    const tip = page.locator("#measure [role=tooltip]");
    await help.tap();
    await expect(tip).toBeVisible();
    await page.locator("#measure h2").tap();
    await expect(tip).toBeHidden();
  });
});

test("analytics help explains the current view on hover and keyboard focus", async ({ page }) => {
  await page.goto(base + "/publish.html#measure");
  const help = page.getByRole("button", { name: "How are these stats counted?" });
  const tip = page.locator("#measure [role=tooltip]");
  await expect(tip).toBeHidden();
  await help.hover();
  await expect(tip).toBeVisible();
  await expect(tip).toContainText("Downloads");
  await page.keyboard.press("Escape");
  await expect(tip).toBeHidden();
  await page.mouse.move(0, 0);
  await page.locator("#measure [data-role=manager]").focus();
  await help.focus();
  await expect(tip).toBeVisible();
  await expect(tip).toContainText("IP");
  await page.keyboard.press("Shift+Tab");
  await expect(tip).toBeHidden();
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

test("Access data keeps the selected Source tool when switching cloud providers", async ({ page }) => {
  await page.goto("/iframe.html?id=marketing-explainer--access-data&viewMode=story");
  const ways = page.frameLocator('iframe[title="Source Cooperative explained"]').locator("#ways");
  const tools = ways.getByRole("group", { name: "Via Source" });
  const address = ways.locator("[data-lane=cloud] .copy:visible");
  const command = ways.getByRole("button", { name: "Copy curl command" });
  await expect(tools.getByRole("button", { name: "Upload" })).toHaveCount(0);
  await tools.getByRole("button", { name: "curl" }).hover();
  await expect(command).toHaveAttribute("data-copy", /^curl .*data\.source\.coop\//);
  const initialCommand = await command.getAttribute("data-copy");
  await ways.getByRole("button", { name: "Google Cloud" }).hover();
  await expect(ways.getByRole("heading", { name: "Direct from Google Cloud" })).toBeVisible();
  await expect(address).toHaveAttribute("data-copy", /^gs:\/\//);
  await ways.getByRole("button", { name: "AWS S3" }).focus();
  await expect(ways.locator("figcaption [data-example]:visible")).toHaveText("AWS S3 permissions · Not counted in Source Analytics");
  await expect(address).toHaveAttribute("data-copy", /^s3:\/\//);
  await expect(command).toHaveAttribute("data-copy", /^curl /);
  expect(await command.getAttribute("data-copy")).not.toBe(initialCommand);
});

test("only AWS CLI shows the restricted access link below the command", async ({ page }) => {
  await page.goto(base + "/use.html#ways");
  const ways = page.locator("#ways");
  const aws = ways.getByRole("button", { name: "AWS CLI", exact: true });
  const link = ways.locator("figcaption").getByRole("link", { name: "Source CLI" });
  await expect(ways.getByRole("button", { name: "Source CLI", exact: true })).toHaveCount(0);
  await expect(link).toBeHidden();
  await aws.hover();
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", "https://docs.source.coop/upload-with-the-cli");
  await link.hover();
  await expect(ways.getByRole("button", { name: "Copy AWS CLI command" })).toHaveAttribute("data-copy", /^aws s3 cp .* --no-sign-request$/);
  await ways.getByRole("button", { name: "Google Cloud" }).focus();
  await expect(link).toBeVisible();
  await ways.getByRole("button", { name: "GDAL", exact: true }).hover();
  await expect(link).toBeHidden();
  await aws.press("Enter");
  await expect(link).toBeFocused();
});

test("access captions link to the permissions and analytics sections", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(base + "/use.html#ways");
  const notes = page.locator("#ways figcaption");
  await expect(notes.first()).toHaveText("Source permissions · Counted in Source Analytics", { useInnerText: true });
  await expect(notes.getByRole("link", { name: "Source Analytics" })).toHaveCount(2);
  await notes.getByRole("link", { name: "Source permissions" }).click();
  await expect(page.locator("#roles h2")).toBeInViewport();
  await page.goBack();
  await notes.last().getByRole("link", { name: "Source Analytics" }).click();
  await expect(page.locator("#measure h2")).toBeInViewport();
});

test("the Source logo stays small in split view even without the access styles", async ({ page }) => {
  await page.goto(base + "/use.html#ways");
  await page.setViewportSize({ width: 779, height: 900 });
  const ways = page.locator("#ways");
  await ways.getByRole("button", { name: "Google Cloud" }).hover();
  const logo = ways.getByRole("heading", { name: "Via Source" }).locator("img");
  await expect(logo).toBeVisible();
  expect(await logo.evaluate(img => img.clientWidth)).toBeLessThanOrEqual(32);
  await page.locator('link[href^="pages/use.css"]').evaluate(el => el.remove());
  expect(await logo.evaluate(img => img.clientWidth)).toBeLessThanOrEqual(32);
});

test("only read-only connections explain how publishing works", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(base + "/publish.html#connection");
  const connection = page.locator("#connection");
  const hint = connection.getByRole("button", { name: "What does read only mean?" });
  await hint.hover();
  await expect(connection.getByRole("tooltip")).toContainText("publish existing files");
  await page.keyboard.press("Escape");
  await expect(connection.getByRole("tooltip")).toBeHidden();
  await connection.getByRole("button", { name: "AWS S3" }).focus();
  await connection.getByRole("combobox").selectOption({ label: "Fields of The World · ftw/global-data-2e/" });
  await expect(connection.getByText("Writable")).toBeVisible();
  await expect(hint).toHaveCount(0);
  await connection.getByRole("button", { name: "Google Cloud" }).focus();
  await hint.focus();
  await expect(connection.getByRole("tooltip")).toBeVisible();
});

test("Permissions compares roles and the section dots navigate to Visibility", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(base + "/accounts.html#roles");
  await expect(page.locator("#accounts .organization b")).toHaveText(["Org A", "Org B"]);
  await expect(page.locator("#accounts .assignment")).toHaveText(["Writer", "Owner"]);
  const matrix = page.getByRole("table", { name: "Permissions" });
  await expect(matrix.getByText("Product", { exact: true })).toBeVisible();
  await expect(matrix.getByText("Organization", { exact: true })).toBeVisible();
  await matrix.getByRole("button", { name: "Writer" }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(matrix.getByRole("button", { name: "Maintainer" })).toHaveAttribute("aria-pressed", "true");
  await matrix.getByRole("button", { name: "How do organization roles work?" }).focus();
  await expect(matrix.getByRole("tooltip")).toHaveText("You can have different roles on different products within the same organization.");
  await page.keyboard.press("Escape");
  await expect(matrix.getByRole("tooltip")).toBeHidden();
  await expect(matrix.getByRole("button", { name: "Maintainer" })).toHaveAttribute("aria-pressed", "true");
  await page.locator(".rail").getByRole("button", { name: "Visibility" }).click();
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
      await guide.locator("#roles select").selectOption("org-b");
      await expect(guide.locator("#roles th.role-highlight span")).toHaveText("Owner");
      await expect(guide.locator("#your-roles .outside th")).toHaveText("Another organization");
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
