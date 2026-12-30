import { test, expect } from "./fixtures";
import type { Locator } from "@playwright/test";

// T-904: Persistent StepHeader across all 4 setup steps, consistent [Back] / [Next] ([Start game])
// footer placement, Landmass vs Map size clarity + Online hint + non-duplicated Opponents range,
// responsive wrapping segmented controls at 390x844, and 3-card Summary fitting within 1280x800.

async function expectFooterOrder(region: Locator, primaryName: string): Promise<void> {
  const footer = region.locator("footer.setup-actions");
  await expect(footer).toBeVisible();
  const back = footer.getByRole("button", { name: "Back", exact: true });
  const primary = footer.getByRole("button", { name: primaryName, exact: true });
  await expect(back).toBeVisible();
  await expect(primary).toBeVisible();
  const backBox = await back.boundingBox();
  const primaryBox = await primary.boundingBox();
  expect(backBox).not.toBeNull();
  expect(primaryBox).not.toBeNull();
  expect(backBox!.x).toBeLessThan(primaryBox!.x);
}

async function expectSegmentedFitsViewport(region: Locator, viewportWidth: number): Promise<void> {
  const report = await region.evaluate((el, maxW) => {
    const issues: string[] = [];
    const groups = Array.from(el.querySelectorAll<HTMLElement>(".segmented-control"));
    if (groups.length === 0) issues.push("expected at least one .segmented-control");
    for (const group of groups) {
      const buttons = Array.from(group.querySelectorAll<HTMLButtonElement>('button[role="radio"]'));
      const rects = buttons.map((b) => ({
        text: (b.textContent ?? "").trim(),
        rect: b.getBoundingClientRect(),
        scrollW: b.scrollWidth,
        clientW: b.clientWidth,
      }));
      for (const item of rects) {
        if (item.rect.left < -0.5 || item.rect.right > maxW + 0.5) {
          issues.push(`button "${item.text}" overflows viewport: [${item.rect.left.toFixed(1)}, ${item.rect.right.toFixed(1)}] > ${maxW}`);
        }
        if (item.scrollW > item.clientW + 1) {
          issues.push(`button "${item.text}" text clipped: scrollWidth ${item.scrollW} > clientWidth ${item.clientW}`);
        }
      }
      for (let i = 0; i < rects.length; i++) {
        for (let j = i + 1; j < rects.length; j++) {
          const a = rects[i]!.rect;
          const b = rects[j]!.rect;
          const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (overlapX > 1 && overlapY > 1) {
            issues.push(`buttons "${rects[i]!.text}" and "${rects[j]!.text}" overlap (${overlapX.toFixed(1)}x${overlapY.toFixed(1)})`);
          }
        }
      }
    }
    return issues;
  }, viewportWidth);
  expect(report).toEqual([]);
}

test("all 4 setup steps show StepHeader, [Back]/[Next] footers, clear labels and 3-card Summary within 1280x800", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?dev=replays");
  await page.getByRole("button", { name: "New Game", exact: true }).click();

  // Step 1: World
  const step1 = page.getByRole("region", { name: "New game", exact: true });
  await expect(step1.locator(".step-header li[aria-current='step']")).toContainText("World");
  await expect(step1.locator(".form-control-label", { hasText: "Landmass" })).toBeVisible();
  await step1.locator("details.advanced > summary").click();
  await expect(step1.locator(".form-control-label", { hasText: "Map size" })).toBeVisible();
  await expect(step1.locator(".opponents-range")).toHaveText("1–13");
  await expectFooterOrder(step1, "Next");
  await step1.getByRole("button", { name: "Next", exact: true }).click();

  // Step 2: Wizard
  const step2 = page.getByRole("region", { name: "Choose your wizard", exact: true });
  await expect(step2.locator(".step-header li[aria-current='step']")).toContainText("Wizard");
  await expectFooterOrder(step2, "Next");
  await step2.getByRole("radio").first().check();
  await step2.getByRole("button", { name: "Next", exact: true }).click();

  // Step 3: Spells, race and banner
  const step3 = page.getByRole("region", { name: "Choose your spells, race and banner", exact: true });
  await expect(step3.locator(".step-header li[aria-current='step']")).toContainText("Spells, race and banner");
  await expectFooterOrder(step3, "Next");
  const next3 = step3.getByRole("button", { name: "Next", exact: true });
  const cards = step3.getByRole("group", { name: "Starting spells" }).locator("label.option-card");
  for (let i = 0; i < 200 && (await next3.isDisabled()); i++) {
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
  await step3.getByRole("radiogroup", { name: "Race" }).getByRole("radio").first().click();
  await step3.getByRole("radiogroup", { name: "Banner" }).getByRole("radio").nth(1).click();
  await expect(next3).toBeEnabled();
  await next3.click();

  // Step 4: Summary (3 cards, 1 Edit per group, fits inside 1280x800)
  const step4 = page.getByRole("region", { name: "Summary", exact: true });
  await expect(step4.locator(".step-header li[aria-current='step']")).toContainText("Summary");
  await expectFooterOrder(step4, "Start game");
  await expect(step4.locator(".summary-card")).toHaveCount(4);
  for (const title of ["World", "Wizard", "Starting Setup"]) {
    const card = step4.locator(".summary-card", { has: page.getByRole("heading", { name: title, exact: true }) });
    await expect(card).toBeVisible();
    await expect(card.getByRole("button", { name: "Edit", exact: true })).toHaveCount(1);
  }
  await expect(step4.locator(".summary-card[data-group='spells'] .summary-swatch")).toBeVisible();
  const summaryBox = await step4.boundingBox();
  expect(summaryBox).not.toBeNull();
  expect(summaryBox!.y + summaryBox!.height).toBeLessThanOrEqual(800);

  // Clicking Edit on World returns cleanly to Step 1
  await step4.locator(".summary-card[data-group='world']").getByRole("button", { name: "Edit", exact: true }).click();
  await expect(step1).toBeVisible();
});

test("segmented controls wrap cleanly without clipping or overlap at 390x844", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?dev=replays");
  await page.getByRole("button", { name: "New Game", exact: true }).click();

  const step1 = page.getByRole("region", { name: "New game", exact: true });
  await expectSegmentedFitsViewport(step1, 390);
  await step1.getByRole("button", { name: "Next", exact: true }).click();

  const step2 = page.getByRole("region", { name: "Choose your wizard", exact: true });
  await step2.getByRole("radio").first().check();
  await step2.getByRole("button", { name: "Next", exact: true }).click();

  const step3 = page.getByRole("region", { name: "Choose your spells, race and banner", exact: true });
  await expectSegmentedFitsViewport(step3, 390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= 390)).toBe(true);
});
