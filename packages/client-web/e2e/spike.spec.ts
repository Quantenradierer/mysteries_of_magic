import { test, expect } from "@playwright/test";
import session from "../../../fixtures/save-replay.json" with { type: "json" };

// The session host in a real browser Worker, driven through CoreClient, must reproduce the
// recorded hash of fixtures/save-replay.json (T-028). The toy golden log is checked natively and
// under Node (golden-node.mjs).
test("browser replay through CoreClient matches the recorded hash", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#status")).toHaveText(/match|mismatch|error/, { timeout: 30_000 });
  const out = await page.locator("#out").textContent();
  expect(out).toContain(session.hash);
  await expect(page.locator("#status")).toHaveText("match");
});
