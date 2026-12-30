import { test as base, expect, type Page } from "@playwright/test";

/** The first-run intro (UI-10) and a story are skippable modals; a test that is not about them skips them when they show. The end of a game stays. */
export async function skipIntro(page: Page): Promise<void> {
  await page.addLocatorHandler(page.locator('[data-presentation=sequence]:not([data-sequence="gameWin"], [data-sequence="gameLoss"], [data-sequence="score"])').getByRole("button", { name: /^(Skip|Continue)$/ }), async (skip) => {
    await skip.click();
  });
}

export const test = base.extend({
  page: async ({ page }, use) => {
    await skipIntro(page);
    await use(page);
  },
});

export { expect };
export type { Browser, Locator, Page } from "@playwright/test";
