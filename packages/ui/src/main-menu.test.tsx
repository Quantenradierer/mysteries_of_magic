import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { SaveEntry } from "client-sdk";
import { english } from "i18n";
import { formatSaveTimestamp } from "./game-menu";
import { HOTKEYS, MainMenuView, MenuItem, MenuPage, visibleItems } from "./main-menu";
import { NewGameView } from "./new-game-screen";
import { defaultOptions, type NewGameLists } from "./new-game";

const entry = (slot: number): SaveEntry => ({ slot, title: "Game", turn: 1, savedAt: "2026-12-05T10:00:00Z", size: 10 });
const noop = () => undefined;
const menu = (saves: SaveEntry[], page: MenuPage = MenuPage.Main, appShell = false) =>
  renderToStaticMarkup(<MainMenuView page={page} saves={saves} onItem={noop} onSlot={noop} onBack={noop} appShell={appShell} />);

describe("main menu (SET-01, AT-SET-01; T-888)", () => {
  it("on a fresh install offers New Game first, with the flat list at the same level as Settings", () => {
    // SET-01, SYS-04: Continue and Load Game are hidden when no such save exists, so New Game leads.
    expect(visibleItems([])).toEqual([MenuItem.New, MenuItem.Multiplayer, MenuItem.Settings, MenuItem.HallOfFame]);
    const html = menu([], MenuPage.Main, false);
    expect(html).toContain(english.t("ui/menu/new-game"));
    expect(html).not.toContain(english.t("ui/menu/load-game"));
    expect(html).toContain(english.t("ui/menu/multiplayer"));
    expect(html).toContain(english.t("ui/settings/open"));
    // T-888: no "Extras" heading or group; secondary items are flat items like Settings.
    expect(html).not.toContain("menu-extras");
    expect(html).not.toContain("<h3>");
    expect(html).toContain(english.t("ui/menu/hall-of-fame"));
    expect(html).not.toContain(english.t("ui/mods/open"));
    expect(html).not.toContain(english.t("ui/editor/open"));
    expect(html).not.toContain(english.t("ui/menu/credits"));
    expect(html).not.toContain(english.t("ui/menu/exit"));
    expect(html).not.toContain(english.t("ui/menu/continue"));
    expect(html).toContain("menu-item-primary");
    expect(html).toContain("menu-item-secondary");
    expect(html).toContain("menu-item-divider");
    expect(html).toContain("menu-btn-lead");
    expect(html).toContain('data-hotkey="[N]"');
    expect(html).toContain('data-hotkey="[H]"');
    // UX-31: every entry shows a hint.
    for (const hint of ["[M]", "[S]"]) expect(html).toContain(`data-hotkey="${hint}"`);
  });

  it("shows Continue first with the save's wizard, turn and time when a save exists", () => {
    // T-888: after Continue the order is New Game, then Load Game (offered for a named save).
    expect(visibleItems([entry(9)])).toEqual([MenuItem.Continue, MenuItem.New, MenuItem.Multiplayer, MenuItem.Settings, MenuItem.HallOfFame]);
    expect(visibleItems([entry(2), entry(9)])).toEqual([MenuItem.Continue, MenuItem.New, MenuItem.Load, MenuItem.Multiplayer, MenuItem.Settings, MenuItem.HallOfFame]);
    expect(visibleItems([entry(2)])).toEqual([MenuItem.New, MenuItem.Load, MenuItem.Multiplayer, MenuItem.Settings, MenuItem.HallOfFame]);
    const html = menu([entry(9)], MenuPage.Main);
    expect(html).toContain(english.t("ui/menu/continue-details", { title: "Game", turn: 1, savedAt: formatSaveTimestamp("2026-12-05T10:00:00Z") }));
    expect(html).not.toContain("2026-12-05T10:00:00Z");
  });

  it("maps the hotkeys C, L, N, M, S and H to their items (T-888 dropped the Quit hotkey)", () => {
    expect(HOTKEYS).toEqual({ c: MenuItem.Continue, l: MenuItem.Load, n: MenuItem.New, m: MenuItem.Multiplayer, s: MenuItem.Settings, h: MenuItem.HallOfFame });
  });

  it("offers Exit only in an installed app shell", () => {
    expect(menu([], MenuPage.Main, true)).toContain(english.t("ui/menu/exit"));
    expect(menu([], MenuPage.Main, false)).not.toContain(english.t("ui/menu/exit"));
  });

  it("lists only named saves on the Load page", () => {
    const html = menu([entry(2), entry(9)], MenuPage.Load);
    expect(html).toContain(english.t("ui/game/slot-row", { slot: 2, title: "Game", turn: 1, savedAt: formatSaveTimestamp("2026-12-05T10:00:00Z") }));
    expect(html).not.toContain("2026-12-05T10:00:00Z");
    expect(html).not.toContain(english.t("ui/menu/new-game"));
  });
});

const lists: NewGameLists = {
  difficulties: [{ id: "d/normal", nameKey: "core/difficulty/normal", gold: 75 }],
  lands: [{ id: "l/medium", nameKey: "ui/new-game/land/medium", pct: 20 }],
  magics: [{ id: "m/normal", nameKey: "ui/new-game/magic/normal", pct: 100 }],
  wizards: { min: 2, max: 14 },
  map: { maxWidth: 240, maxHeight: 160, defaultWidth: 60, defaultHeight: 40 },
};

describe("new-game screen (AT-NFR-01)", () => {
  const html = renderToStaticMarkup(
    <NewGameView lists={lists} options={defaultOptions(lists)} onChange={noop} onStart={noop} onBack={noop} />,
  );

  it("offers single-player and hotseat, with online left to the Multiplayer item (UX-17)", () => {
    expect(html).toContain(english.t("ui/new-game/mode/single"));
    expect(html).toContain(english.t("ui/new-game/mode/hotseat"));
    expect(html).not.toContain(english.t("ui/new-game/mode/online"));
  });

  it("shows the step header, option effects, the opponents range and map presets (T-877, T-904)", () => {
    expect(html).toContain('aria-current="step"');
    expect(html).toContain(english.t("core/difficulty/normal/desc") === "core/difficulty/normal/desc" ? "option-effect" : english.t("core/difficulty/normal/desc"));
    expect(html).toContain('type="range"');
    expect(html).toContain('min="1"');
    expect(html).toContain('max="13"');
    expect(html).toContain("<output aria-live=\"polite\">1</output>");
    expect(html).toContain("1–13");
    expect(html).not.toContain("1 of 1 to 13");
    expect(html).toContain(english.t("ui/new-game/land"));
    expect(html).toContain(english.t("ui/new-game/map-preset/custom"));
    expect(html).toContain('<details class="advanced">'); // the game rules live there (UX-22)
    expect(html).toContain('aria-keyshortcuts="Escape"');
    expect(html).toContain('class="setup-actions"');
    expect(html.indexOf(">" + english.t("ui/new-game/step/back") + "</button>")).toBeLessThan(html.indexOf(">" + english.t("ui/new-game/step/next") + "</button>"));
    // AI vs AI is for testing only and must not appear in the player-facing menu.
    const adv = html.slice(html.indexOf('<details class="advanced">'));
    expect(adv).not.toContain("data-ai-vs-ai");
    expect(html).not.toContain(english.t("ui/new-game/mode/ai-vs-ai"));
    expect(adv).toContain(english.t("ui/new-game/map-preset/custom"));
    expect(html).not.toMatch(/Step \d of \d<\/p>/);
  });

  it("shows the width and height boxes bounded to 240 x 160 only for a custom map size", () => {
    const custom = renderToStaticMarkup(
      <NewGameView lists={lists} options={{ ...defaultOptions(lists), width: 61, height: 40 }} onChange={noop} onStart={noop} onBack={noop} />,
    );
    expect(custom).toMatch(/max="240"/);
    expect(custom).toMatch(/max="160"/);
    expect(html).not.toMatch(/max="240"/);
  });

  it("shows Human and Opponents sliders in hotseat mode instead of per-seat toggles (T-196b)", () => {
    const hotseat = renderToStaticMarkup(
      <NewGameView lists={lists} options={{ ...defaultOptions(lists), mode: 1, humans: 5, ai: 4, wizards: 9, autoSeats: [5, 6, 7, 8] }} onChange={noop} onStart={noop} onBack={noop} />,
    );
    expect(hotseat).toContain('id="new-game-humans"');
    expect(hotseat).toContain('id="new-game-opponents"');
    expect(hotseat).toContain(english.t("ui/new-game/seat/human"));
    expect(hotseat).toContain(english.t("ui/new-game/opponents"));
    expect(hotseat).not.toContain('class="hotseat-seat"');
    const fresh = renderToStaticMarkup(
      <NewGameView lists={lists} options={{ ...defaultOptions(lists), mode: 1 }} onChange={noop} onStart={noop} onBack={noop} onQuick={noop} />,
    );
    expect(fresh).toContain(english.t("ui/new-game/quick-start"));
  });
});
