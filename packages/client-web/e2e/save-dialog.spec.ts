import { test, expect, type Page } from "./fixtures";
import { endTurn } from "./turn-flow";
import type { SaveStore } from "client-sdk";

// AT-SYS-01 (SYS-01, SYS-04, T-054b, T-832): save to slot 3 with a custom name, reload the page, load
// slot 3 and get the same hash; Continue loads the Continue save. `window.mystGame` is the page's debug
// hook (main.ts): the core's hash and its save bytes.
interface MystGame {
  hash(): Promise<string>;
  bytes(): Promise<Uint8Array>;
}

async function openGameMenu(page: Page) {
  await page.getByRole("navigation", { name: "Game menu bar" }).getByRole("button", { name: "Game", exact: true }).click();
  return page.getByRole("dialog");
}

const hashOf = (page: Page) => page.evaluate(() => (window as unknown as { mystGame: MystGame }).mystGame.hash());

// Ends the turn and waits until the core's game has moved on (the command completes asynchronously).
async function nextTurn(page: Page, loaded = false): Promise<string> {
  const before = await hashOf(page);
  await endTurn(page);
  // A loaded game is played as a single-player one; the demo's second seat is a local human too, so its turn is ended here.
  if (loaded) await page.evaluate(() => (window as unknown as { mystBench: { core: { submit(seat: number, cmd: unknown): Promise<unknown> } } }).mystBench.core.submit(1, { t: "EndTurn" }));
  await expect.poll(() => hashOf(page)).not.toBe(before);
  return hashOf(page);
}

async function waitForMap(page: Page) {
  await page.waitForFunction(() => (window as unknown as { mystMap?: { ready: boolean } }).mystMap?.ready === true, null, {
    timeout: 30_000,
  });
}

// The map demo game records its setup, so its save loads back (T-181, design).
test("AT-SYS-01: save to slot 3, reload, load slot 3 gives the same hash; Continue loads the Continue save", async ({ page }) => {
  await page.goto("/?dev=replays");
  await waitForMap(page);

  // A fresh browser has no saves: Continue and Load Game are hidden (SYS-04).
  const menu = await openGameMenu(page);
  await expect(menu.getByRole("button", { name: "Continue", exact: true })).toHaveCount(0);
  await expect(menu.getByRole("button", { name: "Load Game", exact: true })).toHaveCount(0);
  await menu.getByRole("button", { name: "Close", exact: true }).click();

  // Play a turn, then save to slot 3 from the Game menu with a custom name.
  const savedHash = await nextTurn(page);
  const saveMenu = await openGameMenu(page);
  await saveMenu.getByRole("button", { name: "Save Game", exact: true }).click();
  await saveMenu.getByLabel("Save name").fill("My save");
  await saveMenu.locator('[data-slot="3"] [data-slot-action="save"]').click();
  await expect(page.getByRole("status")).toHaveText("Saved to slot 3.");

  // Reload: the core starts a new game, so the hash differs until a load.
  await page.reload();
  await waitForMap(page);
  const freshHash = await hashOf(page);
  expect(freshHash).not.toBe(savedHash);

  // Slot 3 is listed under Load Game; loading it restores the saved hash.
  const loadMenu = await openGameMenu(page);
  await loadMenu.getByRole("button", { name: "Load Game", exact: true }).click();
  await loadMenu.locator('[data-slot="3"] [data-slot-action="load"]').click();
  await expect(page.getByRole("status")).toHaveText("Loaded slot 3.", { timeout: 20_000 });
  const loadedHash = await hashOf(page);
  expect(loadedHash).toBe(savedHash);

  // The Continue save: the automatic save of the current turn, written to slot 9.
  const turnHash = await nextTurn(page, true);
  expect(turnHash).not.toBe(savedHash);
  await page.evaluate(async () => {
    const game = (window as unknown as { mystGame: MystGame }).mystGame;
    const store = (window as unknown as { mystStorage: SaveStore }).mystStorage;
    await store.write(9, await game.bytes());
  });

  // After a reload Continue is offered, and it loads the Continue save.
  await page.reload();
  await waitForMap(page);
  const continueMenu = await openGameMenu(page);
  await continueMenu.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Loaded slot 9.", { timeout: 20_000 });
  expect(await hashOf(page)).toBe(turnHash);
});
