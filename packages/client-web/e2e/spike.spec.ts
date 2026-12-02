import { test, expect } from "@playwright/test";
import golden from "../../../fixtures/golden-replay.json" with { type: "json" };

// The WASM core in a real browser Worker must reproduce the native golden hashes.
test("browser replay matches the golden hashes", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#status")).toHaveText(/match|mismatch|error/, { timeout: 30_000 });
  const out = await page.locator("#out").textContent();
  for (const h of golden.hashes) expect(out).toContain(h);
  await expect(page.locator("#status")).toHaveText("match");
});
