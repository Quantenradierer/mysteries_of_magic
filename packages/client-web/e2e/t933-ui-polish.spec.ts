import { test, expect, type Page } from "./fixtures";

async function startRealGame(page: Page): Promise<void> {
  await page.goto("/?dev=replays");
  await page.getByRole("button", { name: "New Game", exact: true }).click();
  await page.getByRole("region", { name: "New game", exact: true }).getByRole("button", { name: "Next", exact: true }).click();
  const wizard = page.getByRole("region", { name: "Choose your wizard", exact: true });
  await wizard.getByRole("radio").first().check();
  await wizard.getByRole("button", { name: "Next", exact: true }).click();
  const setup = page.getByRole("region", { name: "Choose your spells, race and banner", exact: true });
  const ok = setup.getByRole("button", { name: "Next", exact: true });
  const cards = setup.getByRole("group", { name: "Starting spells" }).locator("label.option-card");
  for (let i = 0; i < 200 && (await ok.isDisabled()); i++) {
    const total = await cards.count();
    let taken = false;
    for (let n = 0; n < total; n++) {
      const card = cards.nth(n);
      const box = card.locator("input[type=checkbox]");
      if ((await box.isEnabled()) && !(await box.isChecked())) {
        await card.click();
        taken = true;
        break;
      }
    }
    if (!taken) break;
  }
  await setup.getByRole("radiogroup", { name: "Race" }).getByRole("radio").first().click();
  await setup.getByRole("radiogroup", { name: "Banner" }).getByRole("radio").nth(1).click();
  await ok.click();
  await page.getByRole("region", { name: "Summary", exact: true }).getByRole("button", { name: "Start game", exact: true }).click();
  await page.waitForSelector('#app[data-route="playing"]', { timeout: 60_000 });
  await page.waitForFunction(() => (window as unknown as { mystMap?: { ready: boolean } }).mystMap?.ready === true, null, { timeout: 60_000 });
}

test("resolves unit names, cleans leaked dev notes, omits placeholder Unit help, and emits zero ERR_CONNECTION_REFUSED (T-933)", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" && msg.text().includes("ERR_CONNECTION_REFUSED")) errors.push(msg.text());
  });
  page.on("requestfailed", (req) => {
    if ((req.failure()?.errorText ?? "").includes("ERR_CONNECTION_REFUSED")) errors.push(req.url());
  });

  await startRealGame(page);

  // AccessList resolves unit names instead of raw IDs and never prints empty "()"
  const accessText = await page.locator("#access-list").innerText();
  expect(accessText).not.toMatch(/^\d+ at \(/m);
  expect(accessText).not.toContain("()");

  // Open unit info for the first stack and ensure "No help text for this yet." never shows
  await page.keyboard.press("Tab");
  await page.locator(".stack-slots .unit-card-info").first().click();
  const unitWindow = page.locator("#unit-window");
  await expect(unitWindow).toBeVisible();
  expect(await unitWindow.innerText()).not.toContain("No help text for this yet.");
  await unitWindow.locator(".panel-close").click();

  // Spellbook: ensure no standard / core bug dev notes appear
  await page.locator("#screen .topbar").getByRole("button", { name: "Spells", exact: true }).click();
  const spellsText = await page.locator("#spells-screen").innerText();
  expect(spellsText).not.toContain("standard");
  expect(spellsText).not.toContain("core bug");
  await page.locator("#spells .panel-close").click();

  // The Treasury lists what each city makes.
  await page.locator("#totals-gold button").click();
  await page.locator(".treasury-cities summary").click();
  await expect(page.locator("#tax-cities")).toBeVisible();

  expect(errors).toEqual([]);
});
