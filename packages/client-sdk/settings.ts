// The client settings (T-115, SYS-02, SYS-05): the 19 toggles, the last new-game options and the
// sound setup, kept as one `MAGIC.SET` record in IndexedDB. Defaults come from
// `settings-defaults.json`. The Hall of Fame (T-115a) is a later field of the same record; unknown
// fields are carried through a read and write unchanged. No rule logic here: a toggle that is a
// game rule goes to the core as a `SetOption` command (`ruleOptionCommands`).
import defaults from "./settings-defaults.json";
import { builders } from "./commands";
import type { Command } from "./generated/Command";

export type ToggleId = keyof typeof defaults.toggles;
export type GroupId = (typeof defaults.groups)[number]["id"];

export interface NewGameOptions {
  intro: boolean;
  /** A difficulty record ID (the new-game screen lists them). */
  difficulty: string;
  opponents: number;
  magic: string;
  land: string;
}

/** Display accessibility (LP-08, T-115b): UI scale and text size in percent, and the banner palette. */
export interface DisplaySettings {
  /** The whole UI's scale, percent of normal (the page zoom). */
  scale: number;
  /** The text size, percent of normal (the root font size; sizes are in rem). */
  text: number;
  /** `standard` banner colours from the content, or `safe`: a colour-blind-safe palette. */
  palette: "standard" | "safe";
  /** The detail of the 3D models and land: `auto` is high on a real graphics card with a mouse, else low. */
  models: "auto" | "very-high" | "high" | "low";
}

export const DISPLAY_LIMITS = { min: 50, max: 200, step: 10 } as const;
export const PALETTES: ReadonlyArray<DisplaySettings["palette"]> = ["standard", "safe"];
export const MODEL_DETAILS: ReadonlyArray<DisplaySettings["models"]> = ["auto", "very-high", "high", "low"];

export interface Settings {
  toggles: Record<ToggleId, boolean>;
  newGame: NewGameOptions;
  /** Sound setup (volumes, 0 to 100). `master` scales the effects and music channels (T-889). */
  sound: { master: number; effects: number; music: number };
  /** The player's key bindings that differ from the defaults (UI-04, T-106a): action ID to key name. */
  keymap: Record<string, string>;
  /** UI scale, text size and banner palette (LP-08, T-115b). */
  display: DisplaySettings;
  /** The UI language, an id of a locale the build ships (`en` until one is chosen, T-834b). */
  locale: string;
  /** Pinned favourite spell IDs for quick casting in the spellbook (T-886, LP-18). */
  favouriteSpells: string[];
}

/** The four SYS-02 groups, in screen order, each with its toggles in order. */
export const toggleGroups: ReadonlyArray<{ id: GroupId; toggles: ToggleId[] }> = defaults.groups as never;

export function defaultSettings(): Settings {
  return {
    toggles: { ...defaults.toggles },
    newGame: { ...defaults.newGame },
    sound: { master: 100, effects: 100, music: 100 },
    keymap: {},
    display: { scale: 100, text: 100, palette: "standard", models: "auto" },
    locale: "en",
    favouriteSpells: [],
  };
}

/** The SYS-05 defaults as a constant (T-889): the reset button and the tests compare against this. */
export const DEFAULT_SETTINGS: Settings = defaultSettings();

/** Reads a stored record, filling anything missing or of the wrong type from the defaults. */
export function normalizeSettings(raw: unknown): Settings {
  const out = defaultSettings();
  if (typeof raw !== "object" || raw === null) return out;
  const r = raw as Record<string, unknown>;
  const toggles = (r.toggles ?? {}) as Record<string, unknown>;
  for (const id of Object.keys(out.toggles) as ToggleId[]) {
    if (typeof toggles[id] === "boolean") out.toggles[id] = toggles[id];
  }
  const ng = (r.newGame ?? {}) as Record<string, unknown>;
  if (typeof ng.intro === "boolean") out.newGame.intro = ng.intro;
  if (typeof ng.opponents === "number" && Number.isInteger(ng.opponents)) out.newGame.opponents = ng.opponents;
  if (typeof ng.difficulty === "string") out.newGame.difficulty = ng.difficulty;
  if (typeof ng.magic === "string") out.newGame.magic = ng.magic;
  if (typeof ng.land === "string") out.newGame.land = ng.land;
  const snd = (r.sound ?? {}) as Record<string, unknown>;
  for (const k of ["master", "effects", "music"] as const) {
    if (typeof snd[k] === "number" && snd[k] >= 0 && snd[k] <= 100) out.sound[k] = snd[k];
  }
  if (typeof r.keymap === "object" && r.keymap !== null) {
    for (const [action, key] of Object.entries(r.keymap)) {
      if (typeof key === "string" && key !== "") out.keymap[action] = key;
    }
  }
  const d = (r.display ?? {}) as Record<string, unknown>;
  for (const k of ["scale", "text"] as const) {
    if (typeof d[k] === "number" && Number.isInteger(d[k]) && d[k] >= DISPLAY_LIMITS.min && d[k] <= DISPLAY_LIMITS.max) out.display[k] = d[k];
  }
  if (PALETTES.includes(d.palette as DisplaySettings["palette"])) out.display.palette = d.palette as DisplaySettings["palette"];
  if (MODEL_DETAILS.includes(d.models as DisplaySettings["models"])) out.display.models = d.models as DisplaySettings["models"];
  if (typeof r.locale === "string" && r.locale !== "") out.locale = r.locale;
  if (Array.isArray(r.favouriteSpells)) {
    const seen = new Set<string>();
    for (const s of r.favouriteSpells) {
      if (typeof s === "string" && s !== "" && !seen.has(s)) {
        seen.add(s);
        out.favouriteSpells.push(s);
      }
    }
  }
  return out;
}

/** The `SetOption` commands for the toggles that are game rules (their option names are in the defaults file). */
export function ruleOptionCommands(settings: Settings, wizard: number): Command[] {
  const names = defaults.ruleOptions as Record<string, string>;
  return Object.entries(names).map(([toggle, option]) =>
    builders.SetOption({ wizard, option, value: { Bool: settings.toggles[toggle as ToggleId] } }),
  );
}

/** Where the record lives: one value under one key. IndexedDB in the page, a map in tests. */
export interface RecordBackend {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
}

export interface SettingsStore {
  /** The stored settings; the defaults when there are none (AT-SYS-03). */
  load(): Promise<Settings>;
  /** Writes the record (the OK button; Esc does not call this, SYS-02). */
  save(settings: Settings): Promise<void>;
}

export const RECORD_KEY = "MAGIC.SET";

export function settingsStore(backend: RecordBackend): SettingsStore {
  return {
    load: async () => normalizeSettings(await backend.get(RECORD_KEY)),
    save: async (settings) => {
      const old = await backend.get(RECORD_KEY);
      const extra = typeof old === "object" && old !== null ? (old as Record<string, unknown>) : {};
      await backend.put(RECORD_KEY, { ...extra, ...settings });
    },
  };
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Opens the IndexedDB backend. `factory` is `indexedDB` in the page and a fake in tests. */
export async function openSettingsBackend(factory: IDBFactory = indexedDB): Promise<RecordBackend> {
  const open = factory.open("mysteries-settings", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("kv");
  const db = await request(open);
  const run = <T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>) =>
    request(op(db.transaction("kv", mode).objectStore("kv")));
  return {
    get: (key) => run("readonly", (s) => s.get(key)),
    put: async (key, value) => void (await run("readwrite", (s) => s.put(value, key))),
  };
}
