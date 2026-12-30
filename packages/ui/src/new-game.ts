// New-game options (T-105; SET-02 to SET-05, NFR-01). Every list comes from the setup content (the
// difficulty records, the land and magic rule constants, the map and wizard limits); nothing here
// names a difficulty, land or magic level. Pure: no React, no core.

/** The game modes the new-game screen offers (NFR-01), as numeric tags for the string lint. */
export const GameMode = { Single: 0, Hotseat: 1, Online: 2, AiVsAi: 3 } as const;
export type GameMode = (typeof GameMode)[keyof typeof GameMode];

/** One content choice: its ID and the catalogue key of its name. */
export interface Choice {
  id: string;
  nameKey: string;
}

/** One mod shown in the new-game mod selector. */
export interface ModChoice {
  id: string;
  label: string;
  enabled: boolean;
}

/** The setup content the screen reads. Lists keep their content order; the middle entry is the default. */
export interface NewGameLists {
  /** Difficulties, easiest first, with their starting gold (SET-02). */
  difficulties: (Choice & { gold: number })[];
  /** Land sizes with their land share in percent (SET-04). */
  lands: (Choice & { pct: number })[];
  /** Magic strengths with their node power in percent (SET-05). */
  magics: (Choice & { pct: number })[];
  /** Wizards in the game, the human included (AT-NFR-01: 2 to 14). */
  wizards: { min: number; max: number };
  /** Map size limits and the preselected size (AT-NFR-01: up to 240 × 160, default 60 × 40). */
  map: { maxWidth: number; maxHeight: number; defaultWidth: number; defaultHeight: number };
}

/** The game rules chosen for this game (UX-22): they belong to the game, not to the player's preferences. */
export interface GameRules {
  /** Whether a conquering army may raze a city. */
  raze: boolean;
  /** Whether random events happen. */
  randomEvents: boolean;
  /** Whether battles are always resolved by the computer. */
  strategic: boolean;
  /** Whether unexplored terrain is hidden by fog of war. */
  fogOfWar: boolean;
}

/** The rules a new game starts with. */
export const DEFAULT_RULES: GameRules = { raze: true, randomEvents: true, strategic: false, fogOfWar: true };

/** What the player picked. `wizards` counts every wizard, the human included. */
export interface NewGameOptions {
  mode: GameMode;
  difficulty: string;
  wizards: number;
  land: string;
  magic: string;
  width: number;
  height: number;
  /** Hotseat only: the seats (0-based) that play themselves, set to auto (T-048c1). */
  autoSeats: number[];
  /** Hotseat only (T-196b, SET-03): human wizard count; AI is capped at `max - humans`. */
  humans?: number;
  /** Hotseat only (T-196b, SET-03): AI opponent count; `humans + ai <= max` (14). */
  ai?: number;
  /** The game rules (UX-22); absent means the defaults. */
  rules?: GameRules;
}

/** The middle entry of a content list: the default choice (no record carries a default flag). */
function middle<T extends Choice>(list: T[]): string {
  return list[Math.floor(list.length / 2)]?.id ?? "";
}

/** The preselected options: single player, middle choices from each list, the default map size. */
export function defaultOptions(lists: NewGameLists): NewGameOptions {
  return {
    mode: GameMode.Single,
    difficulty: middle(lists.difficulties),
    wizards: lists.wizards.min,
    land: middle(lists.lands),
    magic: middle(lists.magics),
    width: lists.map.defaultWidth,
    height: lists.map.defaultHeight,
    autoSeats: [],
  };
}

/** Keeps a typed number inside `[min, max]`; a value that is not a number keeps `min`. */
export function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

/** The most AI opponents allowed alongside `humans` human wizards (T-196b, SET-03: 14 minus humans). */
export function maxAiOpponents(lists: Pick<NewGameLists, "wizards">, humans: number): number {
  if (!Number.isFinite(humans)) return Math.max(0, lists.wizards.max - 1);
  return Math.max(0, lists.wizards.max - Math.max(1, Math.trunc(humans)));
}

/** Whether a hotseat `(humans, ai)` split keeps at least one human and total wizards within `[min, max]`. */
export function hotseatCountsValid(lists: Pick<NewGameLists, "wizards">, humans: number, ai: number): boolean {
  if (!Number.isInteger(humans) || !Number.isInteger(ai)) return false;
  if (humans < 1 || ai < 0) return false;
  const total = humans + ai;
  return total >= lists.wizards.min && total <= lists.wizards.max;
}

/** Minimum custom map size: 60 × 40 for standard worlds, or 1 × 1 if a test fixture uses a smaller default. */
export function minMapSize(lists: NewGameLists): { minWidth: number; minHeight: number } {
  return {
    minWidth: lists.map.defaultWidth > 0 ? Math.min(60, lists.map.defaultWidth) : 1,
    minHeight: lists.map.defaultHeight > 0 ? Math.min(40, lists.map.defaultHeight) : 1,
  };
}

/** Whether every choice names a listed entry and every number is in range. */
export function optionsValid(lists: NewGameLists, o: NewGameOptions): boolean {
  const { minWidth, minHeight } = minMapSize(lists);
  const listed = (list: Choice[], id: string) => list.some((c) => c.id === id);
  const hotseatOk =
    o.mode !== GameMode.Hotseat ||
    (o.humans === undefined && o.ai === undefined
      ? hotseatCountsValid(lists, o.wizards - o.autoSeats.length, o.autoSeats.length)
      : hotseatCountsValid(lists, o.humans ?? o.wizards - o.autoSeats.length, o.ai ?? o.autoSeats.length) &&
        (o.humans ?? o.wizards - o.autoSeats.length) + (o.ai ?? o.autoSeats.length) === o.wizards);
  return (
    (o.mode === GameMode.Single || o.mode === GameMode.Hotseat || o.mode === GameMode.Online || o.mode === GameMode.AiVsAi) &&
    listed(lists.difficulties, o.difficulty) &&
    listed(lists.lands, o.land) &&
    listed(lists.magics, o.magic) &&
    o.wizards >= lists.wizards.min &&
    o.wizards <= lists.wizards.max &&
    o.width >= minWidth &&
    o.width <= lists.map.maxWidth &&
    o.height >= minHeight &&
    o.height <= lists.map.maxHeight &&
    autoSeatsValid(o) &&
    hotseatOk
  );
}

/** Auto seats are distinct seats of the game, and at least one seat stays a human. */
function autoSeatsValid(o: NewGameOptions): boolean {
  const distinct = new Set(o.autoSeats).size === o.autoSeats.length;
  return distinct && o.autoSeats.every((s) => Number.isInteger(s) && s >= 0 && s < o.wizards) && o.autoSeats.length < o.wizards;
}
