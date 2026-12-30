// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ArmiesView, ArmyUnit, MagicView } from "client-sdk";
import { ArmiesScreenView, filterUnits, isUnitStanding } from "./armies-screen";
import { MagicScreenView } from "./magic-screen";
import type { PanelContext } from "./panel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const roots: Root[] = [];

afterEach(() => {
  while (roots.length > 0) roots.pop()!.unmount();
  document.body.innerHTML = "";
});

async function mount(node: ReturnType<typeof createElement>): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  await act(async () => {
    root.render(node);
  });
  return host;
}

const makeUnit = (over: Partial<ArmyUnit> & { id: number }): ArmyUnit => ({
  record: "core:unit/spearmen",
  hero: false,
  plane: 0,
  x: 4,
  y: 5,
  city: "Arcadia",
  moves_left: 2,
  hp: 10,
  max_hp: 10,
  level: 0,
  level_label: "core:rank/recruit",
  xp: 0,
  status: "idle",
  upkeep: 1,
  food_upkeep: 1,
  mana_upkeep: 0,
  ...over,
});

const makeArmiesView = (units: ArmyUnit[]): ArmiesView => ({
  upkeep: units.reduce((s, u) => s + u.upkeep, 0),
  units,
  heroes: [],
  items: [],
  overflow: null,
  vault_cap: 4,
  hero_limit: 6,
});

const makeMagicView = (over?: Partial<MagicView>): MagicView => ({
  wizard: 0,
  gold: 100,
  mana: 45,
  fame: 5,
  skill: 15,
  skill_points: 15,
  power: 12,
  banished: false,
  defeated: false,
  shares: [5, 4, 3],
  split: { mana: 400, research: 350, skill: 250, lock_mana: false, lock_research: false, lock_skill: false },
  alchemy: 2,
  books: [["core:realm/sorcery", 2]],
  wizardTraits: [],
  casting: null,
  researching: null,
  detect: false,
  enchantments: [{ id: 1, record: "core:spell/just_cause", upkeep: 2, cancel: true }],
  rivals: [],
  ...over,
});

describe("Armies Roster standing orders filter & Clear filters", () => {
  it("includes auto_road in isUnitStanding and filters via #armies-filter-standing and #armies-clear-filters", async () => {
    const units = [
      makeUnit({ id: 1, status: "idle" }),
      makeUnit({ id: 2, status: "sentry" }),
      makeUnit({ id: 3, status: "auto_road" }),
      makeUnit({ id: 4, status: "patrol" }),
    ];
    expect(units.filter(isUnitStanding).map((u) => u.id)).toEqual([2, 3, 4]);
    expect(filterUnits(units, { standingOnly: true }).map((u) => u.id)).toEqual([2, 3, 4]);

    const ctx: PanelContext = { run: vi.fn().mockResolvedValue(undefined), say: vi.fn() };
    const host = await mount(
      createElement(ArmiesScreenView, {
        data: { armies: makeArmiesView(units), designer: null },
        ctx,
        quote: vi.fn().mockResolvedValue(null),
      }),
    );

    const standingBox = host.querySelector("#armies-filter-standing") as HTMLInputElement;
    expect(standingBox).not.toBeNull();
    await act(async () => {
      standingBox.click();
    });
    expect(host.querySelectorAll(".army-unit-row")).toHaveLength(3);

    const clearBtn = host.querySelector("#armies-clear-filters") as HTMLButtonElement;
    await act(async () => {
      clearBtn.click();
    });
    expect(host.querySelectorAll(".army-unit-row")).toHaveLength(4);
  });
});

describe("Magic Screen power presets & net mana chip", () => {
  it("shows positive and negative net mana/turn in #magic-stock", async () => {
    const ctx: PanelContext = { run: vi.fn().mockResolvedValue(undefined), say: vi.fn() };
    const host = await mount(createElement(MagicScreenView, { view: makeMagicView(), ctx }));
    const chip = host.querySelector('#magic-stock [data-stat="mana-net"]') as HTMLElement;
    expect(chip).not.toBeNull();
    expect(chip.textContent).toContain("+3");
    expect(chip.hasAttribute("data-bad")).toBe(false);

    const negHost = await mount(
      createElement(MagicScreenView, {
        view: makeMagicView({ shares: [1, 5, 6], mana_upkeep: 6 }),
        ctx,
      }),
    );
    const negChip = negHost.querySelector('#magic-stock [data-stat="mana-net"]') as HTMLElement;
    expect(negChip.textContent).toContain("-5");
    expect(negChip.hasAttribute("data-bad")).toBe(true);
  });

  it("applies one-click power presets and disables presets blocked by locked staves", async () => {
    const run = vi.fn().mockResolvedValue(undefined);
    const ctx: PanelContext = { run, say: vi.fn() };
    const host = await mount(createElement(MagicScreenView, { view: makeMagicView(), ctx }));

    const manaBtn = host.querySelector('[data-preset="mana"]') as HTMLButtonElement;
    await act(async () => {
      manaBtn.click();
    });
    expect(run).toHaveBeenCalledWith({ t: "MagicSetSplit", wizard: 0, slider: "mana", share: 1000n });

    run.mockClear();
    const balancedBtn = host.querySelector('[data-preset="balanced"]') as HTMLButtonElement;
    await act(async () => {
      balancedBtn.click();
    });
    expect(run).toHaveBeenCalledWith({ t: "MagicSetSplit", wizard: 0, slider: "mana", share: 330n });
    expect(run).toHaveBeenCalledWith({ t: "MagicSetSplit", wizard: 0, slider: "research", share: 340n });

    const lockedHost = await mount(
      createElement(MagicScreenView, {
        view: makeMagicView({
          split: { mana: 400, research: 350, skill: 250, lock_mana: true, lock_research: false, lock_skill: false },
        }),
        ctx,
      }),
    );
    expect((lockedHost.querySelector('[data-preset="balanced"]') as HTMLButtonElement).disabled).toBe(true);
    expect((lockedHost.querySelector('[data-preset="mana"]') as HTMLButtonElement).disabled).toBe(true);
    expect((lockedHost.querySelector('[data-preset="research"]') as HTMLButtonElement).disabled).toBe(false);
  });
});
