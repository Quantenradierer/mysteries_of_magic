import { test, expect } from "./fixtures";
import session from "../../../fixtures/save-replay.json" with { type: "json" };
import online from "../../../fixtures/online-replay.json" with { type: "json" };

// The session host in a real browser Worker, driven through CoreClient, must reproduce the
// recorded hash of fixtures/save-replay.json (T-028). The toy golden log is checked natively and
// under Node (golden-node.mjs).
test("browser replay through CoreClient matches the recorded hash", async ({ page }) => {
  await page.goto("/?dev=replays");
  await expect(page.locator("#status")).toHaveText(/match|mismatch|error/, { timeout: 30_000 });
  const out = await page.locator("#out").textContent();
  expect(out).toContain(session.hash);
  await expect(page.locator("#status")).toHaveText("match");
});

// Save and load through CoreClient in the browser (T-025c, design): the shipped game module saves
// the recorded game to the native bytes, and loads them back to the recorded hash.
test("save and load through CoreClient match the native save bytes", async ({ page }) => {
  await page.goto("/?dev=replays");
  await expect(page.locator("#save-status")).toHaveText(/match|mismatch|error/, { timeout: 30_000 });
  await expect(page.locator("#save-out")).toContainText("identical to the native save");
  await expect(page.locator("#save-status")).toHaveText("match");
});

// Explain through CoreClient (T-028a, design) runs in Node: test/core-client.test.ts.

// The finished online game the server saved (T-041, AT-MP-10): the browser loads the save, which
// replays every logged command and checks its hash, and reaches the recorded final hash.
test("the online game save replays in the browser to the recorded hash", async ({ page }) => {
  await page.goto("/?dev=replays");
  await expect(page.locator("#online-status")).toHaveText(/match|mismatch|error/, { timeout: 30_000 });
  await expect(page.locator("#online-out")).toContainText(`${online.entries} logged commands replayed`);
  await expect(page.locator("#online-status")).toHaveText("match");
});
