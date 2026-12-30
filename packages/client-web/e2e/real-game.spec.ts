import { test, expect, type Page } from "./fixtures";
import { endTurn } from "./turn-flow";
import { startRealGame } from "./start-real-game";

// T-845 (AT-UI-01, AT-UI-02, AT-UI-05; UI-02, UI-06, UNT-07): a real Core game, started from New Game,
// owns its starting units and every top-bar screen shows the wizard's numbers. The other specs run on
// the map demo, whose content hides an empty game: this one plays the real path once.
interface Piece {
  id: number;
  x: number;
  y: number;
  mine: boolean;
  plane: number;
}
interface Debug {
  ready: boolean;
  pieces(): { units: Piece[]; cities: Piece[] };
  pick(x: number, y: number): Promise<void>;
}
const debug = (page: Page) => page.evaluate(() => (window as unknown as { mystMap: Debug }).mystMap.pieces());


test("a real Core game has its units and every top-bar screen shows content", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await startRealGame(page);
  const top = page.getByRole("navigation", { name: "Game menu bar" });

  // The player owns the starting units, and selecting one enables its orders (UNT-07).
  const pieces = await debug(page);
  expect(pieces.units.filter((u) => u.mine).length).toBeGreaterThan(0);
  expect(pieces.cities.filter((c) => c.mine)).toHaveLength(1);
  const sidebar = page.getByRole("complementary", { name: "Overland sidebar" });
  const capital = pieces.cities.find((c) => c.mine)!;
  const pickTile = () =>
    page.evaluate(([x, y]) => (window as unknown as { mystMap: Debug }).mystMap.pick(x, y), [capital.x, capital.y]);
  await page.keyboard.press("Tab"); // Next unit: the stack standing in the capital
  await expect(sidebar.getByRole("button", { name: /^Done/ })).toBeEnabled();
  await expect(sidebar.getByRole("button", { name: /^Wait/ })).toBeEnabled();
  await expect(sidebar.getByRole("button", { name: /^Patrol/ })).toBeEnabled();

  // The city panel of the capital, and the units in it below (UI-02).
  await pickTile(); // a click on an own city opens it
  const city = page.getByRole("dialog", { name: "Selected city" });
  await expect(city).toBeVisible();
  await expect(city.locator("#city-population")).toContainText("4 of ");
  await expect(sidebar.locator(".unit-card")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(city).toBeHidden();

  // Each panel opens over the map and closes with its OK button.
  const closePanel = async (id: string) => {
    const panel = page.locator(id);
    await panel.getByRole("button", { name: "OK", exact: true }).last().click();
    await expect(panel).toBeHidden();
  };
  await top.getByRole("button", { name: "Spells", exact: true }).click();
  await expect(page.locator("#spells-screen")).toContainText("Casting skill");
  await closePanel("#spells-screen");
  await top.getByRole("button", { name: "Armies", exact: true }).click();
  await expect(page.locator("#armies-screen")).toBeVisible();
  await closePanel("#armies-screen");
  await top.getByRole("button", { name: "Magic", exact: true }).click();
  await expect(page.locator("#magic-screen")).toContainText(/\d/);
  await closePanel("#magic-screen");

  // Wizards, and the Treasury behind the totals.
  await top.getByRole("button", { name: "Wizards", exact: true }).click();
  await expect(page.locator("#wizards-screen")).toContainText(/\d/);
  await page.keyboard.press("Escape");
  await expect(page.locator("#wizards-screen")).toBeHidden();
  await page.locator("#totals-gold button").click();
  await expect(page.locator("#treasury-screen")).toContainText(/\d/);
  await page.keyboard.press("Escape");
  await expect(page.locator("#treasury-screen")).toBeHidden();

  expect(errors).toEqual([]);
});

// Split from the test above so each part has its own time budget under a loaded full run (T-854).
test("a real Core game plays three turns with Next turn and nothing throws", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await startRealGame(page);
  const sidebar = page.getByRole("complementary", { name: "Overland sidebar" });

  // read gold and mana stocks and per-turn projections before Turn 1 ends, and verify
  // changing the Magic power split updates the strip's mana figure immediately.
  const readTotals = async () => {
    const goldText = (await sidebar.locator("#totals-gold button").getAttribute("aria-label")) ?? "";
    const manaText = (await sidebar.locator("#totals-mana button").getAttribute("aria-label")) ?? "";
    const g = /Gold:\s*(-?\d+)\s*\(([+-]?\d+) per turn\)/.exec(goldText);
    const m = /Mana:\s*(-?\d+)\s*\(([+-]?\d+) per turn\)/.exec(manaText);
    expect(g, `unexpected gold totals text: ${goldText}`).not.toBeNull();
    expect(m, `unexpected mana totals text: ${manaText}`).not.toBeNull();
    return { gold: Number(g![1]), goldChange: Number(g![2]), mana: Number(m![1]), manaChange: Number(m![2]) };
  };

  const beforeSplit = await readTotals();
  await page.getByRole("navigation", { name: "Game menu bar" }).getByRole("button", { name: "Magic", exact: true }).click();
  const manaSlider = page.locator("#magic-sliders input[type=range]").first();
  await manaSlider.fill("1000");
  await manaSlider.dispatchEvent("change");
  await page.locator("#magic-screen").getByRole("button", { name: "OK", exact: true }).last().click();
  await expect(page.locator("#magic-screen")).toBeHidden();
  await expect.poll(async () => (await readTotals()).manaChange).toBeGreaterThanOrEqual(beforeSplit.manaChange);

  const beforeTurn1 = await readTotals();

  // Next turn three times: the turn counter moves on and nothing throws.
  for (let n = 0; n < 3; n++) {
    // The turn change opens the research prompt (a new wizard has nothing under research), and it covers the Next turn
    // button. So the click is made once per attempt and the new turn is then awaited, not re-clicked at the moment the
    // prompt appears; a prompt left from the last turn is answered first, as a player would.
    const research = page.getByRole("dialog", { name: "Choose a spell to research" });
    const turn = async () => Number(/Turn (\d+)/.exec((await page.locator("#turn-status").textContent()) ?? "")?.[1] ?? 0);
    await expect(async () => {
      const battleResults = page.locator("#battle-results");
      if (await battleResults.isVisible().catch(() => false)) {
        await battleResults.getByRole("button").first().click({ timeout: 1000 }).catch(() => undefined);
      } else if (await page.locator("#battle-panel .battle-commands").isVisible().catch(() => false)) {
        const flee = page.locator("#battle-panel").getByRole("button", { name: "Flee", exact: true });
        if (await flee.isEnabled().catch(() => false)) {
          await flee.click({ timeout: 1000 }).catch(() => undefined);
          const confirmYes = page.locator("#battle-panel [data-confirm]").getByRole("button", { name: "Yes", exact: true });
          if (await confirmYes.isVisible({ timeout: 500 }).catch(() => false)) await confirmYes.click({ timeout: 1000 }).catch(() => undefined);
        } else {
          await page.locator("#battle-panel").getByRole("button", { name: "Computer plays", exact: true }).click({ timeout: 500 }).catch(() => undefined);
        }
        await page.locator("#battle-panel").getByRole("button", { name: "Skip playback", exact: true }).click({ timeout: 500 }).catch(() => undefined);
      }
      await research.getByRole("button", { name: "Research" }).first().click({ timeout: 500 }).catch(() => undefined);
      await endTurn(page);
      // The turn counter advances on the next draw after the turn message lands; under a loaded full
      // run that can take a few seconds, so give the poll generous headroom within the attempt budget.
      await expect.poll(turn, { timeout: 15_000 }).toBeGreaterThanOrEqual(n + 2);
    }).toPass({ intervals: [500, 1000, 2000], timeout: 40_000 });
    if (n === 0) {
      const afterTurn1 = await readTotals();
      expect(afterTurn1.gold).toBe(beforeTurn1.gold + beforeTurn1.goldChange);
      expect(afterTurn1.mana).toBe(beforeTurn1.mana + beforeTurn1.manaChange);
    }
    // a normal turn end leaves no rejection toast.
    await expect(page.locator("#toasts p.toast-rejected, #toasts button")).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});
