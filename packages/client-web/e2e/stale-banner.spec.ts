import { test, expect, type Page } from "./fixtures";

// T-893: the dev stale-WASM banner (T-846) is a warning, not an obstacle. It has a close button
// that dismisses it for the session, and it sits in normal flow at the top of the page, so no
// control is covered even at 390x844, where it used to hide the wizard screen's OK button.

const STALE = ["core"];

test.use({ viewport: { width: 390, height: 844 } });

async function showStaleBanner(page: Page): Promise<void> {
  // The e2e preview is a production build without the dev endpoint; stub it to force the banner.
  await page.route("**/__wasm-stale", (route) =>
    route.fulfill({ contentType: "application/json", body: JSON.stringify(STALE) }),
  );
}

test("the stale-WASM banner is dismissible and covers no control at 390x844", async ({ page }) => {
  await showStaleBanner(page);
  await page.goto("/");
  const banner = page.locator("#wasm-stale-banner");
  await expect(banner).toBeVisible();

  // In normal flow at the top of the page: it reserves its own height, so no control is covered.
  const covered = await page.evaluate(() => {
    const bar = document.getElementById("wasm-stale-banner");
    if (!bar) return ["banner missing"];
    const r = bar.getBoundingClientRect();
    if (r.height === 0) return ["banner has no height"];
    const hits: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>("#app button, #app input"))) {
      if (el.offsetParent === null) continue;
      const b = el.getBoundingClientRect();
      if (b.width > 0 && b.height > 0 && b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top) {
        hits.push(el.id || el.tagName);
      }
    }
    return hits;
  });
  expect(covered).toEqual([]);

  // The setup flow can be completed with the banner shown: the wizard's Next is clickable.
  await page.getByRole("button", { name: "New Game", exact: true }).click();
  await page.getByRole("region", { name: "New game", exact: true }).getByRole("button", { name: "Next", exact: true }).click();
  const wizard = page.getByRole("region", { name: "Choose your wizard", exact: true });
  await wizard.getByRole("radio").first().check();
  const ok = wizard.getByRole("button", { name: "Next", exact: true });
  await expect(ok).toBeVisible();
  await ok.click(); // would time out if the banner intercepted the click

  // The close button dismisses the banner for the session.
  await banner.getByRole("button").click();
  await expect(banner).toHaveCount(0);
  // A reload in the same session keeps it dismissed.
  await page.reload();
  await expect(banner).toHaveCount(0);
});
