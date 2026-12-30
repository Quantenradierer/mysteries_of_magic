import { test, expect, type Locator, type Page } from "@playwright/test";

// T-857 (UI-10, UI-11; T-830d): at 1280x720 the announcement, an advisor and the tome fit the window: no element of the
// screen reaches past the viewport and the page itself does not scroll. Screenshots go to the test output for review.
// Reduced motion: no entry animation is mid-flight (scaled or shifted) when the layout is measured.
test.use({ viewport: { width: 1280, height: 720 }, reducedMotion: "reduce" });

/** Every visible element inside `root` lies within the viewport, and the page has no scroll bars. */
async function expectFits(page: Page, root: Locator): Promise<void> {
  await expect(root).toBeVisible();
  const clipped = await root.evaluate((el) => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const out: string[] = [];
    for (const node of [el, ...Array.from(el.querySelectorAll("*"))]) {
      const r = node.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      // Content of an inner scroll area (below the root) is reachable by scrolling it; the area itself must fit.
      let inner = false;
      for (let a = node.parentElement; a && a !== el; a = a.parentElement) if (/(auto|scroll)/.test(getComputedStyle(a).overflowY)) inner = true;
      if (inner) continue;
      if (r.left < -1 || r.top < -1 || r.right > w + 1 || r.bottom > h + 1) out.push(`${node.tagName}#${node.id}.${(node as HTMLElement).className}`);
    }
    // The root is not itself a scroll area: all of it is on screen at once.
    if (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) out.push("root scrolls");
    return out;
  });
  expect(clipped).toEqual([]);
  const scroll = await page.evaluate(() => ({
    x: document.documentElement.scrollWidth - window.innerWidth,
    // A locked page (overflow hidden on the root) cannot scroll, whatever its content height.
    y: getComputedStyle(document.documentElement).overflowY === "hidden" ? 0 : document.documentElement.scrollHeight - window.innerHeight,
  }));
  expect(scroll.x).toBeLessThanOrEqual(0);
  expect(scroll.y).toBeLessThanOrEqual(0);
}

async function startRealGame(page: Page): Promise<void> {
  await page.goto("/?dev=replays");
  await page.getByRole("button", { name: "New Game", exact: true }).click();
  await page.getByRole("region", { name: "New game", exact: true }).getByRole("button", { name: "Next", exact: true }).click();
  const wizard = page.getByRole("region", { name: "Choose your wizard", exact: true });
  await wizard.getByRole("radio").first().check();
  await wizard.getByRole("button", { name: "Next", exact: true }).click();
  const setup = page.getByRole("region", { name: "Choose your spells, race and banner", exact: true });
  const ok = setup.getByRole("button", { name: "Next", exact: true });
  // T-876: spell checkboxes are hidden inside option cards (display: none), so click the card label
  // instead of calling .check() on the hidden input.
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
  // T-876: race and banner are segmented controls (radiogroups of radio buttons), so they are
  // clicked, not checked: `.check()` only selects real input elements.
  await setup.getByRole("radiogroup", { name: "Race" }).getByRole("radio").first().click();
  await setup.getByRole("radiogroup", { name: "Banner" }).getByRole("radio").nth(1).click();
  await ok.click();
  await page.getByRole("region", { name: "Summary", exact: true }).getByRole("button", { name: "Start game", exact: true }).click();
  await page.waitForSelector('#app[data-route="playing"]', { timeout: 60_000 });
  await expect(page.locator("#map canvas")).toBeVisible();
  await page.waitForFunction(() => (window as unknown as { mystMap?: { ready: boolean } }).mystMap?.ready === true, null, { timeout: 60_000 });
}

test("the announcement, an advisor and the tome fit 1280x720", async ({ page }, info) => {
  await page.goto("/?dev=replays");
  await page.addLocatorHandler(page.locator("[data-presentation=sequence]"), async (sequence) => {
    await sequence.getByRole("button", { name: /^(Skip|Continue)$/ }).click();
  });

  await startRealGame(page);
  const top = page.getByRole("navigation", { name: "Game menu bar" });

  await top.getByRole("button", { name: "Wizards", exact: true }).click();
  await expectFits(page, page.locator("#wizards-screen"));
  await page.keyboard.press("F2");
  const atlas = page.locator("#atlas-screen");
  await expect(atlas).toBeVisible();
  await expectFits(page, atlas);
  await page.screenshot({ path: info.outputPath("advisor.png") });
  await page.keyboard.press("Escape");
  await expect(atlas).toBeHidden();

  await top.getByRole("button", { name: "Spells", exact: true }).click();
  const tome = page.locator("#spells-screen");
  await expect(tome.locator(".tome-page")).toHaveCount(2);
  await expectFits(page, tome);
  await page.screenshot({ path: info.outputPath("tome.png") });
  await tome.getByRole("button", { name: "OK", exact: true }).click();
  await expect(tome).toBeHidden();

  await expect(page.locator("#game-menu button")).toHaveCount(0);
  await top.getByRole("button", { name: "Game", exact: true }).click();
  const gameMenu = page.locator("#game-menu [data-panel]");
  await expectFits(page, gameMenu);
  await gameMenu.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.locator("#settings [data-panel]");
  await expectFits(page, settings);
});
