// The keyboard map of the main screen (UI-04, NFR-06, T-106a): every action has a default key, the
// player's overrides are stored in the settings record, and a rebind keeps every key unique.
// Pure functions: key names in, actions out. The screen listens to the keyboard and calls these.

import data from "./keymap.json";

/** Every action the keyboard reaches on the main screen, in the order the keys screen lists them. */
export const ACTIONS = data.actions as readonly ActionId[];
export type ActionId = keyof typeof data.defaults;

/** The keys, as `keyName` writes them: single characters in lower case, other keys by their `key` value. */
export const DEFAULT_KEYS = data.defaults as Readonly<Record<ActionId, string>>;

/** The actions that only debug games run (NFR-08): the screen sends `Debug` commands for them and ignores them otherwise. */
export const DEBUG_ACTIONS = data.debug as readonly ActionId[];

/** The F1 to F9 actions that open the nine advisors, in menu order (UI-08, T-112). */
export const ADVISOR_ACTIONS = data.advisors as readonly ActionId[];

/** The actions the map performs itself: scrolling, centring and the plane switch. */
export const VIEW_ACTIONS = new Set<ActionId>(data.view as ActionId[]);

/** The screen groups the Controls list shows the hotkeys in, in list order (T-889). */
export type ActionGroup = keyof typeof data.groups;
export const ACTION_GROUPS = Object.keys(data.groups) as readonly ActionGroup[];

/** The actions of one group, in the order `ACTIONS` lists them. */
export function actionsInGroup(group: ActionGroup): ActionId[] {
  const wanted = new Set(data.groups[group] as ActionId[]);
  return ACTIONS.filter((id) => wanted.has(id));
}

/** Every action exactly once across the groups: the Controls list covers the whole keymap (T-889). */
export function groupedActions(): ReadonlyArray<{ group: ActionGroup; actions: ActionId[] }> {
  return ACTION_GROUPS.map((group) => ({ group, actions: actionsInGroup(group) }));
}

/** Keys that only modify another key: pressing one alone never rebinds. */
export const MODIFIER_KEYS: readonly string[] = data.modifiers;

/** The player's changes to the defaults: action to key. Stored in the settings record. */
export type KeyOverrides = Partial<Record<ActionId, string>>;
export type Keymap = Readonly<Record<ActionId, string>>;

/** The keymap with the overrides applied; an override naming no action or no key is ignored. */
export function buildKeymap(overrides: Readonly<Record<string, string>> = {}): Keymap {
  const map: Record<ActionId, string> = { ...DEFAULT_KEYS };
  for (const id of ACTIONS) {
    const key = overrides[id];
    if (typeof key === "string" && key !== "") map[id] = key;
  }
  return map;
}

/** The overrides that make `map` out of the defaults. */
export function overridesOf(map: Keymap): KeyOverrides {
  const out: KeyOverrides = {};
  for (const id of ACTIONS) if (map[id] !== DEFAULT_KEYS[id]) out[id] = map[id];
  return out;
}

/** The subset of a keyboard event the map reads. */
export interface KeyInput {
  key: string;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
}

/** The name of a key press: `n`, `Space`, `F10`, `Alt+g`. Shift is not part of the name (a capital is the same key). */
export function keyName(input: KeyInput): string {
  const base = input.key === " " ? data.names.space : input.key.length === 1 ? input.key.toLowerCase() : input.key;
  return `${input.ctrlKey ? data.names.ctrl : ""}${input.altKey ? data.names.alt : ""}${input.metaKey ? data.names.meta : ""}${base}`;
}

const MODERN_ALIAS_TOKENS: Readonly<Record<string, ActionId>> = {
  w: "scrollUp",
  a: "scrollLeft",
  s: "scrollDown",
  d: "scrollRight",
  n: "nextUnit",
};

/** The action a key press runs, if the map binds it (falling back to modern WASD/N aliases if unbound). */
export function actionFor(map: Keymap, input: KeyInput): ActionId | undefined {
  const name = keyName(input);
  const direct = ACTIONS.find((id) => map[id] === name);
  if (direct) return direct;
  return MODERN_ALIAS_TOKENS[name];
}

const KEY_LABELS = data.labels as Readonly<Record<string, string>>;

/** The label of a key for a button: `B`, `Space`, `F10`, `←`, `PgUp`. */
export function keyLabel(key: string): string {
  if (KEY_LABELS[key]) return KEY_LABELS[key];
  return key.length === 1 ? key.toUpperCase() : key.replace(/\+(.)$/, (_, c: string) => `+${c.toUpperCase()}`);
}

/**
 * Binds `action` to `key`. A key is one action's only: the action that held it takes the key
 * `action` leaves, so a rebind never loses a binding.
 */
export function rebind(map: Keymap, action: ActionId, key: string): Keymap {
  if (key === "") return map;
  const next: Record<ActionId, string> = { ...map };
  const holder = ACTIONS.find((id) => id !== action && next[id] === key);
  if (holder) next[holder] = next[action];
  next[action] = key;
  return next;
}

/** Whether the key press belongs to a text field: the map ignores it there. */
export function typingTarget(target: { tagName?: string; isContentEditable?: boolean } | null): boolean {
  const tag = target?.tagName?.toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable === true;
}
