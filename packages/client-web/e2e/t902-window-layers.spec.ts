import { test, expect, type Page } from "./fixtures";

// T-902: desktop top-bar layering above panels, single-click panel switching and toggle-close,
// nested Escape handling without blocking overlays, decisions above the top bar, and clean Settings frame.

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
  await expect(page.locator("#map canvas")).toBeVisible();
  await page.waitForFunction(() => (window as unknown as { mystMap?: { ready: boolean } }).mystMap?.ready === true, null, { timeout: 60_000 });
}

async function expectMapInteractive(page: Page): Promise<void> {
  const hitsMap = await page.evaluate(() => {
    const canvas = document.querySelector("#map canvas");
    if (!canvas) return false;
    const rect = canvas.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return hit === canvas;
  });
  expect(hitsMap).toBe(true);
}

test("top-bar panels switch in one click, toggle closed, stack cleanly, and Settings has no .ledger frame (T-902)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await startRealGame(page);

  const bar = page.getByRole("navigation", { name: "Game menu bar" });
  const btn = (name: string) => bar.getByRole("button", { name, exact: true });

  // AC 1: single-click switching across Cities -> Spells -> Armies -> Magic -> Wizards -> Game -> Cities without closing first.
  await btn("Cities").click();
  await expect(page.locator("#cities-screen")).toBeVisible();
  await expect(btn("Cities")).toHaveAttribute("aria-pressed", "true");

  await btn("Spells").click();
  await expect(page.locator("#cities-screen")).toBeHidden();
  await expect(page.locator("#spells-screen")).toBeVisible();
  await expect(btn("Spells")).toHaveAttribute("aria-pressed", "true");
  await expect(btn("Cities")).toHaveAttribute("aria-pressed", "false");

  await btn("Armies").click();
  await expect(page.locator("#spells-screen")).toBeHidden();
  await expect(page.locator("#armies-screen")).toBeVisible();
  await expect(btn("Armies")).toHaveAttribute("aria-pressed", "true");
  await expect(btn("Spells")).toHaveAttribute("aria-pressed", "false");

  await btn("Magic").click();
  await expect(page.locator("#armies-screen")).toBeHidden();
  await expect(page.locator("#magic-screen")).toBeVisible();
  await expect(btn("Magic")).toHaveAttribute("aria-pressed", "true");

  await btn("Wizards").click();
  await expect(page.locator("#magic-screen")).toBeHidden();
  await expect(page.locator("#wizards-screen")).toBeVisible();
  await expect(btn("Wizards")).toHaveAttribute("aria-pressed", "true");

  await btn("Game").click();
  await expect(page.locator("#wizards-screen")).toBeHidden();
  await expect(page.locator("#game-menu [data-panel]")).toBeVisible();
  await expect(btn("Game")).toHaveAttribute("aria-pressed", "true");
  await expect(btn("Wizards")).toHaveAttribute("aria-pressed", "false");

  await btn("Cities").click();
  await expect(page.locator("#game-menu [data-panel]")).toBeHidden();
  await expect(page.locator("#cities-screen")).toBeVisible();
  await expect(btn("Cities")).toHaveAttribute("aria-pressed", "true");
  await expect(btn("Game")).toHaveAttribute("aria-pressed", "false");

  // AC 2: clicking the already-active top-bar button closes the panel and restores full map pointer interaction.
  await btn("Cities").click();
  await expect(page.locator("#cities-screen")).toBeHidden();
  await expect(btn("Cities")).toHaveAttribute("aria-pressed", "false");
  await expectMapInteractive(page);

  await btn("Game").click();
  await expect(page.locator("#game-menu [data-panel]")).toBeVisible();
  await btn("Game").click();
  await expect(page.locator("#game-menu [data-panel]")).toBeHidden();
  await expect(btn("Game")).toHaveAttribute("aria-pressed", "false");
  await expectMapInteractive(page);

  // AC 3a: Escape cleanly closes consolidated Armies screen without leaving blocking overlays.
  await btn("Armies").click();
  await expect(page.locator("#armies-screen")).toBeVisible();
  await page.locator("#armies-screen").getByRole("tab", { name: /^Heroes & items/ }).click();
  await expect(page.locator("#armies-screen").getByRole("heading", { name: "Vault" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#armies-screen")).toBeHidden();
  await expect(btn("Armies")).toHaveAttribute("aria-pressed", "false");
  await expectMapInteractive(page);

  // AC 3b: Escape cleanly steps back Game -> Save (even with focus in the save-name input) and closes.
  await btn("Game").click();
  const gameMenu = page.locator("#game-menu [data-panel]");
  await expect(gameMenu).toBeVisible();
  await gameMenu.getByRole("button", { name: "Save Game", exact: true }).click();
  const saveInput = gameMenu.locator('input[type="text"]');
  await saveInput.focus();
  await page.keyboard.press("Escape");
  await expect(gameMenu.getByRole("button", { name: "Save Game", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(gameMenu).toBeHidden();
  await expect(btn("Game")).toHaveAttribute("aria-pressed", "false");
  await expectMapInteractive(page);

  // AC 3c: decision dialogs stay above the top bar.
  await page.locator('#screen button[data-turn-step="research"]').click();
  const research = page.locator('[data-notice="research"]');
  await expect(research).toBeVisible({ timeout: 20_000 });
  const modalLayer = await page.evaluate(() => {
    const dialogs = document.getElementById("dialogs")!;
    const barEl = document.querySelector("nav.topbar")!;
    const btnEl = barEl.querySelector("button")!;
    const r = btnEl.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      dialogsZ: Number(getComputedStyle(dialogs).zIndex) || 0,
      barZ: Number(getComputedStyle(barEl).zIndex) || 0,
      hitInsideDialogs: dialogs.contains(hit),
      hitInsideBar: barEl.contains(hit),
    };
  });
  expect(modalLayer.dialogsZ).toBeGreaterThan(modalLayer.barZ);
  expect(modalLayer.hitInsideDialogs).toBe(true);
  expect(modalLayer.hitInsideBar).toBe(false);
  // Escape means Later: the research waits in the sidebar, which asks again on a click (UX-01).
  await page.keyboard.press("Escape");
  await expect(research).toBeHidden();
  await page.locator('.waiting-row[data-waiting="research"]').click();
  await expect(research).toBeVisible();
  await research.getByRole("button", { name: "Research", exact: true }).first().click();
  await expect(research).toBeHidden();
  await expect(page.locator('.waiting-row[data-waiting="research"]')).toHaveCount(0);

  // AC 4: Settings route has zero peeking .ledger frame behind the Settings dialog.
  await btn("Game").click();
  await gameMenu.getByRole("button", { name: "Settings", exact: true }).click();
  const settingsPanel = page.locator("#settings [data-panel]");
  await expect(settingsPanel).toBeVisible();
  await expect(page.locator('[data-screen="settings"] .ledger')).toHaveCount(0);
  const settingsHostStyle = await page.evaluate(() => {
    const el = document.getElementById("settings")!;
    const cs = getComputedStyle(el);
    return {
      hasLedgerClass: el.classList.contains("ledger"),
      backgroundColor: cs.backgroundColor,
      borderTopWidth: cs.borderTopWidth,
    };
  });
  expect(settingsHostStyle.hasLedgerClass).toBe(false);
  expect(settingsHostStyle.backgroundColor).toBe("rgba(0, 0, 0, 0)");
  expect(settingsHostStyle.borderTopWidth).toBe("0px");
  await settingsPanel.locator(".panel-footer button", { hasText: "OK" }).click();
  await expect(settingsPanel).toBeHidden();
});
