import { test, expect, skipIntro, type Browser, type Page } from "./fixtures";
import { walkToNextTurn } from "./turn-flow";
import { startRealGame } from "./start-real-game";

// UX batch 1 (docs/ux-review-2026-12-24.md, bugs B-01..B-17): the page wiring of each fix.
const CORE = `http://127.0.0.1:${process.env.MYSTERIES_E2E_CORE_PORT}`;

async function signIn(browser: Browser, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await skipIntro(page);
  await page.goto(`/?dev=replays&server=${encodeURIComponent(CORE)}`);
  await page.waitForFunction(() => window.mystJoin?.ready === true, null, { timeout: 30_000 });
  // The page asks the server only while the lobby is on screen (T-921).
  await page.getByRole("button", { name: "Multiplayer", exact: true }).click();
  await expect(page.locator("#lobby-server-dot")).toHaveAttribute("data-status", "reachable", { timeout: 10_000 });
  await page.fill("#lobby-name", name);
  await page.fill("#lobby-password", "test-password-123");
  await page.click("#lobby-save-name");
  await expect(page.locator("#lobby-account")).toHaveText(`Playing as ${name}.`, { timeout: 15_000 });
  return page;
}

test("B-17: an online game made on the real Core server starts and shows its map", async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "Core online game runs in Chromium");
  const host = `Ann ${Math.random().toString(36).slice(2, 8)}`;
  const ann = await signIn(browser, host);
  await ann.click("#lobby-tab-create");
  await ann.click("#lobby-create-submit");
  await expect(ann.locator("#lobby-waiting")).toContainText("You hold seat 1", { timeout: 15_000 });
  const bob = await signIn(browser, `Bob ${host}`);
  const row = bob.locator("li[data-game]", { hasText: `hosted by ${host}` });
  await expect(row).toBeVisible({ timeout: 10_000 });
  await row.locator("[data-claim='1']").click();
  for (const page of [ann, bob]) {
    await expect(page.locator("#join-status")).toHaveText("joined", { timeout: 60_000 });
    await expect.poll(async () => (await page.evaluate(() => window.mystJoin!.map.model()))?.planes, { timeout: 60_000 }).toBe(2);
  }
  await expect(ann.locator("#lobby-message")).not.toContainText(/TypeError|unknown field/);
  // For a player the game takes the whole window: the lobby is out of the way. The dev page this test signs in on keeps both.
  await ann.evaluate(() => { document.body.dataset.dev = "false"; });
  await expect(ann.locator("#lobby-page")).toBeHidden();
  const size = ann.viewportSize()!;
  expect(await ann.locator("#join-hud").boundingBox()).toMatchObject({ x: 0, width: size.width, height: size.height });
  // A seat that goes away is a note over the map, not a window.
  await bob.close();
  const note = ann.locator("#online-status-banner");
  await expect(note).toBeVisible({ timeout: 15_000 });
  expect((await note.boundingBox())!.height).toBeLessThan(120);
});

interface MystStore {
  list(): Promise<{ slot: number }[]>;
}
const hasContinue = (page: Page) => page.evaluate(async () => (await (window as unknown as { mystStorage: MystStore }).mystStorage.list()).some((s) => s.slot === 9));

/** Clears the prompts a turn change raises (the research pick) so the next turn can end. */
async function clearPrompts(page: Page): Promise<void> {
  const research = page.getByRole("dialog", { name: "Choose a spell to research" }).getByRole("button", { name: "Research", exact: true }).first();
  if (await research.isVisible().catch(() => false)) await research.click({ timeout: 2_000 }).catch(() => {});
}

test("B-04: a single-player game keeps a Continue save, and Continue works after a reload", async ({ page }) => {
  // The dev page keeps no Continue save; a player starts from the main menu.
  await startRealGame(page, "/");
  const turn = async (): Promise<number> => Number(/Turn (\d+)/.exec(await page.locator("#screen").innerText())?.[1] ?? 0);
  for (let i = 0; i < 40 && (await turn()) < 3; i++) {
    await clearPrompts(page);
    const next = page.locator("#screen button[data-turn-step]");
    if (await next.isEnabled().catch(() => false)) await next.click({ timeout: 3_000 }).catch(() => {});
    await page.waitForTimeout(200);
  }
  const reached = await turn();
  expect(reached).toBeGreaterThanOrEqual(3);
  await expect.poll(() => hasContinue(page)).toBe(true);
  await page.waitForTimeout(1_500);
  // Without the restore of the open page (session-restore.ts) the reload lands on the start screen, with Continue.
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await page.getByRole("button", { name: /^Continue/ }).waitFor({ timeout: 30_000 });
  await page.getByRole("button", { name: /^Continue/ }).click();
  await page.waitForSelector('#app[data-route="playing"]', { timeout: 60_000 });
  await expect.poll(turn, { timeout: 30_000 }).toBe(reached);
});

test("B-02: closing Settings during a game returns to the game; from the start screen it returns there", async ({ page }) => {
  await startRealGame(page);
  await page.getByRole("navigation", { name: "Game menu bar" }).getByRole("button", { name: "Game", exact: true }).click();
  await page.locator("#game-menu [data-panel]").getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.locator("#settings [data-panel]");
  await expect(page.locator("#app")).toHaveAttribute("data-route", "settings");
  await settings.locator(".panel-footer button", { hasText: "OK" }).click();
  await expect(page.locator("#app")).toHaveAttribute("data-route", "playing");
  await expect(page.locator("#map canvas")).toBeVisible();

  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.locator("#app")).toHaveAttribute("data-route", "settings");
  await page.locator("#settings [data-panel] .panel-footer button", { hasText: "OK" }).click();
  await expect(page.locator("#app")).toHaveAttribute("data-route", "main-menu");
});

test("first-turn coach tutorial does not appear on game start", async ({ page }) => {
  await startRealGame(page);
  await page.waitForTimeout(1_000);
  await expect(page.locator(".coach-mark")).toBeHidden();
});

test("B-06: a button of the bar shows its tooltip on hover and on keyboard focus", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("mysteries.coach-marks.seen", JSON.stringify(["select-unit", "production", "research", "end-turn"])));
  await startRealGame(page);
  const info = page.getByRole("navigation", { name: "Game menu bar" }).getByRole("button", { name: "Cities", exact: true });
  await info.hover();
  const tooltip = page.locator(".help-tooltip");
  await expect(tooltip).toBeVisible({ timeout: 3_000 });
  await page.screenshot({ path: test.info().outputPath("b06-tooltip.png") });
  await page.mouse.move(5, 5);
  await expect(tooltip).toBeHidden();
  // Focus after a walking key is a request for help. Tab itself means "next unit" in a game, so the focus is moved by hand.
  await page.keyboard.press("Tab");
  await info.focus();
  await expect(info).toBeFocused();
  await expect(tooltip).toBeVisible();
  // A click answers the question itself: the window that opens is not covered by the button's tooltip.
  await info.click();
  await expect(page.locator("#cities [data-panel]")).toBeVisible();
  await expect(tooltip).toBeHidden();
  await page.waitForTimeout(700);
  await expect(tooltip).toBeHidden();
});

test("B-01: a spell that waits for its target is a banner; the map, bar and sidebar stay usable", async ({ page }) => {
  test.setTimeout(600_000);
  await page.addInitScript(() => localStorage.setItem("mysteries.coach-marks.seen", JSON.stringify(["select-unit", "production", "research", "end-turn"])));
  await startRealGame(page);
  const dialog = page.locator("#dialogs.overlay-host [role=dialog]");
  const clearDialogs = async () => {
    for (let n = 0; n < 6 && (await dialog.count()) > 0; n++) {
      for (const re of [/^(Later|Reject|Decline|Dismiss|OK)/, /^(Close|Cancel)/]) {
        const b = dialog.getByRole("button", { name: re });
        if ((await b.count()) > 0) {
          await b.first().click({ timeout: 3_000 }).catch(() => {});
          break;
        }
      }
      await page.waitForTimeout(100);
    }
  };
  const mana = async () => Number(/(\d+)/.exec((await page.locator("#totals-mana button").getAttribute("aria-label")) ?? "")?.[1] ?? 0);
  const endTurn = async () => {
    await clearDialogs();
    await (await walkToNextTurn(page)).click();
    await page.waitForTimeout(250);
  };
  for (let i = 0; i < 25 && (await mana()) < 21; i++) await endTurn();
  await clearDialogs();
  await page.getByRole("button", { name: "Spells", exact: true }).first().click();
  const endurance = page.locator("#spells li.spell-card", { hasText: "Endurance" }).first();
  await endurance.getByRole("button", { name: /^Cast/ }).click();
  await page.locator("#spells").getByRole("button", { name: "Close" }).first().click();

  const banner = page.locator("#aim-banner");
  for (let i = 0; i < 6 && (await banner.count()) === 0; i++) await endTurn();
  await clearDialogs(); // a hero offer may arrive with the same turn; it is a real modal and is answered first
  await expect(banner).toBeVisible();
  await expect(banner).toContainText("Endurance is ready");
  await page.screenshot({ path: test.info().outputPath("b01-banner.png") });

  // The map, the top bar and the sidebar stay reachable: the banner does not cover them.
  const hit = (x: number, y: number) =>
    page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.closest("#map, nav, aside, #aim-banner, #dialogs")?.id || "other", [x, y]);
  const box = (await page.locator("#map canvas").boundingBox())!;
  expect(await hit(box.x + box.width / 2, box.y + box.height / 2)).toBe("map");
  const nextTurn = page.locator("#screen button[data-turn-step]");
  expect(await nextTurn.evaluate((el) => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })).toBe(true);
  const gameMenu = page.getByRole("navigation", { name: "Game menu bar" }).getByRole("button", { name: "Armies" });
  await gameMenu.click({ timeout: 3_000 }); // a real click lands on the bar, not on a scrim
  await page.locator("#armies").getByRole("button", { name: "Close" }).first().click();
  await expect(banner).toBeVisible();

  // Cancel gives the cast up and the banner goes away.
  await banner.getByRole("button", { name: "Cancel cast" }).click();
  await page.locator('[data-confirm="cancel-cast"]').getByRole("button", { name: "Yes" }).click();
  await expect(banner).toHaveCount(0);

  // Cast again, pick one of the player's units on the map: the wait ends and the spell takes effect.
  for (let i = 0; i < 25 && (await mana()) < 21; i++) await endTurn();
  await clearDialogs();
  await page.getByRole("button", { name: "Spells", exact: true }).first().click();
  const again = page.locator("#spells li.spell-card", { hasText: "Endurance" }).first().getByRole("button", { name: /^Cast/ });
  {
    await again.click();
    await page.locator("#spells").getByRole("button", { name: "Close" }).first().click();
    for (let i = 0; i < 6 && (await banner.count()) === 0; i++) await endTurn();
    await expect(banner).toBeVisible();
    const mine = await page.evaluate(() => (window as unknown as { mystMap: { unit(): { x: number; y: number } | undefined } }).mystMap.unit());
    await page.evaluate(([x, y]) => (window as unknown as { mystMap: { pick(x: number, y: number): Promise<void> } }).mystMap.pick(x, y), [mine!.x, mine!.y]);
    await expect(banner).toHaveCount(0);
    // The core took the target: nothing was refused, and no cast waits any more.
    await expect(page.locator("#toasts .toast-rejected")).toHaveCount(0);
    await clearDialogs();
  }
  await page.screenshot({ path: test.info().outputPath("b01-after-pick.png") });
});
