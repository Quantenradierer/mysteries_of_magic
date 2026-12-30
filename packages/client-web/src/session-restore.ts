import { Route } from "./router";
import { TopScreen, type NewGameOptions, type SetupChoice, type WizardChoice, type WizardScreenState } from "ui";

const STORAGE_KEY_PREFIX = "mysteries:session-restore:v1";
const VALID_ROUTES = new Set<string>(Object.values(Route));
export const SETUP_STEP_TOKENS = ["new-game", "wizard", "setup-choices", "summary"] as const;
const VALID_SETUP_STEPS = new Set<string>(SETUP_STEP_TOKENS);

export type SetupStepName = "new-game" | "wizard" | "setup-choices" | "summary";

export interface RestoredSessionState {
  v: 1;
  route: Route;
  setupStep?: SetupStepName;
  newGameOptions?: NewGameOptions;
  wizardState?: WizardScreenState;
  wizardChoice?: WizardChoice;
  setupChoice?: SetupChoice;
  /** The screen or panel that was open over the map, by name: the numbers behind the names may change between versions. */
  playingScreen?: PlayingScreenName;
}

/** The news is a panel, not a screen of the top bar; it is remembered like one. */
const PANEL_TOKENS = ["News"] as const;
export const [NEWS_TOKEN] = PANEL_TOKENS;
export type PlayingScreenName = keyof typeof TopScreen | typeof NEWS_TOKEN;

/** The stored name of an open top screen; `undefined` when none is open. */
export function playingScreenName(open: TopScreen | undefined): PlayingScreenName | undefined {
  return (Object.keys(TopScreen) as (keyof typeof TopScreen)[]).find((name) => TopScreen[name] === open);
}

const isPlayingScreen = (value: unknown): value is PlayingScreenName => typeof value === "string" && (value === NEWS_TOKEN || Object.hasOwn(TopScreen, value));

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function defaultStorage(): StorageLike | undefined {
  try {
    if (typeof window !== "undefined" && window.sessionStorage) return window.sessionStorage;
  } catch {
    // Ignore storage unavailability (e.g. sandboxed iframe or disabled storage).
  }
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Validates and parses a stored session-restore payload; returns `undefined` if empty or corrupted. */
export function parseRestoredSession(raw: string | null | undefined): RestoredSessionState | undefined {
  if (!raw) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.v !== 1) return undefined;
    if (typeof parsed.route !== "string" || !VALID_ROUTES.has(parsed.route)) return undefined;
    const state: RestoredSessionState = { v: 1, route: parsed.route as Route };
    if (typeof parsed.setupStep === "string") {
      if (!VALID_SETUP_STEPS.has(parsed.setupStep)) return undefined;
      state.setupStep = parsed.setupStep as SetupStepName;
    }
    if (isRecord(parsed.newGameOptions)) state.newGameOptions = parsed.newGameOptions as unknown as NewGameOptions;
    if (isRecord(parsed.wizardState)) state.wizardState = parsed.wizardState as unknown as WizardScreenState;
    if (isRecord(parsed.wizardChoice)) state.wizardChoice = parsed.wizardChoice as unknown as WizardChoice;
    if (isRecord(parsed.setupChoice)) state.setupChoice = parsed.setupChoice as unknown as SetupChoice;
    // A screen this version does not have (the old Info window, a number of an older version) opens nothing.
    if (isPlayingScreen(parsed.playingScreen)) state.playingScreen = parsed.playingScreen;
    return state;
  } catch {
    return undefined;
  }
}

/** Reads the persisted UI session state from `sessionStorage`, returning `undefined` on missing/corrupt data. */
export function readRestoredSession(storage: Pick<Storage, "getItem"> | undefined = defaultStorage()): RestoredSessionState | undefined {
  if (!storage) return undefined;
  try {
    return parseRestoredSession(storage.getItem(STORAGE_KEY_PREFIX));
  } catch {
    return undefined;
  }
}

/** Persists the current UI session state into `sessionStorage`, ignoring storage errors. */
export function writeRestoredSession(state: RestoredSessionState, storage: Pick<Storage, "setItem"> | undefined = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY_PREFIX, JSON.stringify(state));
  } catch {
    // Ignore quota or security errors.
  }
}

/** Merges `patch` into the persisted UI session state and writes it back. */
export function patchRestoredSession(
  patch: Partial<Omit<RestoredSessionState, "v">>,
  storage: Pick<Storage, "getItem" | "setItem"> | undefined = defaultStorage(),
): RestoredSessionState {
  const current = readRestoredSession(storage) ?? { v: 1, route: Route.MainMenu };
  const next: RestoredSessionState = { ...current, ...patch, v: 1 };
  writeRestoredSession(next, storage);
  return next;
}

/** Clears any persisted UI session state. */
export function clearRestoredSession(storage: Pick<Storage, "removeItem"> | undefined = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_KEY_PREFIX);
  } catch {
    // Ignore storage errors.
  }
}
