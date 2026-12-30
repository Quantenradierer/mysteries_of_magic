import { test, expect, type Page } from "./fixtures";
import { endTurn } from "./turn-flow";
import type { SaveStore } from "client-sdk";

// AT-SET-01 and AT-SET-02 (SET-01, T-105; T-888): a fresh install offers New Game, Multiplayer, Settings,
// Hall of Fame, Mods and the Data editor in one flat list — Continue and Load Game are hidden when no such
// save exists (SET-01, SYS-04); with saves in place Continue appears first with the save's details, and
// each hotkey (C, L, N, H) opens its item. A browser tab has no exit item at all.
// `window.mystStorage` and `window.mystGame` are the page's debug hooks (main.ts).
interface MystGame {
  bytes(): Promise<Uint8Array>;
}

const menu = (page: Page) => page.getByRole("region", { name: "Mysteries of Magic", exact: true });

test("fresh install shows the flat list and no exit item (AT-SET-01)", async ({ page }) => {
  await page.goto("/?dev=replays");
  // The first-run intro is a full-screen presentation over the menu; skip it when it shows. The fixture's
  // locator handler intercepts the Skip click, so wait for the intro to leave before touching the menu.
  const intro = page.locator("[data-presentation]").first();
  if (await intro.isVisible({ timeout: 5_000 }).catch(() => false)) {
    await expect(intro).toBeHidden({ timeout: 10_000 });
  }
  for (const name of ["New Game", "Multiplayer", "Settings", "Hall of Fame"]) {
    await expect(menu(page).getByRole("button", { name, exact: true })).toBeVisible();
  }
  await expect(menu(page).getByRole("button", { name: "Mods", exact: true })).toHaveCount(0);
  await expect(menu(page).getByRole("button", { name: "Data editor", exact: true })).toHaveCount(0);
  // SET-01, SYS-04: Load Game is hidden too when no named save exists.
  await expect(menu(page).getByRole("button", { name: "Load Game", exact: true })).toHaveCount(0);
  // T-888: a browser tab has no exit item.
  await expect(menu(page).getByRole("button", { name: "Exit", exact: true })).toHaveCount(0);
  await expect(menu(page).getByRole("link", { name: /credits/i })).toHaveCount(0);
  await expect(menu(page).getByRole("button", { name: "Continue", exact: true })).toHaveCount(0);
});

test("with a save, Continue is first and each hotkey opens its item (AT-SET-02)", async ({ page }) => {
  // Quit calls window.close(); Firefox really closes the script-opened test page, so stub it out.
  await page.addInitScript(() => {
    window.close = () => {};
  });
  await page.goto("/?dev=replays");
  await page.waitForFunction(() => (window as unknown as { mystGame?: unknown }).mystGame !== undefined);
  // The Continue save (slot 9) and a named save (slot 2), both written from the page's game.
  await page.evaluate(async () => {
    const hooks = window as unknown as { mystGame: MystGame; mystStorage: SaveStore };
    const bytes = await hooks.mystGame.bytes();
    await hooks.mystStorage.write(9, bytes);
    await hooks.mystStorage.write(2, bytes);
  });
  await page.reload();
  // The first-run intro is a full-screen presentation over the menu; skip it when it shows. The fixture's
  // locator handler intercepts the Skip click, so wait for the intro to leave before touching the menu.
  const intro = page.locator("[data-presentation]").first();
  if (await intro.isVisible({ timeout: 5_000 }).catch(() => false)) {
    await expect(intro).toBeHidden({ timeout: 10_000 });
  }
  // T-888: Continue is the first item when a save exists and carries the save's details.
  const items = menu(page).locator("ul").getByRole("button");
  await expect(items.first()).toBeVisible();
  await expect(items.first()).toContainText("Continue");
  await expect(items.first()).toContainText(/turn \d+/i);
  await expect(menu(page).getByRole("button", { name: "Load Game", exact: true })).toBeVisible();

  await page.keyboard.press("l");
  await expect(menu(page).getByRole("heading", { name: "Load a game", exact: true })).toBeVisible();
  await menu(page).getByRole("button", { name: "Back", exact: true }).click();

  await page.keyboard.press("n");
  await expect(page.getByRole("region", { name: "New game", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();

  await page.keyboard.press("h");
  await expect(page.getByRole("region", { name: "Hall of Fame", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();

  // T-888: no Quit item in a browser tab; the C hotkey continues the save instead.
  await page.keyboard.press("c");
  await expect(page.locator("#menu-notice")).toHaveText("");
  await expect(page.locator("#map")).toBeVisible();
});

test("the menu re-reads the saves each time it shows again", async ({ page }) => {
  await page.goto("/?dev=replays");
  await page.waitForFunction(() => (window as unknown as { mystGame?: unknown }).mystGame !== undefined);
  await expect(menu(page).getByRole("button", { name: "Load Game", exact: true })).toHaveCount(0);
  await menu(page).getByRole("button", { name: "Hall of Fame", exact: true }).click();
  // A save written while another screen shows, as a game played since the menu was mounted would.
  await page.evaluate(async () => {
    const hooks = window as unknown as { mystGame: MystGame; mystStorage: SaveStore };
    await hooks.mystStorage.write(2, await hooks.mystGame.bytes());
  });
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(menu(page).getByRole("button", { name: "Load Game", exact: true })).toBeVisible();
});

// T-861: the hotseat start runs the wizard and setup screens once per human seat.
async function pickSeats(page: import("@playwright/test").Page, humans: number): Promise<void> {
  for (let seat = 0; seat < humans; seat++) {
    const wizard = page.getByRole("region", { name: "Choose your wizard", exact: true });
    await expect(wizard.getByText(`Seat ${seat + 1} of ${humans}`)).toBeVisible();
    await wizard.getByRole("radio").nth(seat).check();
    await wizard.getByRole("button", { name: "Next", exact: true }).click();
    const setup = page.getByRole("region", { name: "Choose your spells, race and banner", exact: true });
    const ok = setup.getByRole("button", { name: "Next", exact: true });
    // T-876: spell checkboxes are hidden inside option cards (display: none), so click the card label
    // instead of calling .check() on the hidden input.
    const cards = setup.getByRole("group", { name: "Starting spells" }).locator("label.option-card");
    for (let i = 0; i < 200 && (await ok.isDisabled()); i++) {
      const total = await cards.count();
      let taken = false;
      for (let n = 0; n < total; n++) {
        const card = cards.nth(n);
        const box = card.locator("input[type=checkbox]");
        if ((await box.isEnabled()) && !(await box.isChecked())) {
          await card.click();
          taken = true;
          break;
        }
      }
      if (!taken) break;
    }
    // Races and banners already taken by an earlier seat are disabled: pick the first free one.
    // T-876: race and banner are segmented controls (radiogroups of radio buttons), so they are
    // clicked, not checked: `.check()` only selects real input elements.
    for (const group of ["Race", "Banner"]) {
      const radios = setup.getByRole("radiogroup", { name: group }).getByRole("radio");
      const total = await radios.count();
      for (let n = 0; n < total; n++) {
        if (await radios.nth(n).isEnabled()) {
          await radios.nth(n).click();
          break;
        }
      }
    }
    await expect(ok).toBeEnabled();
    await ok.click();
  }
  // The game has started once the router shows the playing screen; the map and HUD are visible from then on.
  await page.waitForSelector('#app[data-route="playing"]', { timeout: 60_000 });
}

test("hotseat starts a game from the new-game screen (T-105b1)", async ({ page }) => {
  await page.goto("/?dev=replays");
  // The fixture's locator handler intercepts the Skip click; wait for the intro to leave before the menu.
  const intro = page.locator("[data-presentation]").first();
  if (await intro.isVisible({ timeout: 5_000 }).catch(() => false)) {
    await expect(intro).toBeHidden({ timeout: 10_000 });
  }
  await page.getByRole("button", { name: "New Game", exact: true }).click();
  const screen = page.getByRole("region", { name: "New game", exact: true });
  await screen.getByRole("radio", { name: /hotseat/i }).click();
  await screen.getByRole("button", { name: "Next", exact: true }).click();
  await pickSeats(page, 2);
  // T-690: the game starts in the core with seat 0's view: the menu is gone and the map is shown.
  // The handover screen only comes up between turns (hotseat.ts endTurn), so it is still empty.
  await expect(menu(page)).toBeHidden();
  await expect(page.locator("#map")).toBeVisible();
  await expect(page.locator("#handover")).toBeEmpty();
  await expect(page.locator("#menu-notice")).toHaveText("");
});

test("hotseat on Core content: 2 humans and 1 AI play a turn round with a per-seat HUD (T-851)", async ({ page }) => {
  await page.goto("/?dev=replays");
  await page.getByRole("button", { name: "New Game", exact: true }).click();
  const screen = page.getByRole("region", { name: "New game", exact: true });
  await screen.getByRole("radio", { name: /hotseat/i }).click();
  await screen.getByRole("button", { name: "Add AI seat" }).click();
  await screen.getByRole("button", { name: "Next", exact: true }).click();
  await pickSeats(page, 2);
  // UX-29: no second bar; the sidebar names the wizard whose turn it is.
  await expect(page.locator("#hotseat-hud")).toHaveCount(0);
  const mover = page.locator("#mover-status");
  await expect(mover).toContainText(/Current mover: \S/);
  await expect(mover).not.toContainText("Seat 1");
  const first = await mover.textContent();
  // Seat 0 ends its turn: the handover screen comes up.
  await page.evaluate(() => (window as unknown as { mystHotseat: { endTurn(): Promise<void> } }).mystHotseat.endTurn());
  await expect(page.locator("#handover-continue")).toBeVisible();
  await page.locator("#handover-continue").click();
  await expect(mover).not.toHaveText(first!);
  // Seat 1 ends its turn: the AI plays, and the round returns to seat 0 on the next turn.
  await page.evaluate(() => (window as unknown as { mystHotseat: { endTurn(): Promise<void> } }).mystHotseat.endTurn());
  await expect(page.locator("#handover-continue")).toBeVisible();
  await page.locator("#handover-continue").click();
  await expect(mover).toHaveText(first!);
  await expect(page.locator("#screen")).toContainText("Turn 2");
});

test("hotseat on Core content drives the unified Playing HUD across per-seat handover (T-828a)", async ({ page }) => {
  await page.goto("/?dev=replays");
  await page.getByRole("button", { name: "New Game", exact: true }).click();
  const setup = page.getByRole("region", { name: "New game", exact: true });
  await setup.getByRole("radio", { name: /hotseat/i }).click();
  await setup.getByRole("button", { name: "Add AI seat" }).click();
  await setup.getByRole("button", { name: "Next", exact: true }).click();
  await pickSeats(page, 2);

  const shell = page.locator(".screen-playing .playing-shell");
  const screen = page.locator("#screen");
  const map = page.locator("#map");
  await expect(shell).toHaveAttribute("data-hotseat-seat", "0");
  await expect(screen).toBeVisible();
  await expect(map).toBeVisible();
  await expect(screen.locator("#turn-status")).toHaveText("Turn 1");
  await expect(screen.locator("#totals")).toBeVisible();

  // Seat 0 opens the Cities screen, then ends turn through the sidebar turn button.
  await screen.getByRole("button", { name: "Cities", exact: true }).click();
  await expect(page.locator("#cities")).toBeVisible();
  await page.locator("#cities").getByRole("button", { name: /Close/i }).click();
  await endTurn(page);

  await expect(map).toBeHidden();
  await expect(screen).toBeHidden();
  await expect(page.locator("#handover .handover-veil")).toBeVisible();
  await expect(page.locator("#handover .handover-crest")).toBeVisible();
  await page.locator("#handover-continue").click();

  await expect(shell).toHaveAttribute("data-hotseat-seat", "1");
  await expect(screen).toBeVisible();
  await expect(map).toBeVisible();
  await expect(screen.locator("#turn-status")).toHaveText("Turn 1");

  // Seat 1 ends turn via Next turn -> AI seat plays -> Seat 0 sees Turn 2.
  await endTurn(page);
  await expect(page.locator("#handover-continue")).toBeVisible({ timeout: 60_000 });
  await page.locator("#handover-continue").click();
  await expect(shell).toHaveAttribute("data-hotseat-seat", "0");
  await expect(screen.locator("#turn-status")).toHaveText("Turn 2");
});
