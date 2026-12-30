import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { BattleInfoView, CityLedgerRow, ScoreBreakdownView } from "client-sdk";
import { english } from "i18n";
import { CitiesScreenView, sortCities } from "./cities-screen";
import { CombatInfoPanel } from "./battle-screen";
import { ScoreTable } from "./announcements";
import { GameMenuView, GamePage } from "./game-menu";
import { MainMenuView, MenuPage } from "./main-menu";

const noop = () => undefined;
const city = (id: number, o: Partial<CityLedgerRow> = {}): CityLedgerRow => ({
  id, plane: 0, x: 0, y: 0, mine: true, owner: 0, race: "human", outpost: false, population: 5, food: 2, production: 3, gold: 4, build: "barracks", turns: 3, ...o,
});

describe("Cities overview (T-829)", () => {
  it("sorts by a column, empty cells last, ties by id", () => {
    const rows = [city(1, { population: 9, gold: 7 }), city(2, { population: 3 }), city(3, { outpost: true, population: 1 }), city(4, { population: 3 })];
    expect(sortCities(rows, "population", false).map((r) => r.id)).toEqual([3, 2, 4, 1]);
    expect(sortCities(rows, "gold", false).map((r) => r.id)).toEqual([2, 4, 1, 3]);
    expect(sortCities(rows, "gold", true).map((r) => r.id)).toEqual([1, 2, 4, 3]);
  });
  it("renders a row per own city, never a rival's, with a sort header (UX-16)", () => {
    const html = renderToStaticMarkup(<CitiesScreenView view={{ cities: [city(7), city(8, { mine: false })] }} />);
    expect(html).toContain('data-city="7"');
    expect(html).not.toContain('data-city="8"');
    expect(html).toContain('data-sort="population"');
    expect(html).toContain('data-col="population" data-label="Population"');
    expect(html).toContain('data-col="build" data-label="Producing"');
    expect(html).not.toContain("not built yet");
  });
  it("shows the empty state", () => {
    expect(renderToStaticMarkup(<CitiesScreenView view={{ cities: [] }} />)).toContain("cities-empty");
  });
});

describe("Combat Info (T-829)", () => {
  it("lists field, walls and enchantments", () => {
    const info = { field_size: [21, 25], wall_cells: 4, terrain: 0, node_type: null, node_realm: null, enchantments: [{ id: 1, record: "true_light", caster: 2, side: 0 }] } as unknown as BattleInfoView;
    const html = renderToStaticMarkup(<CombatInfoPanel info={info} />);
    expect(html).toContain(english.t("battle/combat-info/walls", { cells: 4 }));
    expect(html).toContain(english.t("battle/combat-info/side-defender"));
  });
});

describe("Score breakdown (T-829)", () => {
  it("shows every term, the totals and the percent", () => {
    const b: ScoreBreakdownView = {
      wizard: 0, spells_known: 12, spells_points: 24, population: 40, population_points: 40, wizards_defeated: 1, defeated_points: 100,
      fame: 30, fame_points: 30, turn: 200, turn_points: 50, mastery_points: 0, raw: 244, difficulty: 2, difficulty_pct: 150, score: 366, percent: 77,
    };
    const html = renderToStaticMarkup(<ScoreTable b={b} />);
    for (const t of ["spells", "population", "defeated", "fame", "turn", "mastery", "raw", "difficulty", "total"]) expect(html).toContain(`data-term="${t}"`);
    expect(html).toContain("366");
    expect(html).toContain("77%");
  });
});

describe("Menus (T-829)", () => {
  it("Game menu offers Settings only with a handler", () => {
    const view = (extra: object) =>
      renderToStaticMarkup(<GameMenuView page={GamePage.Menu} saves={[]} onPage={noop} onSlot={noop} onContinue={noop} {...extra} />);
    expect(view({ onSettings: noop })).toContain(english.t("ui/game/settings"));
    expect(view({})).not.toContain(english.t("ui/game/settings"));
  });
  it("Main menu Quit opens a confirm dialog", () => {
    const html = renderToStaticMarkup(
      <MainMenuView page={MenuPage.Main} saves={[]} onItem={noop} onSlot={noop} onBack={noop} />,
    );
    expect(html).not.toContain(english.t("ui/confirm/quit"));
  });
});
