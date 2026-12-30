// @vitest-environment happy-dom
// T-901: Complete display-name sweep — zero raw record IDs, entity numbers, terrain/special/realm
// codes, raw seat numbers when named, or raw language codes across UI screens.
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { defaultSettings } from "client-sdk";
import type { ArmiesView, BattleInfoView, BattleView, CitiesOverviewView, DecisionRow, DesignerView, Piece, UnitView } from "client-sdk";
import { english } from "i18n";
import { AnnouncementOverlayView } from "./announcements";
import { ArmiesScreenView } from "./armies-screen";
import { BattleMode, BattleScreenView, CombatInfoPanel } from "./battle-screen";
import { Speed } from "./battle-playback";
import { CitiesScreenView } from "./cities-screen";
import { forgetCityNames, rememberCityName } from "./city-names";
import { TreatyDecision } from "./decisions";
import { HandoverView } from "./handover-screen";
import { ScreenView } from "./main-screen";
import type { PanelContext } from "./panel";
import { SettingsView } from "./settings-screen";
import { UnitCard, cardUnit } from "./unit-cards";
import { humanizeId, nameOf } from "./unit-window";
import { forgetWizardNames, rememberWizardName, rememberWizardRace } from "./wizard-names";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const roots: Root[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) act(() => r.unmount());
  document.body.innerHTML = "";
  forgetWizardNames();
  forgetCityNames();
});

async function mount(el: ReactElement): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  await act(async () => {
    root.render(el);
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  return host;
}

const noopCtx = { run: async () => undefined, say: () => undefined } as unknown as PanelContext;

describe("T-901 display-name sweep", () => {
  it("resolves core unit records in en.json and humanizes uncatalogued IDs cleanly", () => {
    expect(nameOf("core:unit/human-spearmen")).toBe("Human Spearmen");
    expect(nameOf("core:unit/human-swordsmen")).toBe("Human Swordsmen");
    expect(nameOf("core:unit/catapult")).toBe("Catapult");
    expect(nameOf("core:unit/guardian-spirit")).toBe("Guardian Spirit");
    expect(humanizeId("mod:unit/obsidian-golem_mk2")).toBe("Obsidian Golem Mk2");
    expect(nameOf("mod:unit/my-custom-unit")).toBe("My Custom Unit");
  });

  it("shows resolved unit names in Armies roster and Selected Stack (desktop & phone)", () => {
    const armies: ArmiesView = {
      overflow: null,
      upkeep: 1,
      vault_cap: 4,
      hero_limit: 6,
      heroes: [],
      items: [],
      units: [
        {
          id: 308,
          record: "core:unit/human-spearmen",
          plane: 0,
          x: 44,
          y: 17,
          city: "Ironbridge",
          hero: false,
          hp: 8,
          max_hp: 8,
          moves_left: 2,
          status: "idle",
          upkeep: 0,
          food_upkeep: 1,
          mana_upkeep: 0,
          xp: 0,
          level: 0,
          level_label: null,
        },
        {
          id: 309,
          record: "mod:unit/storm-drake",
          plane: 0,
          x: 44,
          y: 17,
          city: null,
          hero: false,
          hp: 10,
          max_hp: 10,
          moves_left: 4,
          status: "idle",
          upkeep: 2,
          food_upkeep: 0,
          mana_upkeep: 0,
          xp: 0,
          level: 0,
          level_label: null,
        },
      ],
    };
    const designer: DesignerView = {
      casting: false,
      open: false,
      mana: 0,
      types: [],
      powers: [],
      max_powers: null,
      spells: [],
      max_charges: null,
      icons: null,
      name_max: 24,
    };
    const armiesHtml = renderToStaticMarkup(<ArmiesScreenView data={{ armies, designer }} ctx={noopCtx} quote={async () => null} />);
    expect(armiesHtml).toContain("Human Spearmen");
    expect(armiesHtml).toContain("Storm Drake");
    expect(armiesHtml).not.toContain("core:unit/");
    expect(armiesHtml).not.toContain("mod:unit/");

    const piece: Piece = { id: 308, x: 44, y: 17, mine: true, plane: 0, record: "core:unit/human-spearmen" };
    expect(cardUnit(piece).name).toBe("Human Spearmen");
    const cardHtml = renderToStaticMarkup(<UnitCard unit={cardUnit(piece)} active={true} onToggle={() => {}} />);
    expect(cardHtml).toContain("Human Spearmen");
    expect(cardHtml).not.toContain("Slot 308");

    const screenProps = {
      unit: piece,
      stack: [piece],
      onOrder() {},
      onContext() {},
      onRebind() {},
      onResetKeys() {},
      onKeysToggle() {},
      onEndTurn() {},
      onTop() {},
      onNameOk() {},
      onNameCancel() {},
      onSlot() {},
      onMinimap() {},
    };
    const desktopHtml = renderToStaticMarkup(<ScreenView {...screenProps} phoneLayout={false} />);
    expect(desktopHtml).toContain("Human Spearmen");
    expect(desktopHtml).not.toContain("44, 17");
    expect(desktopHtml).not.toContain("Unit 308");

    const phoneHtml = renderToStaticMarkup(<ScreenView {...screenProps} phoneLayout={true} />);
    expect(phoneHtml).toContain("Human Spearmen");
    expect(phoneHtml).not.toContain("Unit 308");
  });

  it("shows city race in Cities Overview from row.race or the owner's remembered race", () => {
    rememberWizardRace(0, "core:race/human");
    const view: CitiesOverviewView = {
      cities: [
        { id: 1, name: "Ironbridge", plane: 0, x: 10, y: 10, mine: true, owner: 0, race: null, outpost: false, population: 4, food: 2, production: 4, gold: 3, build: "core:unit/human-swordsmen", turns: 3 },
        { id: 2, name: "Elvenholm", plane: 0, x: 14, y: 12, mine: true, owner: 0, race: "core:race/high-elves", outpost: false, population: 3, food: 0, production: 0, gold: 0, build: null, turns: null },
      ],
    };
    const html = renderToStaticMarkup(<CitiesScreenView view={view} />);
    expect(html).toContain("Human");
    expect(html).toContain("High Elves");
    expect(html).toContain("Human Swordsmen");
  });

  it("formats Combat Info terrain & node realm names", async () => {
    const info: BattleInfoView = {
      battle: 1,
      field_size: [21, 25],
      wall_cells: 0,
      enchantments: [],
      terrain: 3,
      node_type: "core:site/chaos-node",
      node_realm: 1n,
      is_city: false,
      city_block: null,
      city_buildings: [],
      auto: [false, false],
      wizard_mana: [30, 20],
      wizard_skill: [10, 10],
      wizard_cast_used: [false, false],
      combatants: [],
      spells: [],
      wizards: [1, null],
    };
    const combatHtml = renderToStaticMarkup(<CombatInfoPanel info={info} />);
    expect(combatHtml).toContain("Hills");
    expect(combatHtml).toContain("Chaos realm");
    expect(combatHtml).not.toContain("type 3");
    expect(combatHtml).not.toContain("realm 1");
  });

  it("shows wizard and city names in Announcements and TreatyDecision", () => {
    rememberWizardName(324, "Pyreus");
    rememberCityName(12, "Oakridge");
    const annHtml = renderToStaticMarkup(
      <AnnouncementOverlayView item={{ t: "announcement", kind: "city", wizard: 324, spell: "core:spell/fire-storm", city: 12 }} onSkip={() => {}} />,
    );
    expect(annHtml).toContain("Wizard Pyreus cast Fire Storm on Oakridge.");
    expect(annHtml).not.toContain("324");
    expect(annHtml).not.toContain("city 12");

    const treatyRow: DecisionRow = {
      id: 9,
      kind: "core:decision/treaty",
      options: ["accept", "decline"],
      default: "decline",
      deadline: 0,
      turn: 1,
      parts: [["core:treaty/from", ["324"]], ["core:treaty/offer", ["1"]]],
    };
    const treatyHtml = renderToStaticMarkup(<TreatyDecision row={treatyRow} ctx={noopCtx} />);
    expect(treatyHtml).toContain("Wizard Pyreus proposes an Alliance");
    expect(treatyHtml).not.toContain("324");
  });

  it("shows unit names in the battle's row of units and results experience", () => {
    const view: BattleView = {
      battle: 1,
      plane: 0,
      x: 4,
      y: 5,
      field: { width: 6, height: 6, terrain: new Array(36).fill(0), walls: [], gates: [] },
      sides: [{ seat: 0, units: [41] }, { seat: 1, units: [42] }],
      active: 0,
      turn: 1,
      combatants: [{ unit: 41, side: 0, at: { x: 1, y: 1 }, moves: 2, waiting: false, done: false, figures: 8, wounds: 0, hits: 1, melee: 1, defence: 2, struck: false, ammo: 0 }],
    };
    const info: BattleInfoView = {
      battle: 1,
      field_size: [21, 25],
      wall_cells: 0,
      enchantments: [],
      terrain: 2,
      node_type: null,
      node_realm: null,
      is_city: false,
      city_block: null,
      city_buildings: [],
      auto: [false, false],
      wizard_mana: [20, 20],
      wizard_skill: [10, 10],
      wizard_cast_used: [false, false],
      combatants: [{ unit: 41, record: "core:unit/human-spearmen", ammo: 0, ranged: 0, magic_ranged: false, hero: false, hero_mana: 0 }],
      spells: [{ id: "core:spell/bless", realm: "", base_cost: 8, cost: 8, needs_target: true, target_friendly: true, affordable: true }],
      wizards: [0, 1],
    };
    const castHtml = renderToStaticMarkup(
      <BattleScreenView
        view={view}
        selected={view.combatants[0]}
        mode={BattleMode.Cast}
        speed={Speed.Normal}
        info={info}
        pendingSpell={info.spells[0]}
        onMode={() => {}}
        onWait={() => {}}
        onDone={() => {}}
        onSpeed={() => {}}
        onSkip={() => {}}
        onClose={() => {}}
      />,
    );
    expect(castHtml).toContain("Human Spearmen, health 8/8");
    expect(castHtml).not.toContain("Stack 41");

    const resultsHtml = renderToStaticMarkup(
      <BattleScreenView
        view={view}
        mode={BattleMode.Select}
        speed={Speed.Normal}
        info={info}
        results={{ winner: 0, losses: [0, 1], experience: [[41, 15]], fame: 1, gold: 10 }}
        onMode={() => {}}
        onWait={() => {}}
        onDone={() => {}}
        onSpeed={() => {}}
        onSkip={() => {}}
        onClose={() => {}}
      />,
    );
    expect(resultsHtml).toContain("Human Spearmen +15");
    expect(resultsHtml).not.toContain("Stack 41");
  });

  it("uses wizardName across Hotseat Handover and 'English' in Settings Accessibility", () => {
    const handoverHtml = renderToStaticMarkup(<HandoverView seat={2} wizardName="Aldric" />);
    expect(handoverHtml).toContain("Pass controls to Aldric");
    expect(handoverHtml).toContain("Aldric takes over the game from here.");
    expect(handoverHtml).toContain("I am Aldric, show my view");
    expect(handoverHtml).not.toContain("Seat 2");
    expect(handoverHtml).not.toContain("seat 2");

    const s = defaultSettings();
    const settingsHtml = renderToStaticMarkup(
      <SettingsView
        toggles={s.toggles}
        display={s.display}
        sound={s.sound}
        keymap={{}}
        tab="accessibility"
        locale="en"
        onTab={() => {}}
        onToggle={() => {}}
        onDisplay={() => {}}
        onVolume={() => {}}
        onLocale={() => {}}
        onOk={() => {}}
        onReset={() => {}}
        onResetConfirm={() => {}}
        onResetCancel={() => {}}
      />,
    );
    expect(settingsHtml).toContain(english.t("ui/language/en"));
  });
});
