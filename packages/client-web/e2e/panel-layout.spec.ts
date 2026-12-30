import { test, expect, type Page } from "./fixtures";
import type { Locator } from "@playwright/test";

// T-873a: every migrated/shared-panel screen fits desktop (1280x800), small laptop (1024x768),
// and portrait phone (390x844) with zero horizontal overflow and visible header close + footer actions.
const VIEWPORTS = [
  { name: "1280x800", width: 1280, height: 800 },
  { name: "1024x768", width: 1024, height: 768 },
  { name: "390x844", width: 390, height: 844 },
] as const;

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

interface LayoutReport {
  issues: string[];
}

async function expectPanelLayout(_page: Page, panel: Locator, opts: { expectClose?: boolean; expectFooterButton?: boolean } = {}): Promise<void> {
  const { expectClose = true, expectFooterButton = true } = opts;
  await expect(panel).toBeVisible();
  const report = await panel.evaluate(
    (el, { checkClose, checkFooter }) => {
      const issues: string[] = [];
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (!el.hasAttribute("data-panel")) issues.push("missing data-panel");
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) issues.push(`empty panel rect ${rect.width}x${rect.height}`);
      if (rect.left < -1 || rect.top < -1 || rect.right > w + 1 || rect.bottom > h + 1) {
        issues.push(`panel out of viewport: (${rect.left.toFixed(1)},${rect.top.toFixed(1)},${rect.right.toFixed(1)},${rect.bottom.toFixed(1)}) vs ${w}x${h}`);
      }
      if (el.scrollWidth > el.clientWidth + 1) issues.push(`panel horizontal overflow: ${el.scrollWidth} > ${el.clientWidth}`);
      const body = el.querySelector<HTMLElement>(".panel-body");
      if (!body) issues.push("missing .panel-body");
      else if (body.scrollWidth > body.clientWidth + 1) issues.push(`panel-body horizontal overflow: ${body.scrollWidth} > ${body.clientWidth}`);
      if (document.documentElement.scrollWidth > w + 1) {
        issues.push(`document horizontal overflow: ${document.documentElement.scrollWidth} > ${w}`);
      }
      const inBounds = (node: Element | null, label: string) => {
        if (!node) {
          issues.push(`missing ${label}`);
          return;
        }
        const r = node.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) {
          issues.push(`${label} hidden/empty`);
          return;
        }
        if (r.left < -1 || r.top < -1 || r.right > w + 1 || r.bottom > h + 1) {
          issues.push(`${label} clipped: (${r.left.toFixed(1)},${r.top.toFixed(1)},${r.right.toFixed(1)},${r.bottom.toFixed(1)}) vs ${w}x${h}`);
        }
      };
      if (checkClose) inBounds(el.querySelector(".panel-header .panel-close"), ".panel-close");
      if (checkFooter) {
        const footerBtns = Array.from(el.querySelectorAll<HTMLButtonElement>(".panel-footer button"));
        inBounds(footerBtns[0] ?? null, ".panel-footer primary button");
      }
      return { issues } satisfies LayoutReport;
    },
    { checkClose: expectClose, checkFooter: expectFooterButton },
  );
  expect(report.issues).toEqual([]);
}

for (const vp of VIEWPORTS) {
  test(`panels fit without clipping or horizontal overflow at ${vp.name}`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await startRealGame(page);
    const phone = vp.width < 600;
    const bar = phone
      ? page.getByRole("navigation", { name: "Quick actions" })
      : page.getByRole("navigation", { name: "Game menu bar" });
    const openOverflow = async (name: string) => {
      await page.locator(".phone-overflow-btn").click();
      await page.locator(".phone-overflow-menu").getByRole("menuitem", { name, exact: true }).click();
    };

    // Spells (Spellbook tab + Research tab)
    await bar.getByRole("button", { name: "Spells", exact: true }).click();
    const spells = page.locator("#spells-screen");
    await expectPanelLayout(page, spells);
    await spells.getByRole("tab", { name: "Research", exact: true }).click();
    await expectPanelLayout(page, spells);
    await spells.locator(".panel-footer button").first().click();
    await expect(spells).toBeHidden();

    // Armies (Units, Heroes, Vault tabs)
    await bar.getByRole("button", { name: "Armies", exact: true }).click();
    const armies = page.locator("#armies-screen");
    await expectPanelLayout(page, armies);
    await armies.getByRole("tab", { name: /^Heroes/ }).click();
    await expectPanelLayout(page, armies);
    await armies.locator(".panel-footer button").first().click();
    await expect(armies).toBeHidden();

    // Cities
    await bar.getByRole("button", { name: "Cities", exact: true }).click();
    const cities = page.locator("#cities-screen");
    await expectPanelLayout(page, cities);
    await cities.locator(".panel-footer button").first().click();
    await expect(cities).toBeHidden();

    // Magic
    await bar.getByRole("button", { name: "Magic", exact: true }).click();
    const magic = page.locator("#magic-screen");
    await expectPanelLayout(page, magic);
    await magic.locator(".panel-footer button").first().click();
    await expect(magic).toBeHidden();

    // Wizards, the Treasury and the large map
    if (phone) await openOverflow("Wizards");
    else await bar.getByRole("button", { name: "Wizards", exact: true }).click();
    for (const [key, id] of [[null, "#wizards-screen"], ["F7", "#treasury-screen"], ["F2", "#atlas-screen"]] as const) {
      if (key) await page.keyboard.press(key);
      const panel = page.locator(id);
      await expectPanelLayout(page, panel, { expectClose: true, expectFooterButton: false });
      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
    }

    // Research decision (the turn button's first step while nothing is under research)
    await page.locator('#screen button[data-turn-step="research"]').click();
    const research = page.locator('[data-notice="research"]');
    await expect(research).toBeVisible({ timeout: 20_000 });
    await expectPanelLayout(page, research, { expectClose: false, expectFooterButton: false });
    await research.getByRole("button", { name: "Research" }).first().click();
    await expect(research).toBeHidden();

    // Game menu (Menu + Save page) and Settings (Audio, Accessibility, Controls)
    if (phone) await openOverflow("Game");
    else await bar.getByRole("button", { name: "Game", exact: true }).click();
    const gameMenu = page.locator("#game-menu [data-panel]");
    await expectPanelLayout(page, gameMenu);
    await gameMenu.getByRole("button", { name: "Save Game", exact: true }).click();
    await expectPanelLayout(page, gameMenu);
    await gameMenu.getByRole("button", { name: "Back", exact: true }).click();
    await expectPanelLayout(page, gameMenu);

    await gameMenu.getByRole("button", { name: "Settings", exact: true }).click();
    const settings = page.locator("#settings [data-panel]");
    await expectPanelLayout(page, settings);
    await settings.getByRole("tab", { name: "Accessibility" }).click();
    await expectPanelLayout(page, settings);
    await settings.getByRole("tab", { name: "Controls" }).click();
    await expectPanelLayout(page, settings);
    await settings.locator(".panel-footer button", { hasText: "OK" }).click();
    await expect(settings).toBeHidden();
  });
}
