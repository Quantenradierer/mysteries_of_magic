// The news (TRN-03, UI-08; T-112b, UX-09, UX-11): the events a seat is told of, as one list grouped
// by turn. The page feeds it every accepted reply's events (`push`); it keeps only what concerns the
// seat's wizard (public events about its own cities and units, its private events) and returns the
// alerts the page must act on. The core decides everything: an entry is the sentence of one event,
// never a computation. A line is written once, with the names and the place of that moment, so it
// still reads right after the unit is gone or the game was saved and loaded.
import type { Event } from "client-sdk";
import { english } from "i18n";
import { cityNameOf } from "./city-names";
import data from "./turn-log-data.json";
import { heroRank } from "./unit-numbers";
import { nameOf } from "./unit-window";
import { hasWizardName, knownWizardLabel } from "./wizard-names";

/** A square a line is about: "Show" centres the map on it. */
export interface NewsPlace {
  plane: number;
  x: number;
  y: number;
}

/** One line of the news. `key` is its catalogue sentence, `text` the sentence as it was written. */
export interface LogEntry {
  id: number;
  /** The turn whose news it belongs to. */
  turn: number;
  key: string;
  args: Record<string, string | number>;
  text: string;
  /** A second, quieter line: what a random event does. */
  detail?: string;
  /** The random event's record, for its picture. */
  event?: string;
  city?: number;
  unit?: number;
  at?: NewsPlace;
}

/** What the log needs to know of the seat: its wizard, the cities and units it owns now, and what things are called and where they are. */
export interface Ownership {
  wizard?: number;
  seat: number;
  city(id: number): boolean;
  unit(id: number): boolean;
  cityName?(id: number): string | undefined;
  unitName?(id: number): string | undefined;
  enchantmentName?(id: number): string | undefined;
  /** Where a city or unit stands, if the seat sees it. */
  place?(target: { city?: number; unit?: number }): NewsPlace | undefined;
  /** How the player would call a square: "near Willowmere". */
  near?(place: NewsPlace): string;
}

/** A thing the page acts on: a spell to choose, a won battle whose treasure is shown, a new turn. */
export type Alert = { t: "research"; wizard: number } | { t: "battle"; x: number; y: number } | { t: "turn"; turn: number };

/** The news as it is stored beside a save (B-11). */
export interface StoredNews {
  turn: number;
  entries: LogEntry[];
}

/** The sentences, by event; catalogue keys, kept as data so the string lint reads no text here. */
const KEYS = {
  build: "ui/report/build-completed",
  grew: "ui/report/city-grew",
  shrank: "ui/report/city-shrank",
  outpost: "ui/report/outpost-founded",
  outpostLost: "ui/report/outpost-lost",
  cityNeutral: "ui/report/city-neutral",
  disbanded: "ui/report/unit-disbanded",
  unitShort: "ui/report/unit-shortfall",
  event: "ui/report/event",
  spell: "ui/report/new-spell",
  cast: "ui/report/spell-cast",
  global: "ui/report/global-cast",
  ended: "ui/report/enchantment-ended",
  levelUp: "ui/report/hero-level-up",
  captured: "ui/report/city-captured",
  taken: "ui/report/city-taken",
  looted: "ui/report/site-looted",
  war: "ui/report/war",
  gameWon: "ui/report/game-won",
  gameLost: "ui/report/game-lost",
  victory: "ui/report/victory-magic",
} as const;

const EVENT_KEY_SUFFIX = { told: "/told", place: "/told-at", desc: "/desc" } as const;
const WIZARD_ARG_TOKENS: readonly string[] = ["wizard", "by", "on"];
/** How many turns of news are kept; the list is for "what did I miss", not a chronicle. */
export const NEWS_TURNS = 12;

type Draft = Pick<LogEntry, "key" | "args"> & Partial<Pick<LogEntry, "city" | "unit" | "at" | "event">>;
type Look = { icon: string; tone: string };

/** The icon and tone of a line. */
export function lookOf(entry: Pick<LogEntry, "key">): Look {
  return (data.looks as Record<string, Look>)[entry.key] ?? data.looks[KEYS.event];
}

/** Formats a hero's translated rank label and unique ability names for a level-up news detail line. */
export function heroLevelDetail(hero: { level_label: string | null; abilities: readonly string[] }): string {
  return [hero.level_label ? nameOf(hero.level_label) : undefined, ...new Set(hero.abilities.map(nameOf))]
    .filter(Boolean)
    .join(", ");
}

/** What an event's sentence names besides its records: the city, unit, wizard and enchantment of `args`. */
function namesOf(args: LogEntry["args"], who: Ownership): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(args)) {
    if (typeof value === "string") out[key] = nameOf(value);
    else if (key === "city") out[key] = who.cityName?.(value) ?? cityNameOf(value) ?? english.t("ui/report/some-city");
    else if (key === "unit") out[key] = who.unitName?.(value) ?? english.t("ui/report/some-unit");
    else if (key === "enchantment") out[key] = who.enchantmentName?.(value) ?? english.t("ui/report/some-enchantment");
    else if (key === "level") out[key] = heroRank(value);
    else if (WIZARD_ARG_TOKENS.includes(key)) out[key] = value === who.wizard ? english.t(key === "by" ? "ui/report/you-first" : "ui/report/you") : knownWizardLabel(value);
    else out[key] = value;
  }
  return out;
}

/** A random event's own sentence: with the city it struck, with the square it struck, or its name alone. */
function eventText(event: string, city: string | undefined, near: string | undefined): string {
  const base = event.replace(/[:.]/g, "/");
  const told = `${base}${EVENT_KEY_SUFFIX.told}`;
  const at = `${base}${EVENT_KEY_SUFFIX.place}`;
  if (city !== undefined && english.has(told)) return english.t(told, { city });
  if (near !== undefined && english.has(at)) return english.t(at, { place: near });
  if (city !== undefined) return english.t("ui/report/event-city", { event: nameOf(event), city });
  if (near !== undefined) return english.t("ui/report/event-place", { event: nameOf(event), place: near });
  return english.t(KEYS.event, { event: nameOf(event) });
}

/** A line starts with a capital, also when it starts with "a city". */
const sentence = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export class TurnLog {
  private list: LogEntry[] = [];
  private turn = 1;
  private nextId = 1;
  private known: Set<string> | undefined;
  private battle: { x: number; y: number } | undefined;
  /** The first entry of the turn that is ending: what follows belongs to the next turn's news. */
  private ending: number | undefined;

  /** Forgets every entry: a new game or a load starts the news over (T-828). */
  reset(): void {
    this.list = [];
    this.turn = 1;
    this.nextId = 1;
    this.known = undefined;
    this.battle = undefined;
    this.ending = undefined;
  }

  /** The news stored beside a save, or none; the game goes on in `turn`. */
  restore(turn: number, stored?: StoredNews): void {
    this.list = stored ? stored.entries.filter((e) => e.turn <= turn) : [];
    this.nextId = 1 + this.list.reduce((most, e) => Math.max(most, e.id), 0);
    this.turn = turn;
    this.ending = undefined;
  }

  /** The news to store beside a save. */
  stored(): StoredNews {
    return { turn: this.turn, entries: this.list };
  }

  /** The current turn, as the last turn start said. */
  current(): number {
    return this.turn;
  }

  /** The lines of one turn. */
  entries(turn: number = this.turn): LogEntry[] {
    return this.list.filter((e) => e.turn === turn);
  }

  /** Every line kept, oldest first. */
  all(): LogEntry[] {
    return this.list;
  }

  /** Adds a second line to the newest entry about a unit. */
  describe(unit: number, detail: string): void {
    const line = this.list.filter((e) => e.unit === unit).at(-1);
    this.list = this.list.map((e) => (e === line ? { ...e, detail } : e));
  }

  /** Whether a turn has anything to tell. */
  worthTelling(turn: number): boolean {
    return this.list.some((e) => e.turn === turn);
  }

  /** The seat ended its turn: whatever is told from here on is news of the next one. */
  closing(): void {
    this.ending = this.nextId;
  }

  /** Notes the seat's known spells: each one not seen before becomes a line (the first call only records). */
  noteSpells(known: string[]): void {
    const before = this.known;
    this.known = new Set(known);
    if (!before) return;
    for (const spell of known) if (!before.has(spell)) this.add({ key: KEYS.spell, args: { spell } }, { seat: 0, city: () => false, unit: () => false });
  }

  private add(draft: Draft, who: Ownership): void {
    const at = draft.at ?? (draft.city !== undefined || draft.unit !== undefined ? who.place?.({ city: draft.city, unit: draft.unit }) : undefined);
    this.list.push({ id: this.nextId++, turn: this.turn, ...draft, ...(at ? { at } : {}), text: sentence(english.t(draft.key, namesOf(draft.args, who))) });
  }

  private start(turn: number, from: number, alerts: Alert[]): void {
    if (turn <= this.turn) return;
    // What the end of the turn brought is the new turn's news.
    const first = this.ending ?? from;
    this.ending = undefined;
    this.turn = turn;
    this.list = this.list.map((e) => (e.id >= first ? { ...e, turn } : e)).filter((e) => e.turn > turn - NEWS_TURNS);
    alerts.push({ t: "turn", turn });
  }

  /** The event's line learns where it struck. */
  private strike(kind: { event: string; city: number | null } & NewsPlace, who: Ownership): void {
    const line = this.list.filter((e) => e.event === kind.event).at(-1);
    if (!line) return;
    const at = { plane: kind.plane, x: kind.x, y: kind.y };
    const city = kind.city === null ? undefined : (who.cityName?.(kind.city) ?? cityNameOf(kind.city) ?? english.t("ui/report/some-city"));
    const next: LogEntry = { ...line, at, ...(kind.city === null ? {} : { city: kind.city }), text: eventText(kind.event, city, who.near?.(at)) };
    this.list = this.list.map((e) => (e === line ? next : e));
  }

  /** Whether this turn's news already says the city is gone. */
  private toldLost(city: number): boolean {
    return this.entries().some((e) => e.city === city && (e.key === KEYS.outpostLost || e.key === KEYS.cityNeutral));
  }

  /** Takes the events of one reply and returns the alerts they raise. */
  push(events: Event[], who: Ownership): Alert[] {
    const alerts: Alert[] = [];
    const from = this.nextId;
    const add = (draft: Draft): void => this.add(draft, who);
    for (const event of events) {
      const { kind, vis } = event;
      // A private event is the seat's wizard's only; a tile event is told to whoever sees the tile, which the log does not track.
      if (typeof vis === "object" && data.owner in vis && (vis as unknown as Record<string, number>)[data.owner] !== who.wizard) continue;
      switch (kind.t) {
        case "TurnStarted":
          this.start(kind.turn, from, alerts);
          break;
        case "PhaseRaised":
          // The phase pipeline starts the turn with this phase and no TurnStarted event.
          if (kind.phase === data.turnStart || kind.phase === data.coreTurnStart) this.start(event.turn, from, alerts);
          break;
        case "BuildCompleted":
          if (who.city(kind.city)) add({ key: KEYS.build, args: { city: kind.city, item: kind.item }, city: kind.city });
          break;
        case "CityGrew":
          if (who.city(kind.city)) add({ key: KEYS.grew, args: { city: kind.city, population: kind.population }, city: kind.city });
          break;
        case "CityShrank":
          if (who.city(kind.city)) add({ key: KEYS.shrank, args: { city: kind.city, population: kind.population }, city: kind.city });
          break;
        case "OutpostFounded":
          if (who.city(kind.city)) add({ key: KEYS.outpost, args: { city: kind.city }, city: kind.city });
          break;
        case "OutpostLost":
          if (who.city(kind.city) && !this.toldLost(kind.city)) add({ key: KEYS.outpostLost, args: { city: kind.city }, city: kind.city });
          break;
        case "CityLost":
          // Told by the event's wizard: by now the seat may no longer count the city as its own.
          if (kind.wizard === who.wizard && !this.toldLost(kind.city)) add({ key: kind.destroyed ? KEYS.outpostLost : KEYS.cityNeutral, args: { city: kind.city }, city: kind.city });
          break;
        case "UnitDisbanded":
          if (kind.wizard === who.wizard) add({ key: kind.shortfall ? KEYS.unitShort : KEYS.disbanded, args: { unit: kind.unit } });
          break;
        case "EventChosen":
          if (kind.victim === null || kind.victim === who.wizard) {
            const desc = `${kind.event.replace(/[:.]/g, "/")}${EVENT_KEY_SUFFIX.desc}`;
            add({ key: KEYS.event, args: { event: kind.event }, event: kind.event });
            const line = this.list.at(-1);
            if (line && english.has(desc)) line.detail = english.t(desc);
          }
          break;
        case "EventPlace":
          this.strike(kind, who);
          break;
        case "ResearchPickRequired":
          alerts.push({ t: "research", wizard: kind.wizard });
          break;
        case "SpellCastDone":
          if (kind.wizard === who.wizard) add({ key: KEYS.cast, args: { spell: kind.spell } });
          break;
        case "GlobalCast":
          // The seat's own cast has its line already.
          if (kind.wizard !== who.wizard) add({ key: KEYS.global, args: { wizard: kind.wizard, spell: kind.spell } });
          break;
        case "EnchantmentRemoved":
          if (kind.wizard === who.wizard && kind.shortfall) add({ key: KEYS.ended, args: { enchantment: kind.enchantment } });
          break;
        case "HeroLevelUp":
          if (who.unit(kind.unit)) add({ key: KEYS.levelUp, args: { unit: kind.unit, level: Number(kind.level) }, unit: kind.unit });
          break;
        case "CityCaptured":
          add({ key: kind.wizard === who.wizard ? KEYS.captured : KEYS.taken, args: { city: kind.city, wizard: kind.wizard }, city: kind.city });
          break;
        case "SiteLooted":
          if (kind.wizard === who.wizard) add({ key: KEYS.looted, args: { gold: kind.gold, mana: kind.mana, items: kind.items } });
          break;
        case "WarDeclared":
          // A war between two wizards the seat has never met tells it nothing.
          if (kind.by === who.wizard || kind.on === who.wizard || hasWizardName(kind.by) || hasWizardName(kind.on)) add({ key: KEYS.war, args: { by: kind.by, on: kind.on } });
          break;
        case "GameEnded":
          if (kind.wizard === who.wizard) add({ key: kind.victory ? KEYS.gameWon : KEYS.gameLost, args: {} });
          break;
        case "VictoryMagic":
          add({ key: KEYS.victory, args: { wizard: kind.wizard } });
          break;
        case "BattleStarted":
          this.battle = { x: kind.x, y: kind.y };
          break;
        case "BattleEnded":
          if (kind.winner !== null && kind.winner === who.wizard && this.battle) alerts.push({ t: "battle", ...this.battle });
          break;
        default:
          break;
      }
    }
    return alerts;
  }
}
