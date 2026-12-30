// T-858: node aura, terrain, battle casualties and real wizard names on the screens.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import type { BattleInfoView, BattleView, RivalView, UnitView } from "client-sdk";
import { english } from "i18n";
import { BattleMode, BattleScreenView, CombatInfoPanel } from "./battle-screen";
import { Speed } from "./battle-playback";
import { DiplomacyScreenView } from "./diplomacy-screen";
import { UnitWindowView } from "./unit-window";
import { forgetWizardNames, rememberWizardName, wizardLabel } from "./wizard-names";

afterEach(() => forgetWizardNames());

const info = (extra: object): BattleInfoView =>
  ({ field_size: [21, 25], wall_cells: 0, enchantments: [{ id: 1, record: "true_light", caster: 2, side: 0 }], terrain: 3, node_type: null, node_realm: null, ...extra }) as unknown as BattleInfoView;

describe("Combat Info node aura and terrain (T-858)", () => {
  it("shows the terrain and no node line without a node", () => {
    const html = renderToStaticMarkup(<CombatInfoPanel info={info({})} />);
    expect(html).toContain(english.t("battle/combat-info/terrain", { code: "Hills" }));
    expect(html).not.toContain("battle-node-aura");
  });
  it("shows the node's type and realm", () => {
    const html = renderToStaticMarkup(<CombatInfoPanel info={info({ node_type: "core:node/chaos", node_realm: 4 })} />);
    expect(html).toContain("battle-node-aura");
    expect(html).toContain("(Nature realm)");
  });
  it("names the caster by the wizard's name", () => {
    rememberWizardName(2, "Lumina");
    expect(renderToStaticMarkup(<CombatInfoPanel info={info({})} />)).toContain("cast by Lumina");
    forgetWizardNames();
    expect(renderToStaticMarkup(<CombatInfoPanel info={info({})} />)).toContain("cast by Rival wizard");
  });
});

const view = {
  battle: 4, x: 3, y: 0, field: { width: 6, height: 6, terrain: new Array(36).fill(0) }, sides: [{ seat: 1, units: [] }, { seat: 0, units: [] }],
  active: 0, turn: 2, combatants: [],
} as unknown as BattleView;
const handlers = { onMode() {}, onWait() {}, onDone() {}, onSpeed() {}, onSkip() {}, onClose() {} };

describe("Battle results (T-858)", () => {
  const render = (results: object) =>
    renderToStaticMarkup(<BattleScreenView view={view} mode={BattleMode.Select} speed={Speed.Normal} results={{ winner: 1, losses: [1, 1], experience: [], fame: 0, gold: 0, ...results }} {...handlers} />);
  it("lists the units each side lost", () => {
    const html = render({ casualties: [["test:unit/spearman"], []] });
    expect(html).toContain('data-casualties="0"');
    expect(html).not.toContain('data-casualties="1"');
    expect(html).toContain("Lost: Spearman.");
  });
  it("names the winner", () => {
    rememberWizardName(1, "Aldric");
    expect(render({})).toContain("Victory: Aldric");
  });
});

describe("Wizard names on the screens (T-858)", () => {
  it("falls back to the number", () => {
    expect(wizardLabel(5)).toBe("5");
    rememberWizardName(5, "");
    expect(wizardLabel(5)).toBe("5");
    rememberWizardName(5, "Kaelen");
    expect(wizardLabel(5)).toBe("Kaelen");
  });
  it("shows the rival's name in Diplomacy", () => {
    rememberWizardName(2, "Pyreus");
    const rival = { id: 2, treaty: 0, dp: 30, mood: 3, books: [], wizardTraits: [], heroes: [] } as unknown as RivalView;
    const html = renderToStaticMarkup(<DiplomacyScreenView view={{ rival, wizard: 1 }} onPropose={() => undefined} onClose={() => undefined} />);
    expect(html).toContain(english.t("ui/diplo/title", { name: "Pyreus" }));
    expect(html).toContain(english.t("ui/diplo/portrait", { name: "Pyreus" }));
  });
  it("shows the owner's name in the unit window", () => {
    rememberWizardName(3, "Shakti");
    const unit = { id: 4, x: 0, y: 0, mine: false, owner: 3, record: null, figures: 1, hits: 1, xp: 0, level: 0, level_label: null, stats: [], enchantments: [], abilities: [] } as unknown as UnitView;
    expect(renderToStaticMarkup(<UnitWindowView view={unit} onExplain={() => {}} onCancel={() => {}} onClose={() => {}} />)).toContain("Owner: Wizard Shakti.");
  });
});
