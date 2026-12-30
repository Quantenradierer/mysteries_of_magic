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

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
]) {
  test(`Magic screen shows deduplicated summary, non-overlapping power staves, and live Alchemy at ${viewport.width}x${viewport.height} (T-911)`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await startRealGame(page);

    await page.locator("#screen").getByRole("button", { name: "Magic", exact: true }).click();
    const screen = page.locator("#magic-screen");
    await expect(screen).toBeVisible();

    // Unified header summary: no duplicate #magic-power / #magic-power-readout
    await expect(screen.locator("#magic-power")).toHaveCount(0);
    await expect(screen.locator("#magic-power-readout")).toHaveCount(0);
    await expect(screen.locator("#magic-stock")).toContainText("Power / turn");
    await expect(screen.locator("#magic-stock")).toContainText("Casting skill");

    // 3 power staves: zero overlap between range slider, readout, name, or lock, and single-line readout
    const layout = await screen.evaluate((root) => {
      const body = root.querySelector<HTMLElement>(".panel-body")!;
      const staves = Array.from(root.querySelectorAll<HTMLElement>(".crystal-stave")).map((el) => {
        const name = el.querySelector<HTMLElement>(".stave-name")!.getBoundingClientRect();
        const readout = el.querySelector<HTMLElement>(".stave-readout")!.getBoundingClientRect();
        const range = el.querySelector<HTMLElement>(".stave-range")!.getBoundingClientRect();
        const lock = el.querySelector<HTMLElement>(".stave-lock")!.getBoundingClientRect();
        const intersects = (a: DOMRect, b: DOMRect) =>
          Math.min(a.right, b.right) > Math.max(a.left, b.left) + 1 &&
          Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 1;
        return {
          readoutHeight: readout.height,
          rangeOverlapsName: intersects(range, name),
          rangeOverlapsReadout: intersects(range, readout),
          rangeOverlapsLock: intersects(range, lock),
        };
      });
      return {
        overflow: body.scrollWidth > body.clientWidth + 2,
        staves,
      };
    });
    expect(layout.overflow).toBe(false);
    expect(layout.staves).toHaveLength(3);
    for (const s of layout.staves) {
      expect(s.rangeOverlapsName).toBe(false);
      expect(s.rangeOverlapsReadout).toBe(false);
      expect(s.rangeOverlapsLock).toBe(false);
      expect(s.readoutHeight).toBeLessThanOrEqual(28);
    }

    // Alchemy left this screen for the totals (UX-20): live preview, and Mana -> Gold disabled at 0 mana.
    await expect(screen.locator("#alchemy")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.locator("#totals-mana button").click();
    const treasury = page.locator("#treasury-screen");
    await expect(treasury.locator("#alchemy-preview")).toContainText("→");
    await treasury.locator('button[data-alchemy-dir="mana"]').click();
    await expect(treasury.locator("#alchemy-convert")).toBeDisabled();
    await expect(treasury.locator("#alchemy-preview")).toContainText("Need at least 2 mana");
  });
}
