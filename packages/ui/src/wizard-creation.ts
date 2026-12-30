// Wizard creation (T-105a; SET-06 to SET-08, SET-09, SET-12). The premade and custom wizard rules
// as pure functions over the content lists: no React, no core. Every list and limit comes from the
// wizard content (`WizardLists`); nothing here names a realm, wizardTrait or wizard.
import { english, labelText } from "i18n";
import type { Choice } from "./new-game";

/** A spellbook realm: its ID, catalogue name and the realms it cannot be held with (SET-09). */
export interface RealmChoice extends Choice {
  exclusiveWith: string[];
  /** The realm's play style, as the content writes it (T-878). */
  descKey?: string;
}

/** A premade wizard: portrait, starting books per realm (by realm ID) and wizardTraits. */
export interface PresetChoice extends Choice {
  portrait: string;
  books: Record<string, number>;
  wizardTraits: string[];
}

/** A wizardTrait: its pick cost and its prerequisite, as the content writes it (`books.life >= 4`). */
export interface WizardTraitChoice extends Choice {
  picks: number;
  requires?: string;
  /** The casting skill the wizardTrait adds to every wizard (SET-16: Grand Magus is +10). */
  skillBonus?: number;
  /** The catalogue key of the wizardTrait's effect text, shown on its card. */
  descKey?: string;
}

/** One row of the rarity reach table (SET-10): the book count it starts at and the learnable counts. */
export interface RankRow {
  books: number;
  /** The spells the wizard can ever learn of each rarity, common first (SET-10). */
  counts: number[];
}

/** The wizard lists and limits from the content (`core:ruleConstants/wizard` and the wizard records). */
export interface WizardLists {
  presets: PresetChoice[];
  realms: RealmChoice[];
  wizardTraits: WizardTraitChoice[];
  /** The rarity reach of a book count, easiest first (SET-10): the screen's small table. */
  ranks: RankRow[];
  rules: {
    picks: number;
    maxWizardTraits: number;
    maxNameLength: number;
    portraitCount: number;
    /** The lowest difficulty index at which a custom wizard is allowed (SET-06). */
    customMinIndex: number;
    /** The casting skill every wizard starts with, before books and wizardTraits (SET-16). */
    baseSkill: number;
    /** The casting skill one spellbook gives (SET-16: 2 per book). */
    skillPerBook: number;
    /** The highest book count a realm can reach, which sets the rarest spell it can ever learn (SET-10). */
    maxBooks: number;
  };
}

/** A custom wizard being built. Books and wizardTraits hold the player's picks so far. */
export interface CustomWizard {
  name: string;
  portrait: number;
  books: Record<string, number>;
  wizardTraits: string[];
}

/** The player's wizard: a premade one by ID, or a custom one. */
export type WizardChoice = { kind: "premade"; id: string; name?: string } | { kind: "custom"; wizard: CustomWizard };

/** A new custom wizard: no picks spent, the first portrait, an empty name. */
export function emptyCustom(): CustomWizard {
  return { name: "", portrait: 0, books: {}, wizardTraits: [] };
}

/** Custom wizards need a difficulty at or above `customMinIndex` (AT-SET-07: not on the lowest). */
export function customAvailable(lists: WizardLists, difficultyIndex: number): boolean {
  return difficultyIndex >= lists.rules.customMinIndex;
}

/** Picks the player has spent: one per book, and each wizardTrait's own cost (SET-08). */
export function picksSpent(lists: WizardLists, w: CustomWizard): number {
  const books = Object.values(w.books).reduce((sum, n) => sum + n, 0);
  const wizardTraits = w.wizardTraits.reduce((sum, id) => sum + (wizardTraitOf(lists, id)?.picks ?? 0), 0);
  return books + wizardTraits;
}

/** Picks left to spend; OK is enabled only at zero (AT-SET-09). */
export function picksLeft(lists: WizardLists, w: CustomWizard): number {
  return lists.rules.picks - picksSpent(lists, w);
}

/** Clips a name to the data limit, counting characters (AT-SET-08: stops at 10). */
export function clampName(name: string, max: number): string {
  return Array.from(name).slice(0, max).join("");
}

/** Keeps the portrait index inside the portrait list (AT-SET-08: 14 offered). */
export function clampPortrait(index: number, count: number): number {
  if (!Number.isInteger(index) || index < 0) return 0;
  return Math.min(count - 1, index);
}

/** The realm names a book count can refer to, as the requirement strings write them: `books.<short>`. */
function realmCounts(lists: WizardLists, w: CustomWizard): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const realm of lists.realms) {
    const short = realm.id.slice(realm.id.lastIndexOf("/") + 1);
    counts[`books.${short}`] = w.books[realm.id] ?? 0;
  }
  const held = Object.values(w.books).filter((n) => n > 0);
  counts.maxBooks = Math.max(0, ...held);
  counts.realmsHeld = held.length;
  counts.realmsWithTwo = held.filter((n) => n >= 2).length;
  return counts;
}

/**
 * Evaluates a wizardTrait prerequisite: `and`-joined `name >= number` terms over the counts above. An
 * unknown name or a malformed term fails closed (the wizardTrait stays greyed).
 */
export function requirementMet(lists: WizardLists, w: CustomWizard, requires: string | undefined): boolean {
  if (requires === undefined) return true;
  const counts = realmCounts(lists, w);
  return requires.split(/\s+and\s+/).every((term) => {
    const m = /^\s*([\w.]+)\s*>=\s*(\d+)\s*$/.exec(term);
    if (!m) return false;
    const have = counts[m[1] ?? ""];
    return have !== undefined && have >= Number(m[2]);
  });
}

function wizardTraitOf(lists: WizardLists, id: string): WizardTraitChoice | undefined {
  return lists.wizardTraits.find((r) => r.id === id);
}

/** Whether a wizardTrait can be taken now: its book prerequisite is met and its picks fit (SET-12). */
export function wizardTraitAvailable(lists: WizardLists, w: CustomWizard, id: string): boolean {
  const wizardTrait = wizardTraitOf(lists, id);
  if (!wizardTrait || w.wizardTraits.includes(id)) return false;
  if (w.wizardTraits.length >= lists.rules.maxWizardTraits) return false;
  if (!requirementMet(lists, w, wizardTrait.requires)) return false;
  return wizardTrait.picks <= picksLeft(lists, w);
}

/** Drops every wizardTrait whose prerequisite no longer holds (a book was taken away). */
function pruneWizardTraits(lists: WizardLists, w: CustomWizard): CustomWizard {
  const kept = w.wizardTraits.filter((id) => requirementMet(lists, w, wizardTraitOf(lists, id)?.requires));
  return kept.length === w.wizardTraits.length ? w : { ...w, wizardTraits: kept };
}

/** Adds one book in a realm: one pick, no exclusive realm already held (SET-09). Refused otherwise. */
export function addBook(lists: WizardLists, w: CustomWizard, realmId: string): CustomWizard {
  return setBooks(lists, w, realmId, (w.books[realmId] ?? 0) + 1);
}

/** Sets a realm's book count to `count` (T-879): a pip click. Refused past the picks or an exclusive realm. */
export function setBooks(lists: WizardLists, w: CustomWizard, realmId: string, count: number): CustomWizard {
  const realm = lists.realms.find((r) => r.id === realmId);
  if (!realm || count < 0) return w;
  const have = w.books[realmId] ?? 0;
  if (count === have) return w;
  const heldExclusive = realm.exclusiveWith.some((id) => (w.books[id] ?? 0) > 0);
  if (heldExclusive && count > 0) return w;
  if (count > have && picksLeft(lists, w) < count - have) return w;
  const books = { ...w.books };
  if (count === 0) delete books[realmId];
  else books[realmId] = count;
  return count < have ? pruneWizardTraits(lists, { ...w, books }) : { ...w, books };
}

/** Takes one book back out of a realm; wizardTraits that needed it are dropped. */
export function removeBook(lists: WizardLists, w: CustomWizard, realmId: string): CustomWizard {
  const have = w.books[realmId] ?? 0;
  if (have < 1) return w;
  const books = { ...w.books, [realmId]: have - 1 };
  if (have - 1 === 0) delete books[realmId];
  return pruneWizardTraits(lists, { ...w, books });
}

/** Takes a wizardTrait if it is available; a taken wizardTrait is given back. Refused otherwise. */
export function toggleWizardTrait(lists: WizardLists, w: CustomWizard, id: string): CustomWizard {
  if (w.wizardTraits.includes(id)) return { ...w, wizardTraits: w.wizardTraits.filter((r) => r !== id) };
  if (!wizardTraitAvailable(lists, w, id)) return w;
  return { ...w, wizardTraits: [...w.wizardTraits, id] };
}

/** Whether the custom wizard can be started: exactly zero picks left (AT-SET-09). */
export function customDone(lists: WizardLists, w: CustomWizard): boolean {
  return picksLeft(lists, w) === 0;
}

/** The wizardTrait IDs the chosen wizard holds: a premade wizard's own, or the custom wizard's picks (SET-07). */
export function choiceWizardTraits(lists: WizardLists, choice: WizardChoice): string[] {
  return choice.kind === "premade" ? (lists.presets.find((p) => p.id === choice.id)?.wizardTraits ?? []) : choice.wizard.wizardTraits;
}

/**
 * The content flags a wizard's wizardTraits raise (`has.<wizardTrait key>`): the last ID segment with `-` as `_`,
 * so `core:wizardTrait/lunarias` is `has.lunarias`. The setup screen reads them to unlock races (SET-13, WLD-31).
 */
export function wizardTraitFlags(wizardTraits: readonly string[]): Set<string> {
  return new Set(wizardTraits.map((id) => `has.${id.slice(id.lastIndexOf("/") + 1).replace(/-/g, "_")}`));
}

/** The portrait index of the chosen wizard: a premade wizard's position in the list, or the custom pick (SET-07). */
export function choicePortrait(lists: WizardLists, choice: WizardChoice): number {
  return choice.kind === "premade" ? Math.max(0, lists.presets.findIndex((p) => p.id === choice.id)) : choice.wizard.portrait;
}

/** Whose face the chosen wizard has (`rememberWizardPortrait`): the premade wizard's, or the picked stranger's. */
export function choiceFace(choice: WizardChoice): string {
  return choice.kind === "premade" ? choice.id : [STRANGER_TOKENS[0], choice.wizard.portrait].join("");
}
const STRANGER_TOKENS = ["stranger-"] as const;

/**
 * The starting casting skill (SET-16): the base skill, 2 per spellbook held, plus every taken wizardTrait's
 * own skill bonus (Grand Magus is +10).
 */
export function castingSkill(lists: WizardLists, w: CustomWizard): number {
  const books = Object.values(w.books).reduce((sum, n) => sum + n, 0);
  const bonus = w.wizardTraits.reduce((sum, id) => sum + (wizardTraitOf(lists, id)?.skillBonus ?? 0), 0);
  return lists.rules.baseSkill + books * lists.rules.skillPerBook + bonus;
}

/**
 * The human text of a wizardTrait's prerequisite, or `undefined` when it has none. The requirement strings
 * are written over the counts `realmCounts` builds (`books.chaos >= 4`, `maxBooks >= 4`); each term is
 * read back as "N <realm> books" / "N books in one realm", after one "Needs". An unknown term says
 * nothing rather than guessing.
 */
export function prerequisiteText(lists: WizardLists, requires: string | undefined): string | undefined {
  if (requires === undefined) return undefined;
  const terms = requires.split(/\s+and\s+/);
  const parts: string[] = [];
  for (const term of terms) {
    const m = /^\s*([\w.]+)\s*>=\s*(\d+)\s*$/.exec(term);
    if (!m) return undefined;
    const name = m[1] ?? "";
    const n = m[2] ?? "0";
    if (name.startsWith("books.")) {
      const short = name.slice("books.".length);
      const realm = lists.realms.find((r) => r.id.endsWith(`/${short}`));
      if (!realm) return undefined;
      parts.push(english.t(n === "1" ? "ui/wizard/needs-realm-book" : "ui/wizard/needs-realm-books", { count: n, realm: labelText(realm.nameKey) }));
    } else if (name === "maxBooks") {
      parts.push(english.t("ui/wizard/needs-max-books", { count: n }));
    } else if (name === "realmsHeld") {
      parts.push(english.t("ui/wizard/needs-realms-held", { count: n }));
    } else if (name === "realmsWithTwo") {
      parts.push(english.t("ui/wizard/needs-realms-two", { count: n }));
    } else {
      return undefined;
    }
  }
  return english.t("ui/wizard/needs-list", { list: parts.join(english.t("ui/wizard/needs-and")) });
}

/** One realm's row of the live summary: the books held and the spells each rarity can ever reach (SET-10). */
export interface RealmSummary {
  id: string;
  nameKey: string;
  books: number;
  /** The spells of each rarity the realm's book count unlocks, rarest last (SET-10). */
  perRarity: number[];
}

/**
 * The live summary of a custom wizard (SET-10, SET-16): the picks left, the starting casting skill and
 * the spells per rarity per realm. A realm with no books learns nothing; a realm with `n` books reaches
 * the ranks row it falls in, so every rarity up to that row's count is available.
 */
export function wizardSummary(lists: WizardLists, w: CustomWizard): {
  picksLeft: number;
  skill: number;
  realms: RealmSummary[];
} {
  const realms = lists.realms.map((realm) => {
    const books = w.books[realm.id] ?? 0;
    const row = lists.ranks.filter((r) => r.books <= books).pop();
    const counts = row === undefined ? [0, 0, 0, 0] : row.counts;
    return { id: realm.id, nameKey: realm.nameKey, books, perRarity: counts.slice(0, 4) };
  });
  return { picksLeft: picksLeft(lists, w), skill: castingSkill(lists, w), realms };
}

/** One book row of a wizard detail card (T-878): the realm, its book count and its play style. */
export interface BookPip {
  realm: string;
  count: number;
  descKey?: string;
}

/**
 * The books of a wizard as detail rows (T-878, SET-10): every realm the content lists, in content
 * order, with the count the wizard holds (zero when it holds none) and the realm's play style.
 */
export function bookPips(lists: WizardLists, books: Record<string, number>): BookPip[] {
  return lists.realms.map((realm) => ({
    realm: realm.id,
    count: books[realm.id] ?? 0,
    descKey: realm.descKey,
  }));
}

/** The wizardTraits of a wizard as detail rows (T-878): the content's wizardTraits the wizard holds, in content order. */
export function wizardTraitRows(lists: WizardLists, wizardTraits: readonly string[]): WizardTraitChoice[] {
  return lists.wizardTraits.filter((r) => wizardTraits.includes(r.id));
}
