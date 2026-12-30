// Tests for 4X QoL improvements across HUD, Cities, Armies, ConfirmDialog, and Battle.
// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ArmiesView, ArmyUnit, BattleInfoView, BattleView, CityLedgerRow, CombatantView } from "client-sdk";
import { english } from "i18n";
import { ArmiesScreenView, filterUnits, isUnitDamaged } from "./armies-screen";
import { Speed } from "./battle-playback";
import { BattleMode, BattleScreenView } from "./battle-screen";
import { CitiesScreenView, filterCities, isAttentionCity } from "./cities-screen";
import { ConfirmDialog } from "./confirm-dialog";
import { ScreenView } from "./main-screen";

const noop = () => {};

function makeCityRow(overrides: Partial<CityLedgerRow> = {}): CityLedgerRow {
  return {
    id: 1,
    name: "Willowmere",
    mine: true,
    outpost: false,
    owner: 0,
    race: "race/human",
    plane: 0,
    x: 5,
    y: 5,
    population: 5,
    max_pop: 10,
    garrison: 2,
    garrison_limit: 9,
    rebels: 0,
    food: 3,
    production: 8,
    gold: 6,
    build: "building/granary",
    turns: 4,
    ongoing: false,
    queued: 0,
    ...overrides,
  };
}

function makeArmyUnit(overrides: Partial<ArmyUnit> = {}): ArmyUnit {
  return {
    id: 10,
    record: "unit/spearmen",
    plane: 0,
    x: 5,
    y: 5,
    city: "Willowmere",
    status: "idle",
    moves_left: 2,
    hp: 10,
    max_hp: 10,
    upkeep: 1,
    food_upkeep: 1,
    mana_upkeep: 0,
    level: 0,
    xp: 0,
    hero: false,
    ...overrides,
  } as ArmyUnit;
}

describe("4X QoL improvements", () => {
  const roots: Array<{ root: Root; host: HTMLElement }> = [];

  function mount(node: ReactNode): HTMLElement {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    act(() => root.render(node));
    roots.push({ root, host });
    return host;
  }

  afterEach(() => {
    for (const { root, host } of roots.splice(0)) {
      act(() => root.unmount());
      host.remove();
    }
  });

  it("shows deficit warnings and turns-until-depletion tooltips on overland RealmTotals", () => {
    const host = mount(
      <ScreenView
        totals={{ gold: 10, goldChange: -4, mana: 0, manaChange: -3, food: -2 }}
        power={12}
        onOrder={noop}
        onContext={noop}
        onEndTurn={noop}
        onTop={noop}
        onSlot={noop}
        onMinimap={noop}
        onRebind={noop}
        onResetKeys={noop}
        onKeysToggle={noop}
        onNameOk={noop}
        onNameCancel={noop}
      />,
    );

    // The tooltip says what there is and what a turn changes, then the warning.
    const tooltip = (button: HTMLButtonElement, warning: string): void => expect(button.getAttribute("title")).toBe(`${button.getAttribute("aria-label")} — ${warning}`);
    const goldLi = host.querySelector("#totals-gold") as HTMLLIElement;
    const goldBtn = goldLi.querySelector("button") as HTMLButtonElement;
    expect(goldLi.getAttribute("data-depleting")).toBe("true");
    tooltip(goldBtn, english.t("ui/totals/depletes-in", { count: 3 }));
    expect(goldLi.querySelector(".totals-warn")).not.toBeNull();

    const manaLi = host.querySelector("#totals-mana") as HTMLLIElement;
    const manaBtn = manaLi.querySelector("button") as HTMLButtonElement;
    tooltip(
      manaBtn,
      english.t("ui/totals/depleted", { name: english.t("ui/totals/name/mana"), change: "-3" }),
    );

    const foodLi = host.querySelector("#totals-food") as HTMLLIElement;
    const foodBtn = foodLi.querySelector("button") as HTMLButtonElement;
    tooltip(foodBtn, english.t("ui/totals/food-deficit", { change: "-2" }));

    const powerLi = host.querySelector("#totals-power") as HTMLLIElement;
    expect(powerLi.getAttribute("data-depleting")).toBeNull();
    expect(powerLi.querySelector(".totals-warn")).toBeNull();
  });

  it("highlights starving cities and filters by Needs Attention in CitiesScreenView", () => {
    const healthy = makeCityRow({ id: 1, name: "Oakenshield", food: 4, rebels: 0, build: "building/granary" });
    const starving = makeCityRow({ id: 2, name: "Faminevale", food: -2, rebels: 0, build: "building/shrine" });
    const idle = makeCityRow({ id: 3, name: "Idleburg", food: 2, rebels: 0, build: null });
    const unrest = makeCityRow({ id: 4, name: "Riotford", food: 1, rebels: 2, build: "building/barracks" });

    expect(isAttentionCity(healthy)).toBe(false);
    expect(isAttentionCity(starving)).toBe(true);
    expect(isAttentionCity(idle)).toBe(true);
    expect(isAttentionCity(unrest)).toBe(true);
    expect(filterCities([healthy, starving, idle, unrest], { filter: "attention" }).map((c) => c.id)).toEqual([2, 3, 4]);

    const host = mount(
      <CitiesScreenView view={{ cities: [healthy, starving, idle, unrest] } as never} onOpen={noop} onClose={noop} />,
    );

    const starvingFoodCell = host.querySelector('tr[data-city="2"] td[data-col="food"]');
    const healthyFoodCell = host.querySelector('tr[data-city="1"] td[data-col="food"]');
    expect(starvingFoodCell?.hasAttribute("data-alert")).toBe(true);
    expect(healthyFoodCell?.hasAttribute("data-alert")).toBe(false);

    const attentionBtn = host.querySelector('button[data-filter="attention"]') as HTMLButtonElement;
    expect(attentionBtn).not.toBeNull();
    act(() => attentionBtn.click());
    const visibleIds = Array.from(host.querySelectorAll("tbody tr[data-city]")).map((tr) => tr.getAttribute("data-city"));
    expect(visibleIds).toEqual(["3", "2", "4"]);
  });

  it("supports Damaged filter, Sentry order, and Arrow/Enter keyboard navigation in ArmiesScreenView", () => {
    const full = makeArmyUnit({ id: 1, hp: 10, max_hp: 10 });
    const wounded = makeArmyUnit({ id: 2, hp: 4, max_hp: 10 });
    expect(isUnitDamaged(full)).toBe(false);
    expect(isUnitDamaged(wounded)).toBe(true);
    expect(filterUnits([full, wounded], { damagedOnly: true }).map((u) => u.id)).toEqual([2]);

    const run = vi.fn().mockResolvedValue({ t: "Ok", events: [] });
    const onGoTo = vi.fn();
    const armies: ArmiesView = {
      wizard: 0,
      upkeep: 2,
      units: [full, wounded],
      heroes: [],
      items: [],
      overflow: null,
    } as unknown as ArmiesView;

    const host = mount(
      <ArmiesScreenView
        data={{ armies, designer: null }}
        ctx={{ run, say: noop, message: undefined }}
        quote={async () => null}
        onGoTo={onGoTo}
        onClose={noop}
      />,
    );

    const sentryBtn = host.querySelector('li[data-unit="1"] button[data-order="sentry"]') as HTMLButtonElement;
    expect(sentryBtn).not.toBeNull();
    act(() => sentryBtn.click());
    expect(run).toHaveBeenCalledWith(expect.objectContaining({ t: "UnitOrder" }));

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    });
    expect(host.querySelector('li[data-unit="2"]')?.hasAttribute("data-active")).toBe(true);

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(onGoTo).toHaveBeenCalledWith(2);

    const damagedCheck = host.querySelector("#armies-filter-damaged") as HTMLInputElement;
    act(() => damagedCheck.click());
    expect(host.querySelector('li[data-unit="1"]')).toBeNull();
    expect(host.querySelector('li[data-unit="2"]')).not.toBeNull();
  });

  it("cancels ConfirmDialog on Escape and stops propagation to underlying listeners", () => {
    const onCancel = vi.fn();
    const parentListener = vi.fn();
    window.addEventListener("keydown", parentListener);
    try {
      mount(<ConfirmDialog kind="disband" prompt="Disband?" onConfirm={noop} onCancel={onCancel} />);
      act(() => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      });
      expect(onCancel).toHaveBeenCalledTimes(1);
      expect(parentListener).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("keydown", parentListener);
    }
  });

  it("shows ready-unit count on End turn in BattleScreenView", () => {
    const archer: CombatantView = {
      unit: 101,
      side: 1,
      x: 1,
      y: 1,
      figures: 4,
      hits: 2,
      wounds: 0,
      moves: 4,
      melee: 2,
      defence: 2,
      done: false,
      struck: false,
      at: [1, 1],
      waiting: false,
      ammo: 6,
    } as unknown as CombatantView;
    const readyAlly: CombatantView = { ...archer, unit: 102, done: false };
    const actedAlly: CombatantView = { ...archer, unit: 103, done: true };
    const view: BattleView = {
      battle: 1,
      turn: 1,
      active: 1,
      sides: [{ seat: 0 }, { seat: 1 }],
      combatants: [archer, readyAlly, actedAlly],
      field: { width: 12, height: 10, walls: [] },
    } as unknown as BattleView;
    const info: BattleInfoView = {
      wizards: [0, 1],
      auto: [false, false],
      wizard_mana: [10, 10],
      wizard_skill: [10, 10],
      wizard_cast_used: [false, false],
      terrain: 0,
      wall_cells: 0,
      is_city: false,
      city_buildings: [],
      enchantments: [],
      spells: [],
      combatants: [
        { unit: 101, record: "unit/bowmen", ranged: 3, ammo: 6, hero: false },
        { unit: 102, record: "unit/spearmen", ranged: 0, ammo: 0, hero: false },
        { unit: 103, record: "unit/spearmen", ranged: 0, ammo: 0, hero: false },
      ],
    } as unknown as BattleInfoView;

    const host = mount(
      <BattleScreenView
        view={view}
        selected={archer}
        mode={BattleMode.Select}
        speed={Speed.Normal}
        info={info}
        canControl={true}
        controlSide={1}
        onMode={noop}
        onWait={noop}
        onDone={noop}
        onEndTurn={noop}
        onSpeed={noop}
        onSkip={noop}
        onClose={noop}
      />,
    );

    const readyBadge = host.querySelector(".battle-ready-count");
    expect(readyBadge?.textContent).toBe(english.t("battle/button/end-turn-ready", { count: 2 }));
  });
});
