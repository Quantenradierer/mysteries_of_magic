import { expect, type Locator, type Page } from "./fixtures";

/**
 * Walks the turn button to its last step (): one button leads through Research, then each idle town,
 * then once to each unit that can still move, and only then says "Next turn". The first spell offered is researched,
 * and an idle town builds the first item offered.
 * Returns the button at its "Next turn" step. Each step is addressed by name, so a click never lands on a later one.
 */
export async function walkToNextTurn(page: Page, root: Locator = page.locator("#screen")): Promise<Locator> {
  const step = (name: string) => root.locator(`button[data-turn-step="${name}"]`);
  await expect(root.locator("button[data-turn-step]")).toBeVisible();
  for (let i = 0; i < 40 && (await step("turn").count()) === 0; i++) {
    if ((await step("research").count()) > 0) {
      await step("research").click();
      const research = page.locator('[data-notice="research"]');
      await research.locator(".research-list button").first().click();
      await expect(research).toBeHidden();
    } else if ((await step("city").count()) > 0) {
      await buildSomething(page, step("city"));
    } else {
      await step("units").click();
    }
  }
  await expect(step("turn")).toBeVisible();
  return step("turn");
}

/** Answers the "city" step: opens the idle town, orders the first item of its build book and closes it again. */
async function buildSomething(page: Page, city: Locator): Promise<void> {
  await city.click();
  const book = page.locator("#town-book");
  const change = page.locator("#city-work .town-go");
  await expect(book.or(change).first()).toBeVisible();
  // The book can open by itself and take the button away, so retry until it is up.
  await expect(async () => {
    if ((await book.count()) === 0) await change.click({ timeout: 1_000 });
    await expect(book).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await book.locator('.town-add[data-order="queue"]').first().click();
  await book.locator(".town-close").click();
  const close = page.locator(".town-scroll").getByRole("button", { name: "Close", exact: true });
  if (await close.isVisible()) await close.click();
}

/** Walks the turn button to its last step and ends the turn. */
export async function endTurn(page: Page, root?: Locator): Promise<void> {
  await (await walkToNextTurn(page, root)).click();
}
