// The Hall of Fame (T-115a, WIN-06, SYS-05): the 10 best finished games, kept as the `hallOfFame`
// field of the MAGIC.SET record. Each entry is written from the human wizard's `GameEnded` at game
// end (`score` and `percent` from the score rule, WIN-05). Debug games are never recorded: the
// caller only tracks games it started without debug. Pure list rules here; no rule maths.
import { RECORD_KEY, type RecordBackend } from "./settings";

export interface HallEntry {
  /** The wizard's name, as the player chose it (text, translated when it was chosen). */
  name: string;
  /** The race's display name. */
  race: string;
  /** The final score (WIN-05). */
  score: number;
  /** The score as a percentage of the scale (SYS-08: of 8,000). */
  percent: number;
  /** The turn the game ended in, its difficulty (0 the easiest) and the day (ISO); entries from before UX-25 lack them. */
  turns?: number;
  difficulty?: number;
  date?: string;
}

/** How many entries the Hall keeps (WIN-06, SYS-05). */
export const HALL_SIZE = 10;

/** The field of the MAGIC.SET record that holds the entries. */
export const HALL_FIELD = "hallOfFame";

/**
 * Adds an entry and keeps the best `HALL_SIZE`, highest score first. A tie keeps the older entry
 * first, so a new game with the same score sits below the earlier one. Returns a new list.
 */
export function addHallEntry(entries: readonly HallEntry[], entry: HallEntry): HallEntry[] {
  const merged = [...entries, entry];
  // Array.prototype.sort is stable, so equal scores keep their order of arrival.
  return sortBest(merged);
}

/** Reads a stored list, dropping any entry of the wrong shape and keeping only the best `HALL_SIZE`. */
export function normalizeHall(raw: unknown): HallEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: HallEntry[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const e = item as Record<string, unknown>;
    if (typeof e.name !== "string" || typeof e.race !== "string") continue;
    if (typeof e.score !== "number" || !Number.isFinite(e.score)) continue;
    if (typeof e.percent !== "number" || !Number.isFinite(e.percent)) continue;
    entries.push({
      name: e.name,
      race: e.race,
      score: e.score,
      percent: e.percent,
      ...(typeof e.turns === "number" ? { turns: e.turns } : {}),
      ...(typeof e.difficulty === "number" ? { difficulty: e.difficulty } : {}),
      ...(typeof e.date === "string" ? { date: e.date } : {}),
    });
  }
  return sortBest(entries);
}

function sortBest(entries: HallEntry[]): HallEntry[] {
  return [...entries].sort((a, b) => b.score - a.score).slice(0, HALL_SIZE);
}

export interface HallStore {
  /** The stored entries, best first. */
  load(): Promise<HallEntry[]>;
  /** Adds one finished game and returns the list as stored. */
  add(entry: HallEntry): Promise<HallEntry[]>;
}

/**
 * The Hall of Fame in the MAGIC.SET record. The field is read and written beside the settings:
 * the settings save keeps unknown fields, and so does this write.
 */
export function hallStore(backend: RecordBackend): HallStore {
  return {
    load: async () => normalizeHall(recordOf(await backend.get(RECORD_KEY))[HALL_FIELD]),
    add: async (entry) => {
      const record = recordOf(await backend.get(RECORD_KEY));
      const entries = addHallEntry(normalizeHall(record[HALL_FIELD]), entry);
      await backend.put(RECORD_KEY, { ...record, [HALL_FIELD]: entries });
      return entries;
    },
  };
}

function recordOf(raw: unknown): Record<string, unknown> {
  return typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
}
