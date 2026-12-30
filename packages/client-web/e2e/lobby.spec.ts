import { test, expect, skipIntro, type Browser, type Page } from "./fixtures";

// Two browsers use the lobby on a local `mysteries-server` (T-053a, NFR-01): one creates an online game
// with three seats (two human, one AI) and claims the first human seat; the other lists the game
// and claims the second. The game starts when its last human seat is claimed, and both pages hand
// their seat to the join page. The server is shared by the browser projects, so each test uses its
// own host name and finds its game by that name.
// The lobby opens Core games, so it needs the server that holds the Core content.
const SERVER = `http://127.0.0.1:${process.env.MYSTERIES_E2E_CORE_PORT}`;

const joinState = (page: Page) => page.evaluate(() => window.mystJoin!.state());

async function signIn(browser: Browser, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await skipIntro(page);
  await page.goto(`/?dev=replays&server=${encodeURIComponent(SERVER)}`);
  await page.waitForFunction(() => window.mystJoin?.ready === true, null, { timeout: 30_000 });
  // The page asks the server only while the lobby is on screen (T-921).
  await page.getByRole("button", { name: "Multiplayer", exact: true }).click();
  await expect(page.locator("#lobby-server-dot")).toHaveAttribute("data-status", "reachable", { timeout: 10_000 });
  await page.fill("#lobby-name", name);
  await page.fill("#lobby-password", "test-password-123");
  await page.click("#lobby-save-name");
  await expect(page.locator("#lobby-account")).toHaveText(`Playing as ${name}.`, { timeout: 15_000 });
  return page;
}

test("two browsers create and join an online game with two human seats and one AI", async ({ browser }) => {
  const host = `Ann ${Math.random().toString(36).slice(2, 8)}`;
  const ann = await signIn(browser, host);
  await ann.click("#lobby-tab-create");
  await ann.click("#lobby-create-submit");
  await expect(ann.locator("#lobby-waiting")).toContainText("You hold seat 1");

  const bob = await signIn(browser, `Bob ${host}`);
  const row = bob.locator("li[data-game]", { hasText: `hosted by ${host}` });
  await expect(row).toBeVisible({ timeout: 10_000 });
  await row.locator("[data-claim='1']").click();
  // Bob claimed the last human seat, so the game starts at once and his page joins it.

  // The last human seat is claimed: the game starts, both pages join it with their seat tokens.
  await expect(ann.locator("#join-status")).toHaveText("joined", { timeout: 30_000 });
  await expect(bob.locator("#join-status")).toHaveText("joined", { timeout: 30_000 });
  expect((await joinState(ann))?.seat).toBe(0);
  expect((await joinState(bob))?.seat).toBe(1);
  // The server set the seats up: each player starts with a capital.
  for (const page of [ann, bob]) await expect.poll(async () => (await joinState(page))?.cities.length).toBe(1);
});
