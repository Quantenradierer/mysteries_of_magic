// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BattleInfoView, BattleView, CombatantView } from "client-sdk";
import { english } from "i18n";
import { BattleMode, BattleScreenView, type BattleScreenState } from "./battle-screen";
import { Speed } from "./battle-playback";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const roots: Root[] = [];

afterEach(() => {
  while (roots.length > 0) roots.pop()!.unmount();
  document.body.innerHTML = "";
});

const stack = (unit: number, side: number): CombatantView => ({
  unit,
  side,
  at: { x: 1, y: side === 0 ? 0 : 5 },
  moves: 2,
  waiting: false,
  done: false,
  figures: 2,
  wounds: 0,
  hits: 2,
  melee: 3,
  defence: 4,
  struck: false,
  ammo: 0,
});

const baseView: BattleView = {
  battle: 1,
  x: 3,
  y: 0,
  field: { width: 6, height: 6, terrain: new Array(36).fill(0) },
  sides: [
    { seat: 1, units: [2] },
    { seat: 0, units: [3] },
  ],
  active: 0,
  turn: 1,
  combatants: [stack(2, 0), stack(3, 1)],
} as BattleView;

const baseInfo = (over?: Partial<BattleInfoView>): BattleInfoView => ({
  battle: 1,
  is_city: false,
  city_block: null,
  city_buildings: [],
  auto: [false, false],
  wizard_cast_used: [false, false],
  wizard_mana: [150, 50],
  wizard_skill: [150, 40],
  wizards: [10, 11],
  combatants: [{ unit: 2, record: "test:unit/spearman", ammo: 0, ranged: 0, magic_ranged: false, hero: false, hero_mana: 0 }],
  spells: [],
  enchantments: [],
  wall_cells: 0,
  field_size: [18, 12],
  node_type: null,
  node_realm: null,
  terrain: 0,
  ...over,
});

async function mountBattle(state: Partial<BattleScreenState>, overrides?: { onFlee?: () => void; onMode?: (m: BattleMode) => void }) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  const renderState = (next: Partial<BattleScreenState>) =>
    root.render(
      createElement(BattleScreenView, {
        view: baseView,
        selected: baseView.combatants[0],
        mode: BattleMode.Select,
        speed: Speed.Normal,
        info: baseInfo(),
        onMode: overrides?.onMode ?? (() => undefined),
        onWait: () => undefined,
        onDone: () => undefined,
        onFlee: overrides?.onFlee,
        onSpeed: () => undefined,
        onSkip: () => undefined,
        onClose: () => undefined,
        ...next,
      }),
    );
  await act(async () => renderState(state));
  return {
    host,
    rerender: (next: Partial<BattleScreenState>) => act(async () => renderState(next)),
  };
}

describe("T-915: Tactical battle Flee confirmation, Combat Info button, Panel overlays, InfoIcon, and scaled meters", () => {
  it("requires ConfirmDialog before fleeing and aborts on No", async () => {
    const onFlee = vi.fn();
    const { host } = await mountBattle({}, { onFlee });
    const fleeBtn = Array.from(host.querySelectorAll("button")).find((b) => b.textContent?.includes("Flee"))!;
    await act(async () => {
      fleeBtn.click();
    });
    expect(onFlee).not.toHaveBeenCalled();
    const confirm = host.querySelector('[data-confirm="flee"]')!;
    expect(confirm).not.toBeNull();
    await act(async () => {
      Array.from(confirm.querySelectorAll("button"))
        .find((b) => b.textContent === english.t("ui/confirm/no"))!
        .click();
    });
    expect(onFlee).not.toHaveBeenCalled();

    await act(async () => {
      fleeBtn.click();
    });
    const confirm2 = host.querySelector('[data-confirm="flee"]')!;
    await act(async () => {
      Array.from(confirm2.querySelectorAll("button"))
        .find((b) => b.textContent === english.t("ui/confirm/yes"))!
        .click();
    });
    expect(onFlee).toHaveBeenCalledTimes(1);
  });

  it("places Combat Info directly in .battle-utils and wraps CombatInfo, Cast, and Results in Panel", async () => {
    const { host } = await mountBattle({
      mode: BattleMode.Cast,
      results: { winner: 0, losses: [0, 1], experience: [], fame: 1, gold: 10 },
    });
    const utilsBtn = host.querySelector(".battle-utils #battle-combat-info-toggle") as HTMLButtonElement;
    expect(utilsBtn).not.toBeNull();
    expect(utilsBtn.closest(".battle-settings")).toBeNull();
    await act(async () => {
      utilsBtn.click();
    });
    expect(host.querySelector("#battle-combat-info[data-panel]")).not.toBeNull();
    expect(host.querySelector("#battle-cast[data-panel]")).not.toBeNull();
    expect(host.querySelector("#battle-results[data-panel]")).not.toBeNull();
  });

  it("explains the hit chance on demand and shows mana and casting skill as plain numbers", async () => {
    const { host, rerender } = await mountBattle({
      hoverPreview: {
        kind: "melee",
        target: 3,
        targetName: "Spearman",
        hitChance: 60,
        strength: 3,
        explanation: { stat: 210, value: 60000, scale: 3, steps: [], parts: [] },
      },
    });
    const explainBtn = host.querySelector(".battle-tip-explain")!;
    expect(explainBtn.getAttribute("aria-expanded")).toBe("false");
    expect(explainBtn.getAttribute("aria-keyshortcuts")).toBe("i");

    expect(host.querySelector("#battle-mana-badge")?.textContent).toBe("Mana: 150");
    expect(host.querySelector(".battle-skill")?.textContent).toBe("Skill 150");
    await rerender({ info: baseInfo({ wizard_skill: [75, 40] }) });
    expect(host.querySelector(".battle-skill")?.textContent).toBe("Skill 75");
  });

  it("closes the way for the results: an open unit window goes when the battle ends", async () => {
    const unit = {
      id: 3,
      name_key: "test:unit/spearman",
      record: "test:unit/spearman",
      owner: 0,
      race: null,
      hero: false,
      level: 1,
      experience: 0,
      figures: 2,
      figures_max: 2,
      damage: 0,
      stats: [],
      abilities: [],
      enchantments: [],
      items: [],
    } as unknown as BattleScreenState["inspectedUnit"];
    const { host, rerender } = await mountBattle({ inspectedUnit: unit });
    expect(host.querySelector("#battle-info")).not.toBeNull();
    await rerender({ inspectedUnit: unit, results: { winner: 0, losses: [0, 1], experience: [], fame: 1, gold: 10 } });
    expect(host.querySelector("#battle-results")).not.toBeNull();
    expect(host.querySelector("#battle-info")).toBeNull();
  });
});
