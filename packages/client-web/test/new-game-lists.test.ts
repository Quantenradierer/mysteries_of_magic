import { describe, expect, it } from "vitest";
import setup from "../../../data/core-content/content/setup.json";
import ai from "../../../data/core-content/content/ai.json";
import terrain from "../../../data/core-content/content/terrain.json";
import wizards from "../../../data/core-content/content/wizards.json";
import realms from "../../../data/core-content/content/realms.json";
import races from "../../../data/core-content/content/races.json";
import unitRows from "../../../data/core-content/content/units-races.json";
import genericRows from "../../../data/core-content/content/units-race-generic.json";
import wizardTraits from "../../../data/core-content/content/wizard-traits.json";
import { newGameLists, contentSetup, quickStartSetup, setupChoiceLists, setupPicks, startRequest, wizardLists, type ContentRow, type SetupChoiceRow, type SetupRow, type WizardRow } from "../src/new-game-lists";

describe("new-game lists from the setup content (T-105)", () => {
  const lists = newGameLists(setup as SetupRow[]);

  it("lists the difficulties easiest first, with their starting gold", () => {
    expect(lists.difficulties.map((d) => d.nameKey)).toEqual([
      "core/difficulty/intro",
      "core/difficulty/easy",
      "core/difficulty/normal",
      "core/difficulty/hard",
      "core/difficulty/impossible",
    ]);
    expect(lists.difficulties.map((d) => d.gold)).toEqual([125, 100, 75, 50, 25]);
  });

  it("takes the land and magic shares from the rule constants (SET-04, SET-05)", () => {
    expect(lists.lands.map((l) => l.pct)).toEqual([20, 30, 40]);
    expect(lists.magics.map((m) => m.pct)).toEqual([50, 100, 150]);
  });

  it("takes the map size limits and the default from the setup record (AT-NFR-01)", () => {
    expect(lists.map).toEqual({ maxWidth: 240, maxHeight: 160, defaultWidth: 60, defaultHeight: 40 });
    expect(lists.wizards).toEqual({ min: 2, max: 14 });
  });

  it("reads the wizard minimum from the content, not from the code (T-105b2)", () => {
    const edited = setup.map((r) => (r.id === "core:ruleConstants/setup" ? { ...r, values: { ...r.values, minWizards: 3 } } : r));
    expect(newGameLists(edited as SetupRow[]).wizards).toEqual({ min: 3, max: 14 });
  });

  it("throws when the content gives no wizard minimum", () => {
    const edited = setup.map((r) => (r.id === "core:ruleConstants/setup" ? { ...r, values: { ...r.values, minWizards: undefined } } : r));
    expect(() => newGameLists(edited as SetupRow[])).toThrow("setup");
  });

  it("caps the AI opponents at the 14-wizard maximum minus the human", () => {
    const max = newGameLists(setup as SetupRow[]).wizards.max;
    const r = startRequest({ difficulty: "core:difficulty/normal", wizards: max, land: lists.lands[0]!.id, magic: lists.magics[2]!.id, width: 60, height: 40 }, "7", [...setup, ...ai, ...terrain] as ContentRow[]);
    expect(r.opponents).toBe(13);
  });
});

describe("wizard lists from the wizard content (T-105a)", () => {
  const rows = [...(wizards as unknown as WizardRow[]), ...(realms as unknown as WizardRow[]), ...(wizardTraits as unknown as WizardRow[]), ...(setup as unknown as WizardRow[])];
  const lists = wizardLists(rows);

  it("lists the 14 premade wizards and the five spellbook realms (Arcane has none)", () => {
    expect(lists.presets).toHaveLength(14);
    expect(lists.realms.map((r) => r.id)).toEqual([
      "core:realm/life",
      "core:realm/death",
      "core:realm/chaos",
      "core:realm/nature",
      "core:realm/sorcery",
    ]);
    expect(lists.realms[0]?.exclusiveWith).toEqual(["core:realm/death"]);
  });

  it("takes the pick budget and limits from the wizard rule constants (SET-07, SET-08)", () => {
    expect(lists.rules).toEqual({ picks: 11, maxWizardTraits: 6, maxNameLength: 10, portraitCount: 14, customMinIndex: 1, baseSkill: 5, skillPerBook: 2, maxBooks: 10 });
    expect(lists.wizardTraits).toHaveLength(18);
  });
});

describe("the start request from the new-game options (T-302)", () => {
  const lists = newGameLists(setup as SetupRow[]);
  const o = { difficulty: "core:difficulty/normal", wizards: 4, land: lists.lands[0]!.id, magic: lists.magics[2]!.id, width: 60, height: 40 };

  it("maps wizards to opponents and the catalogue keys to land and magic names", () => {
    const r = startRequest(o, "7", [...setup, ...ai, ...terrain] as ContentRow[]);
    expect(r).toMatchObject({ seed: "7", opponents: 3, land: "small", magic: "powerful", width: 60, height: 40 });
  });

  it("reads the setup numbers: difficulties by index, palette, constants and terrain codes", () => {
    const c = contentSetup([...setup, ...terrain] as ContentRow[]);
    expect(c.difficulties.map((d) => d[1])).toEqual([125, 100, 75, 50, 25]);
    expect(c.constants.capitalSpacing).toBe(10);
    // Sorted IDs: desert forest grassland hills mountains ocean river shore swamp tundra volcano.
    expect(c.ocean).toBe(5);
    expect(c.terrains).not.toContain(5);
    expect(c.terrains).not.toContain(7);
  });

  it("refuses a land the lists do not have", () => {
    expect(() => startRequest({ ...o, land: "nope" }, "7", [...setup, ...ai, ...terrain] as ContentRow[])).toThrow();
  });

  it("the start request carries the starting spells as picks, realms in ID order (SET-11)", () => {
    const rows = [...setup, ...ai, ...terrain] as ContentRow[];
    expect(setupPicks({ "r/life": ["s/bless", "s/heal"], "r/chaos": ["s/doom"] })).toEqual(["s/doom", "s/bless", "s/heal"]);
    expect(setupPicks({ "r/life": [] })).toEqual([]);
    expect(startRequest(o, "7", rows).picks).toEqual([]);
    expect(startRequest(o, "7", rows, ["s/doom", "s/bless"]).picks).toEqual(["s/doom", "s/bless"]);
    const chosen = startRequest(o, "7", rows, [], "core:race/dwarves", "b/red");
    expect([chosen.banner, chosen.races?.[0]]).toEqual(["b/red", "core:race/dwarves"]);
    expect(startRequest(o, "7", rows).banner).toBe("");
  });

  it("the start request carries the books and the spell rows the core checks the picks against (T-390)", () => {
    const rows = [
      ...setup,
      ...ai,
      ...terrain,
      { kind: "spell", id: "s/bless", realm: "r/life", rarity: "veryRare" },
      { kind: "spellRanks", id: "k/1", books: 1, common: 3, uncommon: 1, rare: 0, veryRare: 0, startCommon: 2, startUncommon: 1, startRare: 0 },
    ] as ContentRow[];
    const r = startRequest(o, "7", rows, ["s/bless"], undefined, "", { "r/life": 1 });
    expect(r.books).toEqual({ "r/life": 1 });
    expect(r.spells).toEqual([{ id: "s/bless", realm: "r/life", rarity: "veryRare" }]);
    expect(r.spell_ranks).toEqual([{ books: 1, counts: [3, 1, 0, 0], starts: [2, 1, 0] }]);
    expect(startRequest(o, "7", rows).books).toEqual({});
  });
});

describe("unit tables and capital of the start request (T-310)", () => {
  const rows = [
    ...(setup as unknown as ContentRow[]),
    ...(terrain as unknown as ContentRow[]),
    ...(Object.values(import.meta.glob("../../../data/core-content/content/units*.json", { eager: true, import: "default" })).flat() as ContentRow[]),
  ];
  const request = contentSetup(rows);

  it("takes the capital from the startingCity record", () => {
    expect(request.capital).toMatchObject({ population: 4, farmers: 3, fortress: true });
    expect(request.capital?.buildings).toHaveLength(3);
  });

  it("builds the combat blocks as the native setup does", () => {
    const profiles = request.unit_profiles ?? {};
    expect(Object.keys(profiles).length).toBeGreaterThan(100);
    expect(profiles["core:unit/centaurs"]).toEqual({ figures: 4, hits: 3, melee: 3, defence: 3, to_hit: 0, to_defend: 0, ranged: 2, ammo: 6, resistance: 5 });
  });

  it("lists movement and abilities by record", () => {
    expect(request.unit_movement?.["core:unit/manticores"]).toEqual({ movement: "flying", moves: 4, transport: 0 });
    expect(request.unit_abilities?.["core:unit/berserkers"]).toEqual(["core:ability/thrown"]);
  });
});

describe("enchantment effects of the start request (T-720)", () => {
  const rows = Object.values(import.meta.glob("../../../data/core-content/content/spells-*.json", { eager: true, import: "default" })).flat() as ContentRow[];
  const effects = contentSetup([...(setup as unknown as ContentRow[]), ...(terrain as unknown as ContentRow[]), ...rows]).enchant_effects ?? {};

  it("lists the modifier and ability effects of the spell records", () => {
    expect(effects["core:spell/holy-armor"]).toEqual(["combat:modifier=unitDefence,2"]);
    expect(effects["core:spell/regeneration"]).toEqual(["combat:ability=core:ability/regeneration"]);
    expect(effects["core:spell/guardian-wind"]).toEqual(["combat:ability=core:ability/missile-immunity"]);
    expect(effects["core:spell/metal-fires"]).toBeUndefined();
  });
});

describe("races and AI profile of the start request (T-350)", () => {
  const rows = [
    ...(setup as unknown as ContentRow[]),
    ...(ai as unknown as ContentRow[]),
    ...(terrain as unknown as ContentRow[]),
    ...(Object.values(import.meta.glob("../../../data/core-content/content/units*.json", { eager: true, import: "default" })).flat() as ContentRow[]),
  ];
  const lists = newGameLists(setup as SetupRow[]);
  const o = { difficulty: "core:difficulty/normal", wizards: 3, land: lists.lands[0]!.id, magic: lists.magics[1]!.id, width: 60, height: 40 };

  it("sends the human's race first, then one AI race per AI seat, and the AI profile from content", () => {
    const r = startRequest(o, "7", rows, [], "core:race/dwarves");
    expect(r.races).toEqual(["core:race/dwarves", "core:race/mantids", "core:race/high-elves"]);
    expect(r.ai_profile).toBe("core:aiProfile/balanced");
  });

  it("takes the capital's units by race from the startingCity record", () => {
    expect(contentSetup(rows).capital?.units_by_race?.["core:race/dwarves"]).toEqual(["core:unit/dwarves-swordsmen", "core:unit/dwarves-swordsmen"]);
  });
});

describe("the start request carries the wizard the player made (T-828, SET-07)", () => {
  const rows = [...setup, ...ai, ...terrain] as ContentRow[];
  const lists = newGameLists(setup as SetupRow[]);
  const o = { difficulty: "core:difficulty/normal", wizards: 3, land: lists.lands[0]!.id, magic: lists.magics[1]!.id, width: 60, height: 40 };

  it("forwards a custom wizard's wizardTraits, name and portrait", () => {
    const r = startRequest(o, "7", rows, [], undefined, "", { "core:realm/life": 5 }, undefined, { name: "Kaya", portrait: 9, wizardTraits: ["core:wizardTrait/lunarias", "core:wizardTrait/alchemy"] });
    expect(r.wizardTraits).toEqual(["core:wizardTrait/lunarias", "core:wizardTrait/alchemy"]);
    expect(r.name).toBe("Kaya");
    expect(r.portrait).toBe(9);
  });

  it("sends none of them when no wizard is given", () => {
    const r = startRequest(o, "7", rows);
    expect(r.wizardTraits).toBeUndefined();
    expect(r.name).toBeUndefined();
  });

  it("excludes veryRare spells from starting-spell setup choices (T-930)", () => {
    const spells = Object.values(import.meta.glob("../../../data/core-content/content/spells*.json", { eager: true, import: "default" })).flat() as SetupChoiceRow[];
    const list = setupChoiceLists([...(setup as unknown as SetupChoiceRow[]), ...spells]);
    expect(list.spells.some((s) => (s.rarity as string) === "veryRare")).toBe(false);
    expect(list.spells.some((s) => s.id === "core:spell/spell-of-dominion")).toBe(false);
  });

  it("quickStartSetup picks a random wizard with books, starting spells (never Spell of Dominion), valid race, and banner", () => {
    const allContent = Object.values(import.meta.glob("../../../data/core-content/content/*.json", { eager: true, import: "default" })).flat() as (WizardRow & SetupChoiceRow)[];
    const wizLists = wizardLists(allContent);
    const choiceLists = setupChoiceLists(allContent);

    const low = quickStartSetup(allContent, () => 0);
    const mid = quickStartSetup(allContent, () => 0.5);
    const high = quickStartSetup(allContent, () => 0.99);

    // Different RNG values select different wizards, races, banners, and matching portrait indices.
    expect(new Set([low.labels.nameKey, mid.labels.nameKey, high.labels.nameKey]).size).toBe(3);
    expect(new Set([low.setup.race, mid.setup.race, high.setup.race]).size).toBe(3);
    expect(new Set([low.setup.banner, mid.setup.banner, high.setup.banner]).size).toBe(3);
    expect(low.labels.portrait).toBe(0);
    expect(mid.labels.portrait).toBe(Math.floor(0.5 * wizLists.presets.length));
    expect(high.labels.portrait).toBe(wizLists.presets.length - 1);

    for (const q of [low, mid, high]) {
      expect(Object.values(q.labels.books).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
      const picks = setupPicks(q.setup.spells);
      expect(picks.length).toBeGreaterThan(0);
      expect(picks).not.toContain("core:spell/spell-of-dominion");
      expect(q.setup.race).toBeTruthy();
      expect(q.setup.banner).toBeTruthy();
      expect(choiceLists.banners.slice(0, choiceLists.playerBanners).map((b) => b.id)).toContain(q.setup.banner);
    }

    // Non-Lunarias wizards only pick Solarius races; Lunarias wizard (Xaliss) can pick Lunarius races.
    const nonLunariasRaces = choiceLists.races.filter((r) => r.availability === undefined).map((r) => r.id);
    expect(nonLunariasRaces).toContain(low.setup.race);
    const xalissIndex = wizLists.presets.findIndex((p) => p.wizardTraits.includes("core:wizardTrait/lunarias"));
    expect(xalissIndex).toBeGreaterThanOrEqual(0);
    const seq = [xalissIndex / wizLists.presets.length, 0.99, 0.5];
    let i = 0;
    const lunariasPick = quickStartSetup(allContent, () => seq[i++] ?? 0);
    expect(lunariasPick.labels.wizardTraits).toContain("core:wizardTrait/lunarias");
    expect(choiceLists.races.map((r) => r.id)).toContain(lunariasPick.setup.race);
  });
});

describe("the special unit of a race card (UX-12)", () => {
  it("is never one every race has, such as settlers or magicians", () => {
    const rows = [...setup, ...races, ...unitRows, ...genericRows] as unknown as SetupChoiceRow[];
    const special = Object.fromEntries(setupChoiceLists(rows).races.map((r) => [r.id, r.traits?.specialUnit]));
    expect(special["core:race/reptilians"]).toBe("core/unit/javelineers");
    expect(["core/unit/starwardens", "core/unit/pegasai"]).toContain(special["core:race/high-elves"]);
    expect(special["core:race/orcs"]).toBe("core/unit/wyvern-riders");
  });
});
