// Context help (UI-03, T-107) as markup: entity help from the content's description, button help,
// the rule-term glossary from data, and the explain table (LP-05). The right-click wiring is in
// client-web's test/help.test.ts.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CityView, Explanation, TileInfoView } from "client-sdk";
import { english } from "i18n";
import { ExplainTable } from "./explain-table";
import { GLOSSARY, HELP_IDS, HelpView, cityHelpTopic, helpUnit, parseHelp, tileHelpTopic, topicText, topicTitle } from "./help";

const render = (topic: Parameters<typeof HelpView>[0]["topic"]): string => renderToStaticMarkup(<HelpView topic={topic} onClose={() => {}} />);

describe("the glossary data", () => {
  it("has a title and a text in the catalogue for every term it lists", () => {
    for (const id of GLOSSARY.terms) {
      expect(english.has(`help/term/${id}`), id).toBe(true);
      expect(english.has(`help/term/${id}/desc`), id).toBe(true);
    }
  });

  it("lists only known terms under each kind of help", () => {
    for (const ids of Object.values(GLOSSARY.byKind)) for (const id of ids) expect(GLOSSARY.terms).toContain(id);
  });
});

describe("the button help data", () => {
  it("has a name and a text in the catalogue for every button it lists", () => {
    for (const id of Object.values(HELP_IDS)) {
      expect(english.has(`help/button/${id}`), id).toBe(true);
      expect(english.has(`help/button/${id}/desc`), id).toBe(true);
    }
  });
});

describe("HelpView", () => {
  it("shows nothing without a topic", () => {
    expect(render(undefined)).toBe("");
  });

  it("shows a unit record's name and description from its content", () => {
    const html = render({ kind: "unit", id: "test:unit/spearman", detail: "Unit 4 at (3, 0)" });
    expect(html).toContain("Help: Spearman");
    expect(html).toContain("A plain test unit with a spear.");
    expect(html).toContain("Unit 4 at (3, 0)");
    expect(html).toContain("Experience");
  });

  it("shows a spell's name and description", () => {
    const html = render({ kind: "spell", id: "core:spell/bless" });
    expect(html).toContain("Help: Bless");
    expect(html).toContain("+3 defence and +3 resistance against Death and Chaos.");
    expect(html).not.toContain("Core spell:");
  });

  it("explains a button from the button help", () => {
    const html = render({ kind: "button", id: "next-turn" });
    expect(html).toContain("Help: Next turn");
    expect(html).toContain("Ends your turn.");
  });

  it("frames HelpView in the shared Panel chrome", () => {
    const html = render({ kind: "button", id: "next-turn" });
    expect(html).toContain('data-panel=""');
    expect(html).toContain('class="panel-header"');
    expect(html).toContain('class="panel-body"');
    expect(html).toContain('class="panel-close"');
  });

  it("gives city and tile help without noisy glossary dumps, and a record with no text says so", () => {
    expect(render({ kind: "city", id: "city" })).toContain("A settlement that grows");
    expect(render({ kind: "city", id: "city" })).not.toContain("Rule terms");
    expect(render({ kind: "tile", id: "tile" })).toContain("One square of the map");
    expect(render({ kind: "tile", id: "tile" })).not.toContain("Rule terms");
    expect(topicText({ kind: "spell", id: "test:spell/missing" })).toBe("No help text for this yet.");
    expect(topicTitle({ kind: "spell", id: "test:spell/missing" })).toBe("Spell");
  });

  it("carries an explain table when the topic has one", () => {
    const explanation = { stat: 206, value: 5000, scale: 3, steps: [], parts: [] } as unknown as Explanation;
    expect(render({ kind: "city", id: "city", explanation })).toContain("explain-table");
  });

  it("shows non-redundant costs, upkeep, stats, and prerequisites for core buildings, units, spells, wizardTraits, and abilities (, )", () => {
    const buildingHtml = render({ kind: "building", id: "core:building/armory" });
    expect(buildingHtml).toContain("Cost: 80 production");
    expect(buildingHtml).toContain("Upkeep: 2 gold/turn");
    expect(buildingHtml).toContain("Requires: Barracks");

    const housingHtml = render({ kind: "building", id: "core:building/housing" });
    expect(housingHtml).not.toContain("Upkeep: None");

    const unitHtml = render({ kind: "unit", id: "core:unit/warlocks" });
    expect(unitHtml).toContain("Help: Warlocks");
    expect(unitHtml).toContain("Dark Elf battle mages");
    expect(unitHtml).toContain("Melee 1 · Ranged 7 · Defence 4 · Resistance 9 · 1 HP · 4 fig · 1 MP");
    expect(unitHtml).toContain("Cost: 240 production");
    expect(unitHtml).toContain("Requires: Wizards&#x27; Guild");
    expect(unitHtml).toContain("Abilities:");

    const spellHtml = render({ kind: "spell", id: "core:spell/bless" });
    expect(spellHtml).not.toContain("Life · Common");
    expect(spellHtml).not.toContain("Casting cost: 40 mana");
    expect(spellHtml).toContain("Combat cost: 8 mana");
    expect(spellHtml).toContain("Upkeep: 1 mana/turn");
    expect(spellHtml).not.toContain("Rule terms");

    const combatOnlySpellHtml = render({ kind: "spell", id: "core:spell/fire-bolt" });
    expect(combatOnlySpellHtml).toContain("Fire attack on one enemy unit.");
    expect(combatOnlySpellHtml).not.toContain("help-details");

    const wizardTraitHtml = render({ kind: "wizardTrait", id: "core:wizardTrait/alchemy" });
    expect(wizardTraitHtml).toContain("Help: Alchemy");
    expect(wizardTraitHtml).not.toContain("Cost: 1 pick");

    const abilityHtml = render({ kind: "ability", id: "core:ability/thrown" });
    expect(abilityHtml).toContain("Help: Thrown");
    expect(abilityHtml).toContain("Ranged-style attack before melee");
    expect(abilityHtml).not.toContain("Rule terms");
  });

  it("builds informative topics for explored tiles, unexplored tiles, and cities without generic boilerplate (, )", () => {
    const explored: TileInfoView = {
      plane: 0, x: 3, y: 4, explored: true, terrain: 2, special: 5,
      road: true, enchanted_road: false, corrupted: false, river: false,
      can_found: true, max_size: 14, blocker: null, land: [], production_pct: 0, gold_pct: 0,
    };
    const tileHtml = render(tileHelpTopic(0, 3, 4, explored, { id: 1, kind: "node-chaos", plane: 0, x: 3, y: 4, cleared: false, mine: false }));
    expect(tileHtml).toContain("Grassland at (3, 4) on Solarius");
    expect(tileHtml).not.toContain("One square of the map");
    expect(tileHtml).toContain("Movement: 1 MP");
    expect(tileHtml).toContain("Yields: +1.5 food");
    expect(tileHtml).toContain("Special: Gold");
    expect(tileHtml).toContain("Features: Road");
    expect(tileHtml).toContain("Site: Chaos node");
    expect(tileHtml).toContain("Can found city (max size 14)");

    const unexploredHtml = render(tileHelpTopic(1, 2, 2, { ...explored, explored: false }));
    expect(unexploredHtml).toContain("Unexplored tile at (2, 2) on Lunarius");
    expect(unexploredHtml).not.toContain("Grassland");

    const cityView = { id: 1, name: "Arcadia", mine: true, owner: 0, race: "core:race/human", population: 5, outpost: false, build: "core:building/shrine", turns: 3 } as unknown as CityView;
    const cityHtml = render(cityHelpTopic(0, 4, 1, { id: 1, mine: true, owner: 0 }, cityView, explored));
    expect(cityHtml).toContain("Arcadia (Yours) at (4, 1) on Solarius");
    expect(cityHtml).not.toContain("A settlement that grows");
    expect(cityHtml).toContain("Human · Citizens: 5");
    expect(cityHtml).toContain("Producing: Shrine (3 turns)");
    expect(cityHtml).toContain("Terrain: Grassland");
  });
});

describe("data-help", () => {
  it("round-trips a kind and an id that holds colons", () => {
    expect(parseHelp(helpUnit("test:unit/spearman"))).toEqual({ kind: "unit", id: "test:unit/spearman" });
    expect(parseHelp("nonsense:1")).toBeUndefined();
    expect(parseHelp(null)).toBeUndefined();
  });
});

describe("ExplainTable", () => {
  it("shows each step's source, effect and running value, then the total", () => {
    const explanation = {
      stat: 206,
      value: 7500,
      scale: 3,
      parts: [],
      steps: [
        { phase: "Base", source: "Stat", label: "explain/base", args: [], op: "Add", operand: 0, result: 0 },
        { phase: "Flat", source: { Modifier: { rank: 0, content: 7, entity: null } }, label: "core/city/workers", args: [], op: "Add", operand: 5000, result: 5000 },
        { phase: "Pct", source: { Modifier: { rank: 0, content: 8, entity: 3 } }, label: "explain/modifier", args: [8], op: "Pct", operand: 50, result: 7500 },
      ],
    } as unknown as Explanation;
    const html = renderToStaticMarkup(<ExplainTable explanation={explanation} />);
    expect(html).toContain("<td>Base</td><td>Stat</td><td>+0</td><td>0</td>");
    expect(html).toContain("<td>Workers</td><td>Ruleset</td><td>+5</td><td>5</td>");
    expect(html).toContain("<td>Source 8</td><td>An effect on it</td><td>50%</td><td>7.5</td>");
    expect(html).not.toContain("Rule 7");
    expect(html).not.toContain("Rule 8");
    expect(html).toContain("Total: 7.5");
  });
});
