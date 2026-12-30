// The battle panel, top strip, hover preview, bottom unit card, core bar, and results dialog (T-045, T-113, T-113a, T-890).
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import type { BattleInfoView, BattleView, CombatantView, ItemRow } from "client-sdk";
import { itemLabel } from "./unit-window";
import { english } from "i18n";
import { BattleMode, BattleScreenView, CombatInfoPanel, type BattleScreenState } from "./battle-screen";
import { Speed } from "./battle-playback";
import { cityLabel } from "./city-names";
import { unitCard } from "./unit-card.test.util";
import { forgetWizardNames, rememberWizardName } from "./wizard-names";

afterEach(forgetWizardNames);

const stack = (unit: number, side: number, figures = 2): CombatantView => ({
  unit,
  side,
  at: { x: 1, y: side === 0 ? 0 : 5 },
  moves: 2,
  waiting: false,
  done: false,
  figures,
  wounds: 1,
  hits: 2,
  melee: 3,
  defence: 4,
  struck: false,
  ammo: 0,
});

const view = {
  battle: 4,
  x: 3,
  y: 0,
  field: { width: 6, height: 6, terrain: new Array(36).fill(0) },
  sides: [
    { seat: 1, units: [2] },
    { seat: 0, units: [3] },
  ],
  active: 0,
  turn: 2,
  combatants: [stack(2, 0), stack(3, 1)],
} as BattleView;

const baseInfo: BattleInfoView = {
  battle: 4,
  is_city: true,
  city_block: [8, 8, 5],
  city_buildings: ["test:building/city-walls", "test:building/shrine"],
  auto: [false, false],
  wizard_cast_used: [false, false],
  wizard_mana: [50, 50],
  wizard_skill: [7, 7],
  wizards: [10, 11],
  combatants: [{ unit: 2, record: "test:unit/spearman", ammo: 4, ranged: 2, magic_ranged: false, hero: false, hero_mana: 0, card: unitCard({ id: 2, hp: 3, max_hp: 4, melee: 3, defence: 4, ranged: 2, ammo: 4, max_ammo: 4 }) }],
  spells: [],
  enchantments: [],
  wall_cells: 0,
  field_size: [0, 0],
  node_type: null,
  node_realm: null,
  terrain: 0,
};

const handlers = { onMode() {}, onWait() {}, onDone() {}, onSpeed() {}, onSkip() {}, onClose() {} };
const render = (state: Partial<BattleScreenState> = {}): string =>
  renderToStaticMarkup(<BattleScreenView view={view} mode={BattleMode.Select} speed={Speed.Normal} {...handlers} {...state} />);

describe("battle screen (T-045, T-890)", () => {
  it("names both wizards in the top strip instead of raw seat labels", () => {
    rememberWizardName(10, "Aldric");
    rememberWizardName(11, "Pyreus");
    const html = render({ info: baseInfo });
    // The player's own side stands first, the opponent on the other side of the turn.
    expect(html).toMatch(/data-own="true"[^>]*>(?:(?!data-own).)*Aldric(?:(?!data-own="true").)*data-own="false"[^>]*>(?:(?!data-own).)*Pyreus/);
    expect(html).toContain(english.t("battle/turn/yours"));
    expect(html).toContain(english.t("battle/round", { turn: 2 }));
    expect(html).toContain('class="battle-row"');
  });

  it("names Guardians when defending neutral site", () => {
    rememberWizardName(11, "Pyreus");
    const html = render({ info: { ...baseInfo, wizards: [null, 11] } });
    expect(html).toContain(`>${english.t("battle/side/guardians")}</span>`);
  });

  it("renders the command bar (Battle info lives with Skip playback) without Move/Melee/Ranged mode buttons", () => {
    const html = render();
    expect(html).not.toContain(`>${english.t("battle/button/move")}</button>`);
    expect(html).not.toContain(`>${english.t("battle/button/melee")}</button>`);
    expect(html).not.toContain(`>${english.t("battle/button/ranged")}</button>`);
    for (const label of ["battle/button/spell", "ui/button/wait", "battle/button/unit-done", "battle/button/next", "battle/button/end-turn", "battle/button/auto", "battle/button/flee"]) {
      expect(html).toContain(`<span>${english.t(label)}</span>`);
    }
    const button = (label: string): string => html.split("<button").find((b) => b.includes(`<span>${english.t(label)}</span>`))!;
    // Without a unit its orders are off and say why; the wizard's spells need no unit.
    for (const label of ["ui/button/wait", "battle/button/unit-done"]) {
      expect(button(label)).toContain("disabled");
      expect(button(label)).toContain(`title="${english.t("battle/why/no-unit")}"`);
    }
    expect(button("battle/button/spell")).not.toContain('disabled=""');
    // End turn is available whenever the active side has units left, even before selecting one.
    expect(html).toMatch(new RegExp(`<button(?![^>]*disabled)[^>]*>(?:(?!</button>).)*<span>${english.t("battle/button/end-turn")}</span>`));
  });

  it("marks the selected unit in the row with health and enables action buttons", () => {
    const html = render({ selected: view.combatants[0], info: baseInfo });
    expect(html).toContain("Spearman, health 3/4");
    expect(html).toContain('class="battle-row-unit" data-unit="2" data-ready="true"');
    expect(html).toContain('aria-pressed="true"');
    expect(html.split("<button").find((b) => b.includes(`<span>${english.t("battle/button/unit-done")}</span>`))).not.toContain('disabled=""');
  });

  it("shows the battle speed itself next to Skip playback with clear tooltips", () => {
    const html = render();
    expect(html).toContain('id="battle-speed"');
    expect(html).not.toContain('class="battle-settings"');
    // One button that shows the speed and goes on to the next one.
    for (const [speed, name] of [[Speed.Slow, "battle/speed/slow"], [Speed.Normal, "battle/speed/normal"], [Speed.Fast, "battle/speed/fast"], [Speed.Instant, "battle/speed/instant"]] as const) {
      const shown = render({ speed });
      expect(shown).toContain(`data-speed="${speed}"`);
      expect(shown).toContain(`>${english.t(name)}</span>`);
    }
    expect(html).toContain(`aria-label="${english.t("battle/skip")}"`);
    expect(english.t("battle/skip")).toBe("Skip playback");
    expect(html).toContain(`title="${english.t("battle/skip-tip")}"`);
    expect(render({ selected: view.combatants[0] })).toContain(`title="${english.t("battle/button/unit-done-tip").replaceAll("'", "&#x27;")}"`);
    expect(html).toContain(`title="${english.t("battle/button/end-turn-tip")}"`);
  });

  it("renders battle-row in the bottom bar, and messages outside it ()", () => {
    const emptyHtml = render();
    const selectedHtml = render({ selected: view.combatants[0], info: baseInfo, line: "Line" });
    for (const html of [emptyHtml, selectedHtml]) {
      const bar = html.slice(html.indexOf('class="battle-bottom"'));
      expect(bar).toContain('class="battle-row"');
      expect(bar).not.toContain("Line");
    }
  });

  it("shows the log line that is playing", () => {
    const html = render({ line: english.t("battle/log/fell", { unit: 3 }) });
    expect(html).toContain(english.t("battle/log/fell", { unit: 3 }));
  });

  it("shows the results dialog once the battle is over", () => {
    const html = render({
      results: { winner: 0, losses: [1, 0], experience: [[3, 10]], fame: 0, gold: 0 },
    });
    expect(html).toContain('role="dialog"');
    expect(html).toContain(english.t("battle/results/victory", { wizard: english.t("battle/side/rival") }));
    expect(html).toContain(english.t("battle/results/experience-line", { units: english.t("battle/results/experience-unit", { unit: english.t("ui/stack/slot", { id: 3 }), xp: 10 }) }));
    expect(html).toContain(`>${english.t("battle/results/close")}</button>`);
  });

  it("tells the experience in one line and the treasure with its item in the same window (UX-24)", () => {
    const item = { id: 9, record: "core:item/sword", powers: [], value: 100, kind: null, holder: null, anvil: 0, icon: 0 } as unknown as ItemRow;
    const html = render({
      results: { winner: 0, losses: [1, 0], experience: [[3, 10], [4, 5]], fame: 1, gold: 0, treasure: [{ kind: "gold", amount: 50 }, { kind: "item", amount: 100 }], item },
      onEquip: () => undefined,
    } as never);
    expect(html.match(/data-results-experience/g)).toHaveLength(1);
    expect(html).toContain(english.t("ui/treasure/gold", { amount: 50 }));
    expect(html).toContain(english.t("battle/results/treasure-item", { item: itemLabel(item) }));
    expect(html).toContain(english.t("battle/results/equip"));
    expect(html.indexOf(english.t("battle/results/losses", { defenders: 1, attackers: 0 }))).toBeGreaterThan(-1);
  });

  it("shows hover action preview with hit chance and explain breakdown (T-890, LP-29)", () => {
    const html = render({
      selected: view.combatants[0],
      info: baseInfo,
      turnSecondsLeft: 45,
      hoverPreview: {
        kind: "ranged",
        target: 3,
        targetName: "Stack 3",
        distance: 5,
        strength: 2,
        hitChance: 20,
        deals: 2.4,
        explanation: {
          stat: 210,
          value: 20000,
          scale: 3,
          steps: [
            { phase: "Flat", op: "Add", operand: 30000, result: 30000, source: { Modifier: { rank: 0, content: 10, entity: null } }, label: "core:combat.base-chance", args: [] },
            { phase: "Flat", op: "Add", operand: -10000, result: 20000, source: { Modifier: { rank: 0, content: 21, entity: null } }, label: "core:combat.range-base", args: [] },
          ],
          parts: [],
        },
      },
      hoverExplainOpen: true,
    });
    expect(html).toContain('id="battle-hover-preview"');
    expect(html).toContain(english.t("battle/hover/ranged", { target: "Stack 3" }));
    expect(html).toContain(english.t("battle/tip/loss", { health: 2 }));
    expect(html).not.toContain("Dist");
    expect(html).toContain("Base chance");
    expect(html).toContain("Range penalty");
    expect(html).toContain(english.t("battle/hud/skill", { skill: 7 }));
    expect(html).toContain('role="timer"');
  });

  it("shows combat spells, Auto active state, and raze/occupy results follow-up (T-113a)", () => {
    const html = render({
      selected: view.combatants[0],
      mode: BattleMode.Cast,
      info: {
        ...baseInfo,
        is_city: false,
        city_block: null,
        city_buildings: [],
        auto: [true, false],
        wizard_mana: [30, 30],
        combatants: [],
        spells: [{ id: "test:spell/alpha-bolt", realm: "", base_cost: 10, cost: 15, needs_target: true, target_friendly: false, affordable: true }],
      },
      results: { winner: 1, losses: [1, 0], experience: [], fame: 2, gold: 40, conquest: { decision: 9, city: 1 } },
    });
    expect(html).toContain(english.t("battle/auto/on"));
    expect(html).toContain(english.t("battle/cast/cost", { cost: 15 }));
    expect(html).toContain("data-combat-spell=\"test:spell/alpha-bolt\"");
    expect(html).toContain(english.t("battle/results/conquest", { city: cityLabel(1) }));
    expect(html).toContain(`>${english.t("battle/results/occupy")}</button>`);
    expect(html).toContain(`>${english.t("battle/results/raze")}</button>`);
  });

  it("writes the odds in plain words and merges Info and Combat info into one Battle info panel (UX-23)", () => {
    const html = render({
      selected: view.combatants[1],
      info: baseInfo,
      hoverPreview: { kind: "melee", target: 2, targetName: "Stack 2", distance: 1, strength: 3, hitChance: 50, deals: 1.6, takes: 0.2 },
    });
    expect(html).toContain(english.t("battle/tip/deals", { loss: english.t("battle/tip/loss", { health: 2 }), hp: 3 }));
    expect(html).toContain(english.t("battle/tip/takes", { loss: english.t("battle/tip/loss-none") }));
    expect(html).not.toMatch(/% to hit|Str \d|Dist/);
    expect(html).toContain(english.t("battle/skip"));
    expect(english.t("battle/skip")).toBe("Skip playback");
    expect(english.t("battle/button/auto")).toBe("Computer plays");
    const panel = renderToStaticMarkup(<CombatInfoPanel info={{ ...baseInfo, field_size: [21, 22] }} view={view} />);
    expect(panel).toContain('id="battle-sides"');
    expect(panel).toContain('data-side-unit="2"');
    expect(panel).not.toMatch(/21 by 22|Battlefield/);
  });

  it("shows the live online combat turn countdown when provided and hides the timer when null (T-831a, T-943)", () => {
    const withTimer = render({ turnSecondsLeft: 60 });
    expect(withTimer).toContain(english.t("battle/hud/timer-left", { seconds: 60 }));
    const withoutTimer = render({ turnSecondsLeft: null });
    expect(withoutTimer).not.toContain('class="battle-timer"');
    expect(withoutTimer).not.toContain(english.t("battle/hud/timer-idle"));
  });

  it("clears the Auto banner once battle finishes and hides unregistered rival numeric IDs (T-933)", () => {
    const html = render({
      finished: true,
      info: {
        ...baseInfo,
        wizards: [999, 998],
        auto: [true, true],
      },
    });
    expect(html).not.toContain(english.t("battle/auto/on"));
    expect(html).not.toContain("Attacker: 998");
    expect(html).not.toContain("Defender: 999");
  });

  it("says why a click would do nothing, shows the row of units and the log by name", () => {
    const html = render({
      info: baseInfo,
      ready: [2],
      log: [{ turn: 1, text: "A line of the log", mine: true }],
      hoverPreview: { kind: "none", target: 3, targetName: "Stack 3", why: "Out of reach" },
    });
    expect(html).toMatch(/class="battle-tip-why">Out of reach/);
    expect(html).toMatch(/battle-row-unit" data-unit="2" data-ready="true"/);
    expect(html).not.toContain('data-unit="3"');
    expect(html).toContain("A line of the log");
  });

  it("lights End turn up when nobody can act, and gives no orders while the opponent's turn plays", () => {
    expect(render({ ready: [] })).toContain('data-all-done="true"');
    const playing = render({ ready: [], playing: true, view: { ...view, active: 1 }, seat: 1 } as never);
    expect(playing).not.toContain('data-all-done="true"');
    expect(playing).not.toContain('class="battle-ready-count"');
    expect(playing).toContain(english.t("battle/why/enemy-turn").replaceAll("'", "&#x27;"));
  });

  it("disables Next unit when the only ready unit is already selected, and shows ESC on spell aim Cancel", () => {
    const nextBtn = (html: string) => html.split("<button").find((b) => b.includes(`<span>${english.t("battle/button/next")}</span>`))!;
    const singleSelected = render({ selected: view.combatants[0], ready: [2], info: baseInfo });
    expect(nextBtn(singleSelected)).toContain("disabled");
    expect(nextBtn(singleSelected)).toContain(`title="${english.t("battle/why/only-unit")}"`);

    const singleOther = render({ selected: undefined, ready: [2], info: baseInfo });
    expect(nextBtn(singleOther)).not.toContain('disabled=""');

    const twoReady = render({ selected: view.combatants[0], ready: [2, 99], info: baseInfo });
    expect(nextBtn(twoReady)).not.toContain('disabled=""');

    const aiming = render({
      selected: view.combatants[0],
      info: baseInfo,
      pendingSpell: { id: "test:spell/alpha-bolt", realm: "", base_cost: 10, cost: 15, needs_target: true, target_friendly: false, affordable: true },
    });
    expect(aiming).toContain('<kbd class="battle-hotkey" aria-hidden="true">ESC</kbd>');
  });
});
