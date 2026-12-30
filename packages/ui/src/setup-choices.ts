// Starting spells, race and banner (T-105a1; SET-11, SET-13, SET-14). The rules as pure functions over
// the setup content lists: no React, no core. Every count and list comes from the content
// (`spellRanks`, spell, race and banner records, `ruleConstants/setup`); nothing here names a realm.
import type { Choice } from "./new-game";

export type Rarity = "common" | "uncommon" | "rare";

/** A starting spell: its realm and rarity as the content writes them. `descKey` is its one-line effect (T-878). */
export interface SpellChoice extends Choice {
  realm: string;
  rarity: Rarity;
  descKey?: string;
  combatCost?: number;
  overlandCost?: number;
  category?: string;
}

/** The starting picks a book count earns in one realm (`spellRanks`: startCommon, startUncommon, startRare). */
export interface StartPicks {
  common: number;
  uncommon: number;
  rare: number;
}

/** A spellRanks row: the picks for a book count, and the rows apply to every count from `books` up. */
export interface SpellRanksRow extends StartPicks {
  books: number;
}

/** A starting race. `availability` is a flag the content names (`has.lunarias`); no flag means always. */
export interface RaceChoice extends Choice {
  availability?: string;
  /** The race's plane (`solarius`, `lunarius`) and its one-line trait text (T-878, SET-13). */
  plane?: string;
  descKey?: string;
  /** The race's unit roster summary, as the content writes it (T-878). */
  units?: string;
  /** What the race's content record gives it (UX-12); `raceProfile` turns it into words. */
  traits?: RaceTraits;
}

/** The numbers a race record carries, plus the counts read from the buildings and units (UX-12). */
export interface RaceTraits {
  growth?: number;
  outpostGrowth?: number;
  power?: number;
  production?: number;
  tradeGold?: number;
  doubleGold?: boolean;
  farmerFood?: number;
  melee?: number;
  hits?: number;
  toHit?: number;
  defence?: number;
  resistance?: number;
  /** How many unit abilities every unit of the race has. */
  abilities?: number;
  /** How many buildings the race cannot build (`denyRaces`). */
  banned?: number;
  /** The race's dearest own unit, as a name key. */
  specialUnit?: string;
}

/** What a race is good and bad at, as tags the screen turns into text (UX-12). */
export enum Trait {
  FastGrowth,
  Mana,
  Production,
  Trade,
  Gold,
  Farmers,
  Abilities,
  Melee,
  Hits,
  Aim,
  Defence,
  Resistance,
  FastOutposts,
  FewLimits,
  SlowGrowth,
  ManyLimits,
  NoBonuses,
}

export interface RaceProfile {
  strengths: Trait[];
  weakness: Trait;
  specialUnit?: string;
}

/** Two strengths, one weakness and a special unit, worked out from the race's real numbers (UX-12). */
export function raceProfile(race: RaceChoice): RaceProfile {
  const t = race.traits ?? {};
  const scored: [Trait, number][] = [];
  const add = (trait: Trait, score: number | undefined): void => {
    if (score !== undefined && score > 0) scored.push([trait, score]);
  };
  add(Trait.FastGrowth, (t.growth ?? 0) > 0 ? 50 + (t.growth ?? 0) : 0);
  add(Trait.Mana, t.power ? 60 + t.power : 0);
  add(Trait.Production, t.production ? 40 + t.production * 5 : 0);
  add(Trait.Trade, t.tradeGold ? 30 + Math.floor(t.tradeGold / 2) : 0);
  add(Trait.Gold, t.doubleGold ? 45 : 0);
  add(Trait.Farmers, t.farmerFood ? 40 + t.farmerFood * 5 : 0);
  add(Trait.Abilities, t.abilities ? 35 + t.abilities * 5 : 0);
  add(Trait.Melee, t.melee ? 40 + t.melee * 15 : 0);
  add(Trait.Hits, t.hits ? 45 + t.hits * 15 : 0);
  add(Trait.Aim, t.toHit ? 40 + t.toHit * 15 : 0);
  add(Trait.Defence, t.defence ? 30 + t.defence * 10 : 0);
  add(Trait.Resistance, t.resistance ? 20 + t.resistance * 5 : 0);
  add(Trait.FastOutposts, (t.outpostGrowth ?? 0) >= 10 ? 10 + (t.outpostGrowth ?? 0) : 0);
  add(Trait.FewLimits, (t.banned ?? 0) <= 1 ? 15 : 0);
  scored.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  const strengths = scored.slice(0, 2).map(([trait]) => trait);
  const banned = t.banned ?? 0;
  let weakness = Trait.NoBonuses;
  if ((t.growth ?? 0) <= -20) weakness = Trait.SlowGrowth;
  else if (banned >= 3) weakness = Trait.ManyLimits;
  else if ((t.growth ?? 0) < 0) weakness = Trait.SlowGrowth;
  return { strengths, weakness, specialUnit: t.specialUnit };
}

/** A banner colour: `index` is the palette order (SET-14). */
export interface BannerChoice extends Choice {
  index: number;
  colour: string;
  /** The banner's one-line note, as the content writes it (T-878). */
  descKey?: string;
}

/** The setup lists from the content. `playerBanners` is how many banners a player may pick (SET-14). */
export interface SetupLists {
  /** The spellbook realms, with their catalogue names (for the spell headings). */
  realms: Choice[];
  spells: SpellChoice[];
  spellRanks: SpellRanksRow[];
  races: RaceChoice[];
  banners: BannerChoice[];
  playerBanners: number;
}

/** The starting spells chosen so far, by realm ID, in the order the player took them. */
export type SpellPicks = Record<string, string[]>;

/** The player's setup choices: starting spells, race ID and banner ID. */
export interface SetupChoice {
  spells: SpellPicks;
  race: string;
  banner: string;
}

/** Every rarity, in display order. */
export const RARITY_TOKENS: Rarity[] = ["common", "uncommon", "rare"];

/** The starting picks for a book count: the row with the largest `books` not above it (SET-11). */
export function startPicks(lists: SetupLists, books: number): StartPicks {
  let best: SpellRanksRow | undefined;
  for (const row of lists.spellRanks) {
    if (row.books <= books && (best === undefined || row.books > best.books)) best = row;
  }
  return best ? { common: best.common, uncommon: best.uncommon, rare: best.rare } : { common: 0, uncommon: 0, rare: 0 };
}

/** The realms the wizard picks starting spells in: those with a non-zero starting pick, sorted by ID. */
export function spellRealms(lists: SetupLists, books: Record<string, number>): string[] {
  return Object.keys(books)
    .filter((realm) => {
      const picks = startPicks(lists, books[realm] ?? 0);
      return picks.common + picks.uncommon + picks.rare > 0;
    })
    .sort();
}

/** The spells of one realm and rarity the player may pick from. */
export function spellsOf(lists: SetupLists, realm: string, rarity: Rarity): SpellChoice[] {
  return lists.spells.filter((s) => s.realm === realm && s.rarity === rarity);
}

/** How many starting spells of each rarity one realm already holds in `picks`. */
function picked(lists: SetupLists, picks: SpellPicks, realm: string, rarity: Rarity): number {
  return (picks[realm] ?? []).filter((id) => lists.spells.some((s) => s.id === id && s.rarity === rarity)).length;
}

/**
 * Takes a starting spell if its realm's book count allows one more of its rarity, or gives it back if
 * already taken. Refused otherwise (the picks are unchanged).
 */
export function toggleSpell(lists: SetupLists, books: Record<string, number>, picks: SpellPicks, spellId: string): SpellPicks {
  const spell = lists.spells.find((s) => s.id === spellId);
  if (!spell) return picks;
  const current = picks[spell.realm] ?? [];
  if (current.includes(spellId)) {
    return { ...picks, [spell.realm]: current.filter((id) => id !== spellId) };
  }
  const quota = startPicks(lists, books[spell.realm] ?? 0)[spell.rarity];
  if (picked(lists, picks, spell.realm, spell.rarity) >= quota) return picks;
  return { ...picks, [spell.realm]: [...current, spellId] };
}

/** Whether every realm holds exactly its starting picks of each rarity (AT-SET-14 counts). */
export function spellsDone(lists: SetupLists, books: Record<string, number>, picks: SpellPicks): boolean {
  return spellRealms(lists, books).every((realm) => {
    const need = startPicks(lists, books[realm] ?? 0);
    return RARITY_TOKENS.every((rarity) => picked(lists, picks, realm, rarity) === need[rarity]);
  });
}

/** Picks left of one realm and rarity; for the screen's counters. */
export function spellsLeft(lists: SetupLists, books: Record<string, number>, picks: SpellPicks, realm: string, rarity: Rarity): number {
  return startPicks(lists, books[realm] ?? 0)[rarity] - picked(lists, picks, realm, rarity);
}

/** The races the player may start as: those without a flag, and those whose flag is set (SET-13). */
export function racesFor(lists: SetupLists, flags: ReadonlySet<string>): RaceChoice[] {
  return lists.races.filter((r) => r.availability === undefined || flags.has(r.availability));
}

/** The banners the player may pick: the first `playerBanners` in palette order (SET-14). */
export function playerBanners(lists: SetupLists): BannerChoice[] {
  return lists.banners
    .filter((b) => b.index < lists.playerBanners)
    .sort((a, b) => a.index - b.index);
}

/** Whether the setup can be confirmed: a race, a banner and every starting spell taken. */
export function setupDone(lists: SetupLists, books: Record<string, number>, choice: SetupChoice, flags: ReadonlySet<string>): boolean {
  const raceOk = racesFor(lists, flags).some((r) => r.id === choice.race);
  const bannerOk = playerBanners(lists).some((b) => b.id === choice.banner);
  return raceOk && bannerOk && spellsDone(lists, books, choice.spells);
}

/** Why the setup cannot be confirmed yet (T-878): the first thing still missing, in display order. */
export type SetupBlock =
  | { kind: "spells"; realm: string; rarity: Rarity; left: number }
  | { kind: "race" }
  | { kind: "banner" };

/**
 * The first thing the player still has to do before OK works, or `undefined` when it works. The screen
 * turns this into the adjacent reason text; the order is spells, then race, then banner.
 */
export function setupBlock(lists: SetupLists, books: Record<string, number>, choice: SetupChoice, flags: ReadonlySet<string>): SetupBlock | undefined {
  for (const realm of spellRealms(lists, books)) {
    const need = startPicks(lists, books[realm] ?? 0);
    for (const rarity of RARITY_TOKENS) {
      const left = spellsLeft(lists, books, choice.spells, realm, rarity);
      if (left > 0) return { kind: "spells", realm, rarity, left };
    }
  }
  if (!racesFor(lists, flags).some((r) => r.id === choice.race)) return { kind: "race" };
  if (!playerBanners(lists).some((b) => b.id === choice.banner)) return { kind: "banner" };
  return undefined;
}

/**
 * Every race with whether the player may take it now (T-878, SET-13): the Lunarias races stay listed,
 * locked, with the flag the wizard lacks so the screen can say why.
 */
export function raceCards(lists: SetupLists, flags: ReadonlySet<string>): { race: RaceChoice; locked: boolean }[] {
  return lists.races.map((race) => ({ race, locked: race.availability !== undefined && !flags.has(race.availability) }));
}
