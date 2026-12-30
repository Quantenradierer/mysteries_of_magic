// T-940: Skin key helpers (buildings, races, wizardTraits, resources, level badges), SkinImage wiring.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import type { ArmiesView, MagicView, Piece } from "client-sdk";
import { ArmiesScreenView } from "./armies-screen";
import { CityPanelView } from "./city-panel";
import { testCity } from "./city.test.util";
import { MagicScreenView } from "./magic-screen";
import { ScreenView } from "./main-screen";
import { SetupChoicesView } from "./setup-choices-screen";
import type { SetupLists } from "./setup-choices";
import { buildingIconKeys, levelBadgeKeys, raceEmblemKeys, resourceIconKeys, wizardTraitIconKeys, setSkinResolver } from "./skin-image";
import { UnitCard, cardUnit } from "./unit-cards";
import { emptyCustom, type WizardLists } from "./wizard-creation";
import { WizardScreenView } from "./wizard-screen";

const noop = () => undefined;
const mockCtx = { loading: false, run: async () => undefined, say: noop };

afterEach(() => {
  setSkinResolver(() => undefined);
});

describe("T-940: skin helpers, wired SkinImage assets", () => {
  it("resolves manifest-aligned skin keys for buildings, races, wizardTraits, resources, and unit level badges", () => {
    expect(buildingIconKeys("core:building/granary")).toEqual(["building/granary/icon"]);
    expect(buildingIconKeys("")).toEqual([]);
    expect(raceEmblemKeys("core:race/dark-elves")).toEqual(["race/dark-elves/emblem"]);
    expect(wizardTraitIconKeys("core:wizardTrait/charismatic")).toEqual(["wizard-trait/charismatic/icon"]);
    expect(resourceIconKeys("gold")).toEqual(["ui/resource/gold"]);
    expect(levelBadgeKeys(0)).toEqual([]);
    expect(levelBadgeKeys(2)).toEqual(["ui/badge/level-2"]);
    expect(levelBadgeKeys(15)).toEqual(["ui/badge/level-9"]);
  });

  it("wires SkinImage icons across CityPanel, SetupChoices, Wizard, Totals, Magic, UnitCard, and Armies", () => {
    setSkinResolver((key) => `/assets/${key}.svg`);

    const noops = { onRename: noop, onSell: noop, onCancel: noop, onCloseExplain: noop, onClose: noop, onBuild: noop, onCancelBuild: noop, onSwapBuild: noop, onQueue: noop, onFarmers: noop, onBuy: noop, onExplain: noop };
    const cityHtml = renderToStaticMarkup(<CityPanelView city={testCity} {...noops} />);
    expect(cityHtml).toContain("/assets/building/smithy/icon.svg");
    expect(cityHtml).toContain("/assets/ui/resource/gold.svg");

    const setupLists: SetupLists = {
      spells: [],
      realms: [],
      spellRanks: [],
      races: [{ id: "core:race/human", nameKey: "core/race/human" }],
      banners: [{ id: "core:banner/blue", nameKey: "core/banner/blue", index: 0, colour: "#1f5fbf" }],
      playerBanners: 5,
    };
    const setupHtml = renderToStaticMarkup(
      <SetupChoicesView
        lists={setupLists}
        books={{}}
        flags={new Set()}
        choice={{ spells: {}, race: "", banner: "" }}
        onSpell={noop}
        onRace={noop}
        onBanner={noop}
        onConfirm={noop}
        onBack={noop}
      />,
    );
    expect(setupHtml).toContain("/assets/race/human/emblem.svg");

    const wizardLists: WizardLists = {
      presets: [{ id: "core:wizard/lumina", nameKey: "core/wizard-preset/lumina", portrait: "wizard/lumina/portrait", books: {}, wizardTraits: ["core:wizardTrait/alchemy"] }],
      realms: [{ id: "core:realm/life", nameKey: "core/realm/life", exclusiveWith: [] }],
      wizardTraits: [{ id: "core:wizardTrait/alchemy", nameKey: "core/wizard-trait/alchemy", picks: 1 }],
      rules: { picks: 11, maxWizardTraits: 6, maxNameLength: 10, portraitCount: 14, customMinIndex: 1, baseSkill: 5, skillPerBook: 2, maxBooks: 10 },
      ranks: [{ books: 1, counts: [3, 1, 0, 0] }],
    };
    const customWizardHtml = renderToStaticMarkup(
      <WizardScreenView lists={wizardLists} customAllowed={true} custom={emptyCustom()} onPreset={noop} onName={noop} onStartCustom={noop} onCustomChange={noop} onConfirmPreset={noop} onConfirmCustom={noop} onBack={noop} />,
    );
    expect(customWizardHtml).toContain("/assets/wizard-trait/alchemy/icon.svg");

    const premadeWizardHtml = renderToStaticMarkup(
      <WizardScreenView lists={wizardLists} customAllowed={true} preset="core:wizard/lumina" onPreset={noop} onName={noop} onStartCustom={noop} onCustomChange={noop} onConfirmPreset={noop} onConfirmCustom={noop} onBack={noop} />,
    );
    expect(premadeWizardHtml).toContain("/assets/wizard-trait/alchemy/icon.svg");

    const screenHtml = renderToStaticMarkup(
      <ScreenView
        totals={{ gold: 50, goldChange: 5, mana: 20, manaChange: 2, food: 3 }}
        onOrder={noop}
        onContext={noop}
        onRebind={noop}
        onResetKeys={noop}
        onKeysToggle={noop}
        onEndTurn={noop}
        onTop={noop}
        onNameOk={noop}
        onNameCancel={noop}
        onSlot={noop}
        onMinimap={noop}
      />,
    );
    expect(screenHtml).toContain("/assets/ui/resource/gold.svg");
    expect(screenHtml).toContain("/assets/ui/resource/mana.svg");
    expect(screenHtml).toContain("/assets/ui/resource/food.svg");

    const magicView = {
      wizard: 0,
      gold: 50,
      mana: 20,
      fame: 4,
      power: 8,
      skill: 10,
      alchemy: 2,
      shares: [0, 0, 0],
      split: { research: 334, mana: 333, skill: 333, research_locked: false, mana_locked: false, skill_locked: false },
      books: [],
      rivals: [],
      enchantments: [],
    } as unknown as MagicView;
    const magicHtml = renderToStaticMarkup(<MagicScreenView view={magicView} ctx={mockCtx} />);
    expect(magicHtml).toContain("/assets/ui/resource/power.svg");

    const unit = { id: 4, x: 1, y: 1, mine: true, plane: 0, record: "core:unit/spearmen", level: 2, hp: 6, maxHp: 6, moves: 2 } as unknown as Piece;
    const cardHtml = renderToStaticMarkup(<UnitCard unit={cardUnit(unit)} active={false} onToggle={noop} />);
    expect(cardHtml).toContain("/assets/ui/badge/level-2.svg");

    const armiesView: ArmiesView = {
      hero_limit: 6,
      vault_cap: 4,
      upkeep: 1,
      units: [{ id: 4, record: "core:unit/spearmen", plane: 0, x: 1, y: 1, city: null, hero: false, hp: 6, max_hp: 6, moves_left: 2, status: "idle", upkeep: 1, food_upkeep: 1, mana_upkeep: 0, xp: 60, level: 2, level_label: "core:experience.veteran" }],
      heroes: [],
      items: [],
      overflow: null,
    };
    const armiesHtml = renderToStaticMarkup(<ArmiesScreenView data={{ armies: armiesView, designer: null }} ctx={mockCtx} quote={async () => null} />);
    expect(armiesHtml).toContain("/assets/ui/badge/level-2.svg");
  });
});
