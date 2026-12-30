// The new-game screen's lists, read from the setup content (T-105): difficulties from their records
// (easiest first, by index), the land and magic shares and the map and wizard limits from the
// `ruleConstants` setup record. Nothing here names a difficulty; the label keys below only tie each
// constant to its catalogue name.
import { RARITY_TOKENS, playerBanners, racesFor, wizardTraitFlags, spellRealms, spellsOf, startPicks, type RaceTraits, type NewGameLists, type Rarity, type SetupChoice, type SetupLists, type SpellPicks, type WizardLists } from "ui";
import type { StartGameRequest } from "client-sdk";
import keys from "./new-game-keys.json";

/** One row of a content file: a record's kind and ID, and the fields the lists read. */
export interface SetupRow {
  kind: string;
  id: string;
  nameKey: string;
  index?: number;
  startingGold?: number;
  aiStart?: unknown;
  values?: Record<string, number>;
}

/** A rule constant the screen cannot run without: throws when the content does not give it. */
function required(value: number | undefined): number {
  if (value === undefined) throw new Error("setup");
  return value;
}

/** Builds the screen's lists from the setup content rows. Throws when a required record is missing. */
export function newGameLists(rows: SetupRow[]): NewGameLists {
  const difficulties = rows
    .filter((r) => r.kind === "difficulty")
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .map((r) => ({ id: r.id, nameKey: r.nameKey, gold: r.startingGold ?? 0 }));
  const constants = (suffix: string): Record<string, number> => {
    const row = rows.find((r) => r.kind === "ruleConstants" && r.id.endsWith(suffix));
    if (!row?.values) throw new Error(suffix);
    return row.values;
  };
  const setup = constants(keys.setupRecord);
  const land = constants(keys.landRecord);
  const magic = setup;
  const share = (values: Record<string, number>, table: string[][]) =>
    table.map(([key, nameKey]) => ({ id: nameKey, nameKey, pct: values[key] ?? 0 }));
  return {
    difficulties,
    lands: share(land, keys.land),
    magics: share(magic, keys.magic),
    wizards: { min: required(setup.minWizards), max: required(setup.maxWizards) },
    map: {
      maxWidth: setup.maxMapWidth ?? 0,
      maxHeight: setup.maxMapHeight ?? 0,
      defaultWidth: setup.defaultMapWidth ?? 0,
      defaultHeight: setup.defaultMapHeight ?? 0,
    },
  };
}

/** The wizard rule constants record ID suffix (`core:ruleConstants/wizard`). */
const WIZARD_RECORD: string = keys.wizardRecord;

/** A wizard content row: the premade wizards, wizardTraits, realms and the wizard rule constants (T-105a). */
export interface WizardRow {
  kind: string;
  id: string;
  nameKey: string;
  portrait?: string;
  books?: Record<string, number>;
  wizardTraits?: string[];
  picks?: number;
  requires?: string;
  exclusiveWith?: string[];
  values?: Record<string, number>;
  /** The catalogue key of a wizardTrait's effect text (T-879). */
  descKey?: string;
  /** The casting skill a wizardTrait adds to every wizard (SET-16: Grand Magus is +10). */
  skillBonus?: number;
  /** A spell-ranks row: the learnable count per rarity (SET-10); the book count is the row's ID. */
  common?: number;
  uncommon?: number;
  rare?: number;
  veryRare?: number;
}

/**
 * Builds the wizard screen's lists from the content rows. The spellbook realms are the realms some
 * premade wizard holds books in: Arcane has no spellbooks, so no premade lists it.
 */
export function wizardLists(rows: WizardRow[]): WizardLists {
  const presets = rows.filter((r) => r.kind === "wizardPreset").map((r) => ({
    id: r.id,
    nameKey: r.nameKey,
    portrait: r.portrait ?? "",
    books: r.books ?? {},
    wizardTraits: r.wizardTraits ?? [],
  }));
  const held = new Set(presets.flatMap((p) => Object.keys(p.books)));
  const realms = rows
    .filter((r) => r.kind === "realm" && held.has(r.id))
    .map((r) => ({ id: r.id, nameKey: r.nameKey, exclusiveWith: r.exclusiveWith ?? [] }));
  const wizardTraits = rows
    .filter((r) => r.kind === "wizardTrait")
    .map((r) => ({ id: r.id, nameKey: r.nameKey, picks: r.picks ?? 0, requires: r.requires, skillBonus: r.skillBonus, descKey: r.descKey }));
  const row = rows.find((r) => r.kind === "ruleConstants" && r.id.endsWith(WIZARD_RECORD));
  const v = row?.values;
  if (!v) throw new Error(WIZARD_RECORD);
  // The rarity reach of a book count (SET-10): the spell-ranks rows, easiest first. A realm with
  // `n` books can ever learn the counts of the row it reaches; the table is the screen's small table.
  // The row's book count is read from its ID (`core:spellRanks/books-4`), the field the content
  // writes it in, so the shared row shape stays free of a second name for it.
  const ranks = rows
    .filter((r) => r.kind === "spellRanks")
    .map((r) => ({ books: Number(/(\d+)$/.exec(r.id)?.[1] ?? 0), counts: [r.common ?? 0, r.uncommon ?? 0, r.rare ?? 0, r.veryRare ?? 0] }))
    .sort((a, b) => a.books - b.books);
  return {
    presets,
    realms,
    wizardTraits,
    ranks,
    rules: {
      picks: v.wizardPicks ?? 0,
      maxWizardTraits: v.maxWizardTraits ?? 0,
      maxNameLength: v.maxNameLength ?? 0,
      portraitCount: v.portraitCount ?? 0,
      customMinIndex: v.customWizardMinIndex ?? 0,
      baseSkill: v.baseSkill ?? 0,
      skillPerBook: v.skillPerBook ?? 0,
      maxBooks: ranks.length ? Math.min(ranks[ranks.length - 1]!.books, 10) : 10,
    },
  };
}

/** A setup content row for the starting spells, race and banner screen (T-105a1). */
export interface SetupChoiceRow {
  kind: string;
  id: string;
  nameKey: string;
  realm?: string;
  rarity?: string;
  descKey?: string;
  combatCost?: number;
  overlandCost?: number;
  category?: string;
  plane?: string;
  units?: string;
  /** Race record numbers (UX-12). */
  growth?: number;
  outpostGrowth?: number;
  power?: number;
  production?: number;
  tradeGold?: number;
  doubleGold?: boolean;
  farmerFood?: number;
  unitBonuses?: { melee?: number; hits?: number; toHit?: number; defence?: number; resistance?: number };
  unitAbilities?: string[];
  /** Unit rows: the race and the cost. Building rows: the races that cannot build it. */
  race?: string;
  cost?: number;
  denyRaces?: string[];
  availability?: string;
  index?: number;
  colour?: string;
  books?: number;
  startCommon?: number;
  startUncommon?: number;
  startRare?: number;
  values?: Record<string, number>;
}

/** What a race record, its units and the buildings it cannot build say about the race (UX-12). */
function raceTraits(rows: SetupChoiceRow[], race: SetupChoiceRow): RaceTraits {
  // Spearmen, settlers and the like carry the race in their ID (`unit/orcs-settlers` of `race/orcs`): every race has those.
  const common = `/${race.id.slice(race.id.lastIndexOf("/") + 1)}-`;
  const own = rows.filter((r) => r.kind === "unit" && r.race === race.id && !r.id.includes(common));
  let special: SetupChoiceRow | undefined;
  for (const u of own) if (!special || (u.cost ?? 0) > (special.cost ?? 0)) special = u;
  const bonus = race.unitBonuses ?? {};
  return {
    growth: race.growth,
    outpostGrowth: race.outpostGrowth,
    power: race.power,
    production: race.production,
    tradeGold: race.tradeGold,
    doubleGold: race.doubleGold,
    farmerFood: race.farmerFood,
    melee: bonus.melee,
    hits: bonus.hits,
    toHit: bonus.toHit,
    defence: bonus.defence,
    resistance: bonus.resistance,
    abilities: race.unitAbilities?.length ?? 0,
    banned: rows.filter((r) => r.kind === "building" && r.denyRaces?.includes(race.id)).length,
    // Unit names are the unit id with its colon turned into a slash (`core:unit/x` -> `core/unit/x`).
    specialUnit: special ? special.id.replace(":", "/") : undefined,
  };
}

/**
 * Builds the starting spells, race and banner lists from the content rows (SET-11, SET-13, SET-14).
 * Throws when the setup constants record is missing.
 */
export function setupChoiceLists(rows: SetupChoiceRow[]): SetupLists {
  const setup = rows.find((r) => r.kind === "ruleConstants" && r.id.endsWith("/setup"));
  if (!setup?.values) throw new Error("/setup");
    return {
    realms: rows.filter((r) => r.kind === "realm").map((r) => ({ id: r.id, nameKey: r.nameKey })),
    spells: rows
      .filter((r) => r.kind === "spell" && (RARITY_TOKENS as readonly string[]).includes(r.rarity ?? ""))
      .map((r) => ({
        id: r.id,
        nameKey: r.nameKey,
        descKey: r.descKey,
        combatCost: r.combatCost,
        overlandCost: r.overlandCost,
        category: r.category,
        realm: r.realm ?? "",
        rarity: ((RARITY_TOKENS as string[]).includes(r.rarity ?? "") ? r.rarity : RARITY_TOKENS[0]) as Rarity,
      })),
    spellRanks: rows
      .filter((r) => r.kind === "spellRanks")
      .map((r) => ({ books: r.books ?? 0, common: r.startCommon ?? 0, uncommon: r.startUncommon ?? 0, rare: r.startRare ?? 0 })),
    races: rows.filter((r) => r.kind === "race").map((r) => ({ id: r.id, nameKey: r.nameKey, availability: r.availability, plane: r.plane, descKey: r.descKey, units: r.units, traits: raceTraits(rows, r) })),
    banners: rows.filter((r) => r.kind === "banner").map((r) => ({ id: r.id, nameKey: r.nameKey, descKey: r.descKey, index: r.index ?? 0, colour: r.colour ?? "" })),
    playerBanners: setup.values.playerBanners ?? 0,
  };
}

/** The land and magic names the core's `StartRequest` takes, in the order of the keys file's lists. */
const LAND_TOKENS = ["small", "medium", "large"] as const;
const MAGIC_TOKENS = ["weak", "normal", "powerful"] as const;

/** The stored token of a land or magic choice (`medium`, `normal`) and its screen ID, either way. */
export function landId(token: string): string | undefined {
  return keys.land[LAND_TOKENS.indexOf(token as (typeof LAND_TOKENS)[number])]?.[1];
}
export function landToken(id: string): string | undefined {
  return LAND_TOKENS[keys.land.findIndex(([, nameKey]) => nameKey === id)];
}
export function magicId(token: string): string | undefined {
  return keys.magic[MAGIC_TOKENS.indexOf(token as (typeof MAGIC_TOKENS)[number])]?.[1];
}
export function magicToken(id: string): string | undefined {
  return MAGIC_TOKENS[keys.magic.findIndex(([, nameKey]) => nameKey === id)];
}

/**
 * The races the AI wizards start as, in seat order, cycled (T-350, design, provisional). WLD-31 names
 * these five for Hard and Impossible AIs; the other difficulties and the Lunarias races are not decided yet.
 */
const AI_RACES: string[] = keys.aiRaces;

/**
 * Turns the screen's options into the core's start request (T-302). `land` and `magic` are catalogue
 * keys from the lists; they map by their position in `keys.land` / `keys.magic`. `wizards` counts
 * the human, so the opponents are one fewer. `race` is the human's starting race (SET-13). Throws on
 * a choice the lists do not have, or when the content has no `aiProfile` record.
 */
export function startRequest(
  o: { difficulty: string; wizards: number; land: string; magic: string; width: number; height: number },
  seed: string,
  rows: ContentRow[],
  picks: string[] = [],
  race: string = keys.humanRace,
  banner: string = "",
  books: Record<string, number> = {},
  schema?: number,
  wizard?: { name: string; portrait: number; wizardTraits: string[] },
): StartGameRequest {
  const land = LAND_TOKENS[keys.land.findIndex(([, nameKey]) => nameKey === o.land)];
  const magic = MAGIC_TOKENS[keys.magic.findIndex(([, nameKey]) => nameKey === o.magic)];
  if (!land || !magic) throw new Error(`${o.land} ${o.magic}`);
  const ai_profile_spec = rows.find((r) => r.kind === "aiProfile");
  const ai_profile = ai_profile_spec?.id;
  if (!ai_profile) throw new Error("no aiProfile record");
  const races = [race, ...Array.from({ length: o.wizards - 1 }, (_, i) => AI_RACES[i % AI_RACES.length]!)];
  return {
    seed,
    difficulty: o.difficulty,
    opponents: o.wizards - 1,
    land,
    magic,
    width: o.width,
    height: o.height,
    banner,
    picks,
    books,
    ...(wizard ? { wizardTraits: wizard.wizardTraits, name: wizard.name, portrait: wizard.portrait } : {}),
    ...spellRows(rows),
    races,
    ai_profile,
    ai_profile_spec,
    ...contentSetup(rows),
    // The rows make it a Core game (T-803); `schema` is theirs when they are the raw Core files.
    content: rows,
    ...(schema === undefined ? {} : { content_schema: schema }),
  };
}

/** The spell rows and the `spellRanks` rows of the content, as the core checks the starting picks against them (T-390). */
export function spellRows(rows: ContentRow[] | SetupChoiceRow[]): Pick<StartGameRequest, "spells" | "spell_ranks"> {
  const all = rows as (SetupChoiceRow & { common?: number; uncommon?: number; rare?: number; veryRare?: number })[];
  return {
    spells: all.filter((r) => r.kind === "spell").map((r) => ({ id: r.id, realm: r.realm ?? "", rarity: r.rarity ?? RARITY_TOKENS[0]! })),
    spell_ranks: all
      .filter((r) => r.kind === "spellRanks")
      .map((r) => ({
        books: r.books ?? 0,
        counts: [r.common ?? 0, r.uncommon ?? 0, r.rare ?? 0, r.veryRare ?? 0],
        starts: [r.startCommon ?? 0, r.startUncommon ?? 0, r.startRare ?? 0],
      })),
  };
}

/**
 * The starting spells of the setup screen as the wizard's picks (SET-11): the spell IDs of every realm,
 * the realms in ID order, each realm's spells in the order the player took them.
 */
export function setupPicks(spells: SpellPicks): string[] {
  return Object.keys(spells)
    .sort()
    .flatMap((realm) => spells[realm] ?? []);
}

/** Pick a uniform random index in `[0, length)`, or `-1` when empty. */
function pickIndex(length: number, rng: () => number): number {
  return length > 0 ? Math.min(length - 1, Math.max(0, Math.floor(rng() * length))) : -1;
}

/**
 * Wizard and setup choices for Quick start (UX-17): picks a random premade wizard
 * (its spellbooks, wizardTraits, portrait), auto-picks its allowed starting spells, and picks
 * a random valid starting race (matching the wizard's plane/wizardTraits) and banner.
 */
export function quickStartSetup(
  rows: (WizardRow & SetupChoiceRow)[],
  rng: () => number = Math.random,
): {
  setup: SetupChoice;
  labels: { nameKey: string; raceNameKey: string; face?: string; books: Record<string, number>; wizardTraits: string[]; portrait: number };
} {
  const wizards = wizardLists(rows);
  const setupLists = setupChoiceLists(rows);
  const presetIndex = pickIndex(wizards.presets.length, rng);
  const preset = presetIndex >= 0 ? wizards.presets[presetIndex] : undefined;
  const books = preset?.books ?? {};
  const wizardTraits = preset?.wizardTraits ?? [];
  const spells: SpellPicks = {};
  for (const realm of spellRealms(setupLists, books)) {
    const need = startPicks(setupLists, books[realm] ?? 0);
    const chosen: string[] = [];
    for (const rarity of RARITY_TOKENS) {
      const count = need[rarity];
      if (count > 0) chosen.push(...spellsOf(setupLists, realm, rarity).slice(0, count).map((s) => s.id));
    }
    if (chosen.length > 0) spells[realm] = chosen;
  }
  const flags = wizardTraitFlags(wizardTraits);
  const availableRaces = racesFor(setupLists, flags);
  const raceIndex = pickIndex(availableRaces.length, rng);
  const raceChoice = raceIndex >= 0 ? availableRaces[raceIndex] : undefined;
  const availableBanners = playerBanners(setupLists);
  const bannerIndex = pickIndex(availableBanners.length, rng);
  const banner = bannerIndex >= 0 ? (availableBanners[bannerIndex]?.id ?? "") : "";
  return {
    setup: { spells, race: raceChoice?.id ?? keys.humanRace, banner },
    labels: {
      nameKey: preset?.nameKey ?? "",
      raceNameKey: raceChoice?.nameKey ?? "",
      face: preset?.portrait || undefined,
      books,
      wizardTraits,
      portrait: presetIndex >= 0 ? presetIndex : 0,
    },
  };
}

/** Any content row: the fields the start request reads from difficulties, banners, constants and terrains. */
export interface ContentRow {
  kind: string;
  id: string;
  index?: number;
  startingGold?: number;
  aiStart?: unknown;
  values?: Record<string, number>;
  moveCost?: number;
  sailable?: boolean;
  population?: number;
  farmers?: number;
  fortress?: boolean;
  buildings?: string[];
  units?: string[];
  unitsByRace?: Record<string, string[]>;
  cost?: number;
  combat?: { figures?: number; hits?: number; melee?: number; defence?: number };
  toHit?: number;
  toDefend?: number;
  resistance?: number;
  ranged?: { strength: number; ammo: number };
  movement?: string;
  transport?: number;
  moves?: number;
  abilities?: string[];
  abilityValues?: Record<string, number>;
  effects?: string[];
}

/** The core's name of the walking movement profile (`mysteries_persist::setup::movement_profile`). */
const WALK: string = keys.walkProfile;

/** The unit tables of the unit records, as `mysteries_persist::setup::unit_profiles` and its siblings build them (T-310). */
export function unitTables(rows: ContentRow[]): Pick<StartGameRequest, "unit_profiles" | "unit_movement" | "unit_abilities" | "unit_ability_values"> {
  const units = rows.filter((r) => r.kind === "unit");
  const profiles: Record<string, Record<string, number>> = {};
  const movement: Record<string, { movement: string; transport: number; moves?: number }> = {};
  const abilities: Record<string, string[]> = {};
  const values: Record<string, Record<string, number>> = {};
  for (const u of units) {
    if (u.combat) {
      const c = u.combat;
      const block: Record<string, number> = {
        figures: c.figures ?? 1,
        hits: c.hits ?? 1,
        melee: c.melee ?? 0,
        defence: c.defence ?? 0,
        to_hit: u.toHit ?? 0,
        to_defend: u.toDefend ?? 0,
      };
      if (u.ranged) {
        block.ranged = u.ranged.strength;
        block.ammo = u.ranged.ammo;
      }
      if ((u.resistance ?? 0) > 0) block.resistance = u.resistance as number;
      profiles[u.id] = block;
    }
    // A record with no extra movement defaults (walking, 0 transport, default moves) can be omitted.
    if ((u.transport ?? 0) > 0 || u.movement || (u.moves ?? 0) > 0) {
      movement[u.id] = {
        movement: u.movement ?? WALK,
        transport: u.transport ?? 0,
        ...(u.moves !== undefined && u.moves > 0 ? { moves: u.moves * 2 } : {}),
      };
    }
    if (u.abilities?.length) abilities[u.id] = u.abilities;
    if (u.abilityValues && Object.keys(u.abilityValues).length) values[u.id] = u.abilityValues;
  }
  return { unit_profiles: profiles, unit_movement: movement, unit_abilities: abilities, unit_ability_values: values };
}

/** The battle effects of the spell records, as `mysteries_persist::setup::enchant_effects` builds them (T-720, design). */
export function enchantEffects(rows: ContentRow[]): Pick<StartGameRequest, "enchant_effects"> {
  const effects: Record<string, string[]> = {};
  for (const r of rows) {
    if (r.kind !== "spell") continue;
    const kept = (r.effects ?? []).filter((e) => e.startsWith(keys.combatModifier) || e.startsWith(keys.combatAbility));
    if (kept.length) effects[r.id] = kept;
  }
  return { enchant_effects: effects };
}

/**
 * The setup numbers of a content load, as `mysteries_persist::setup::setup_catalogue` reads them, plus the
 * terrain codes (a code is the terrain's position in the sorted IDs, design): land is every
 * terrain that can be walked on and is not sailable.
 */
export function contentSetup(
  rows: ContentRow[],
): Pick<StartGameRequest, "difficulties" | "ai_start" | "banners" | "constants" | "ocean" | "terrains" | "capital" | "unit_profiles" | "unit_movement" | "unit_abilities" | "unit_ability_values" | "enchant_effects"> {
  const city = rows.find((r) => r.kind === "startingCity");
  const byIndex = (kind: (r: ContentRow) => boolean) => rows.filter(kind).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const terrains = rows.filter((r) => r.kind === "terrain").sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const ocean = terrains.findIndex((t) => t.sailable);
  if (ocean < 0) throw new Error("no sailable terrain");
  return {
    difficulties: byIndex((r) => r.kind === "difficulty").map((r) => [r.id, r.startingGold ?? 0]),
    ai_start: Object.fromEntries(rows.filter((r) => r.kind === "difficulty" && r.aiStart).map((r) => [r.id, r.aiStart])),
    banners: byIndex((r) => r.kind === "banner").map((r) => r.id),
    constants: Object.assign({}, ...rows.filter((r) => r.kind === "ruleConstants").map((r) => r.values ?? {})),
    ocean,
    terrains: terrains.flatMap((t, i) => (i !== ocean && (t.moveCost ?? 0) > 0 ? [i] : [])),
    capital: city
      ? { population: city.population ?? 0, farmers: city.farmers ?? 0, fortress: city.fortress ?? false, buildings: city.buildings ?? [], units: city.units ?? [], units_by_race: city.unitsByRace ?? {} }
      : undefined,
    ...unitTables(rows),
    ...enchantEffects(rows),
  };
}
