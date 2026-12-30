import { test, expect, type Page } from "./fixtures";
import { endTurn } from "./turn-flow";
import { startRealGame } from "./start-real-game";

test.use({ actionTimeout: 15_000 });

// The four leftovers of the UX review: hover cards and city names (UX-10), wizard names inside the save (B-20),
// casting progress and the aiming banner (UX-04), and the ending (UX-25).
interface Dbg {
  mystMap: { ready: boolean; wizard(): number; rival(): Promise<number>; point(x: number, y: number): { x: number; y: number } | null; pieces(): { cities: { id: number; x: number; y: number; mine: boolean }[]; units: { x: number; y: number }[] } };
  mystBench: { core: { submit(seat: number, cmd: unknown): Promise<{ t: string }>; decisions(seat: number): Promise<{ id: number; kind: string }[]> } };
}
const shot = (page: Page, name: string) => (process.env.UX_SHOTS ? page.screenshot({ path: `${process.env.UX_SHOTS}/${name}.png` }) : undefined);
const openGame = async (page: Page) => {
  await page.getByRole("navigation", { name: "Game menu bar" }).getByRole("button", { name: "Game", exact: true }).click();
  return page.getByRole("dialog");
};

/** The page's demo game, with the debug commands that set a scene. */
async function demoGame(page: Page) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?dev=replays");
  await page.waitForFunction(() => (window as unknown as Dbg).mystMap?.ready === true, null, { timeout: 60_000 });
  const send = (cmd: unknown, seat = 0) => page.evaluate(([c, s]) => (window as unknown as Dbg).mystBench.core.submit(s as number, c), [cmd, seat] as const);
  const debug = async (op: unknown) => expect((await send({ t: "Debug", op })).t).toBe("Ok");
  const me = await page.evaluate(() => (window as unknown as Dbg).mystMap.wizard());
  return { send, debug, me };
}

test("a card names what the pointer rests on, and a save brings its wizard's name to another browser", async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await startRealGame(page);
  const tips = page.getByRole("button", { name: /skip/i });
  if (await tips.first().isVisible().catch(() => false)) await tips.first().click();

  // The game opens near the capital: a capital close to the map's top or bottom edge is off the middle of the view.
  const box = (await page.locator("#map canvas").boundingBox())!;
  const capital = await page.evaluate(() => {
    const map = (window as unknown as Dbg).mystMap;
    const city = map.pieces().cities.find((c) => c.mine)!;
    return map.point(city.x, city.y)!;
  });
  const card = page.locator("#hover-card .hover-card");
  await shot(page, "start");
  // One move and a wait: the card comes when the pointer rests, so moving away again would only start it over.
  await page.mouse.move(box.x + 20, box.y + box.height / 2);
  await page.mouse.move(capital.x, capital.y, { steps: 4 });
  await expect(card.locator('[data-hover="city"]')).toBeVisible({ timeout: 30_000 });
  await expect(card).toContainText("Yours");
  await shot(page, "hover-city");
  await page.mouse.move(box.x + box.width / 2, 5);
  await expect(card).toHaveCount(0);

  const menu = await openGame(page);
  await menu.getByRole("button", { name: "Save Game", exact: true }).click();
  await menu.locator('[data-slot="2"] [data-slot-action="save"]').click();
  await expect(page.getByText("Saved to slot 2.")).toBeVisible();
  // Another browser has the file, not what this one remembers beside it.
  await page.evaluate(() => localStorage.clear());
  await page.goto("/?dev=replays");
  await page.reload();
  // The dev page starts its own demo game after its replays, which would take the place of a game loaded before that.
  await page.waitForFunction(() => (window as unknown as Dbg).mystMap?.ready === true, null, { timeout: 60_000 });
  await page.getByRole("region", { name: "Mysteries of Magic", exact: true }).getByRole("button", { name: "Load Game", exact: true }).click();
  const list = await page.evaluate(async () => (await (window as unknown as { mystStorage: { list(): Promise<{ slot: number; wizard?: string }[]> } }).mystStorage.list()).find((s) => s.slot === 2));
  expect(list?.wizard).toBeTruthy();
  await page.getByRole("button", { name: /^Slot 2: / }).click();
  await page.waitForSelector('#app[data-route="playing"]', { timeout: 60_000 });
  await page.locator("#screen .topbar").getByRole("button", { name: "Wizards", exact: true }).click();
  await expect(page.locator("#wizards")).toContainText(list!.wizard!);
  await page.keyboard.press("Escape");
  const loadMenu = await openGame(page);
  await loadMenu.getByRole("button", { name: "Load Game", exact: true }).click();
  await expect(loadMenu.locator('[data-slot="2"]')).toContainText(list!.wizard!);
  await shot(page, "save-list");
});

test("a spell shows its progress, and asks for its target over a free map", async ({ page }) => {
  test.setTimeout(120_000);
  const { debug, me } = await demoGame(page);
  const spell = "test:spell/alpha-ward";
  await debug({ op: "LearnSpell", wizard: me, spell });
  await debug({ op: "SetWizardStat", wizard: me, stat: "mana", value: "200" });
  await debug({ op: "SetWizardSkill", wizard: me, points: "30" });
  await page.locator("#screen .topbar").getByRole("button", { name: "Spells", exact: true }).click();
  await page.locator(`[data-spell="${spell}"] .spell-cast-btn`).click();
  await page.keyboard.press("Escape");
  const line = page.locator(".progress-cast");
  await expect(line).toContainText("mana");
  await shot(page, "casting");

  // Stopping asks first; "No" keeps the spell.
  await line.getByRole("button", { name: "Cancel" }).click();
  await page.locator('[data-confirm="cancel-cast"]').getByRole("button", { name: "No" }).click();
  await expect(line).toBeVisible();
  await debug({ op: "SetWizardSkill", wizard: me, points: "2500" });
  await endTurn(page);
  const banner = page.locator("#aim-banner");
  await expect(banner).toBeVisible({ timeout: 15_000 });
  await shot(page, "aim");
  // "Later" frees the map; the list brings the spell back.
  await banner.getByRole("button", { name: "Later" }).click();
  await expect(banner).toHaveCount(0);
  // The turn button selected a unit on its way, which folds the list to its heading.
  await page.locator(".waiting:not([open]) > summary").click();
  await page.locator('.waiting-row[data-waiting="target"]').click();
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: "Cancel cast" }).click();
  await page.locator('[data-confirm="cancel-cast"]').getByRole("button", { name: "Yes" }).click();
  await expect(banner).toHaveCount(0);
  await expect(line).toHaveCount(0);
});

test("a won game ends with its picture, its figures and three ways on", async ({ page }) => {
  const { send, debug, me } = await demoGame(page);
  // The rival's last city falls: the game is won.
  const rival = await page.evaluate(() => (window as unknown as Dbg).mystMap.rival());
  const city = await page.evaluate(() => (window as unknown as Dbg).mystMap.pieces().cities[0]!.id);
  expect(await send({ t: "SetCityOwner", city, wizard: rival })).toMatchObject({ t: "Ok" });
  await debug({ op: "SetCityInt", city, key: "core:component/fortress", value: "1" });
  await debug({ op: "OpenDecision", seat: 0, kind: "conquest.razeOrOccupy", options: ["occupy", "raze"], default: "occupy", parts: { texts: [], lists: [], numbers: [["core:conquest/city", city], ["core:conquest/wizard", me]] } });
  const decision = await page.evaluate(async () => (await (window as unknown as Dbg).mystBench.core.decisions(0)).find((d) => d.kind === "conquest.razeOrOccupy")!.id);
  const reply = await send({ t: "Decide", decision, option: "occupy" });
  expect(reply.t).toBe("Ok");
  // The conquest's own story comes first; the fixture skips it.
  await expect(page.locator('[data-sequence="gameWin"]')).toBeVisible();
  await shot(page, "victory");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  const end = page.locator('[data-sequence="score"]');
  await expect(end.locator(".end-facts")).toBeVisible();
  await shot(page, "ending");
  await end.getByRole("button", { name: "Look at the map" }).click();
  await expect(end).toHaveCount(0);
  await expect(page.locator("#map canvas")).toBeVisible();
});
