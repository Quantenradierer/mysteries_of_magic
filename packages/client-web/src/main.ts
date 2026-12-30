// Main thread: never calls WASM directly; it talks to the core Worker through CoreClient (architecture §1).
import "./ui.css";
import "./cities-units.css";
import "./town.css";
import "./structure.css";
import "./screens.css";
import "./skin";
import { CONTINUE_SLOT, CoreClient, hallStore, openSettingsBackend, readSavedWizards, SaveError, SaveStore, settingsStore, submitBugReport, BugReportMode, type Command, type CoreSetup, type RecordBackend, type SavedWizard, type SessionReply } from "client-sdk";
import { detectLocale, english, getLocale, labelText, setLocale, subscribeLocale } from "i18n";
import session from "../../../fixtures/save-replay.json";
import online from "../../../fixtures/online-replay.json";
import setupContent from "../../../data/core-content/content/setup.json";
import wizardContent from "../../../data/core-content/content/wizards.json";
import coreManifest from "../../../data/core-content/mod.json";
import { choiceFace, choicePortrait, choiceWizardTraits, ensureWizardName, forgetWizardNames, GameMode, hasWizardName, namedWizards, installFocusTrap, mountGameMenu, mountMainMenu, mountNewGame, mountSetupChoices, mountSummary, mountWizardScreen, summaryRows, rememberWizardBanner, rememberWizardCandidates, rememberWizardName, rememberWizardPortrait, TopScreen, wizardRace, rememberWizardRace, wizardTraitFlags, wizardLabel, type NewGameOptions, type SetupChoice, type WizardChoice, type WizardScreenState } from "ui";
import { runAiDemo, type AiDemoOptions, type AiDemoReport } from "./ai-demo";
import { mountDemo } from "./demo";
import { runRenderBench, type RenderBenchOptions, type RenderBenchReport } from "./render-bench";
import { renderHallList, trackGameEnd } from "./hall";
import { mountJoin } from "./join";
import { workerChecker } from "./mods/checker";
import { coreSource } from "./mods/base-source";
import { ensureBuiltinMods, modChoices } from "./mods/builtin";
import { ModsController } from "./mods/mods";
import { ensureBundles } from "./mods/online";
import { showMissingMods } from "./mods/missing-dialog";
import { warnIfWasmStale } from "./stale-wasm";
import { HotseatSlot } from "./hotseat-start";
import { seatBanners, seatBannersPicked, type SeatHud } from "./hotseat-hud";
import { humanSeats, takenBy, withSeatSetups, type SeatSetup } from "./hotseat-seats";
import type { SessionController } from "./session-controller";
import { newGameLists, quickStartSetup, setupChoiceLists, setupPicks, startRequest, wizardLists, type ContentRow, type SetupChoiceRow, type SetupRow, type WizardRow } from "./new-game-lists";
import { newsOf, storeNews } from "./news-store";
import { mountLobbyPage, resolveServerUrl, type LobbyHandle } from "./lobby";
import { mountRouter, Route } from "./router";
import { startAudio } from "./audio-wiring";
import { mountStartScreen } from "./start-screen";
import "./chrome-harmony.css";
import "./battle.css";
import { mountSettingsPage } from "./settings-page";
import { applyRules, rulesFromSettings, seedFromSettings, sendRuleOptions, storedFromOptions, withSettings } from "./settings-start";
import { turnOpenedBy } from "./autosave";
import { NEWS_TOKEN, patchRestoredSession, playingScreenName, readRestoredSession, SETUP_STEP_TOKENS, type SetupStepName } from "./session-restore";
import { setModelDetail } from "renderer";
import { CLIENT_VERSION } from "./version";

if (typeof window !== "undefined") {
  window.addEventListener("error", (event) => {
    console.error(`[mysteries-client ${CLIENT_VERSION}] Uncaught error:`, event.error ?? event.message);
  });
  window.addEventListener("unhandledrejection", (event) => {
    console.error(`[mysteries-client ${CLIENT_VERSION}] Unhandled rejection:`, event.reason);
  });
}

let restoringSession = false;

// Every visible string comes from the active locale catalogue (T-042b): markup names its key in data-i18n.
setLocale(detectLocale());
const fillText = (root: ParentNode): void => {
  // Screen readers and hyphenation follow the page's language.
  document.documentElement.lang = getLocale().id;
  root.querySelectorAll<HTMLElement>("[data-i18n]").forEach((el) => {
    el.textContent = english.t(el.dataset.i18n ?? "");
  });
};
fillText(document);
subscribeLocale(() => fillText(document));
// The shell (T-827): one route on screen at a time; modal windows keep focus and give it back (LP-08).
const router = mountRouter(document.getElementById("app")!);
installFocusTrap(document);
// `?dev=replays` is the developer harness: the golden replays and the map demo run on the page as before.
const devReplays = new URLSearchParams(location.search).get("dev") === "replays";
const home = devReplays ? Route.Dev : Route.MainMenu;
document.body.dataset.dev = String(devReplays);
if (devReplays) {
  const dev = document.querySelector<HTMLElement>('[data-screen="dev"]')!;
  dev.append((document.getElementById("dev-replays") as HTMLTemplateElement).content.cloneNode(true));
  fillText(dev);
  router.go(Route.Dev);
}
// The online join form (T-046) talks to mysteries-server directly; it needs no core Worker.
// A game with mods: the bundles its lock names are fetched before the join (T-122).
const connectSeat = mountJoin(
  (url, game) => ensureBundles(modsController, url, game, fetch, (missing) => showMissingMods(document.getElementById("dialogs")!, missing)),
  {
    leave: () => router.go(Route.Lobby),
    settings: () => openSettings(),
  },
);
void warnIfWasmStale();
let lobbyActive = router.current() === Route.Lobby;
let lobbyHandle: LobbyHandle | undefined;
void mountLobbyPage(document.getElementById("lobby")!, connectSeat, () => router.go(home), undefined, { active: lobbyActive }).then((handle) => {
  lobbyHandle = handle;
  handle.setActive(lobbyActive);
});

// The save store (T-054a) runs on its own Worker; `window.mystStorage` is its hook for `e2e/save-store.spec.ts`.
const store = new SaveStore(new Worker(new URL("./save.worker.ts", import.meta.url), { type: "module" }));
(window as unknown as { mystStorage: SaveStore }).mystStorage = store;
// T-832: ask the browser for persistent storage so OPFS saves are not evicted under pressure.
void store.persist();

// The replay harness's elements exist only on the dev route.
const devEl = (el: HTMLElement | null): HTMLElement => el ?? document.createElement("span");
const out = devEl(document.getElementById("out"));
const status = devEl(document.getElementById("status"));
const saveOut = devEl(document.getElementById("save-out"));
const saveStatus = devEl(document.getElementById("save-status"));
const explainOut = devEl(document.getElementById("explain"));
const onlineOut = devEl(document.getElementById("online-out"));
const onlineStatus = devEl(document.getElementById("online-status"));
const mapHint = document.getElementById("map-hint")!;
const worker = new Worker(new URL("./core.worker.ts", import.meta.url), { type: "module" });
const core = new CoreClient(worker);
// The demo screen (T-043 – T-045): the map, the unit and city panels and the battle. The battle
// replaces the map while it is on: its canvas and its panel have their own hosts.
// Set once the settings page exists: the first presentation draw runs inside mountDemo, before it.
let settingsRef: ReturnType<typeof mountSettingsPage> | undefined;
let continueSaveInFlight: Promise<void> | undefined;
// The names travel in the save itself (B-20), the player's own wizard first.
const savedNames = (): SavedWizard[] => namedWizards(demo.handle()?.wizard() ?? startedWizard);
// The wizard of a game just started, before the map is up.
let startedWizard: number | undefined;
const saveContinue = (): Promise<void> => {
  if (continueSaveInFlight) return continueSaveInFlight;
  const run = (async () => {
    const bytes = await core.saveCompact(english.t("ui/game/save-title"), new Date().toISOString(), savedNames());
    await store.write(CONTINUE_SLOT, bytes);
  })().finally(() => {
    continueSaveInFlight = undefined;
  });
  continueSaveInFlight = run;
  return run;
};

const demo = mountDemo(
  core,
  // The map demo is a debug game; a game the player starts never is (start.rs), so its screen has no debug keys.
  devReplays
    ? { seed: session.seed, width: session.width, height: session.height, debug: session.debug, controllers: session.controllers as CoreSetup["controllers"] }
    : { seed: "1", width: 60, height: 40, debug: false, controllers: [] },
  {
    map: document.getElementById("map")!,
    battleField: document.getElementById("battle-field")!,
    battlePanel: document.getElementById("battle-panel")!,
    screen: document.getElementById("screen")!,
    city: document.getElementById("city")!,
    help: document.getElementById("help")!,
    unitWindow: document.getElementById("unit-window")!,
    magic: document.getElementById("magic")!,
    spells: document.getElementById("spells")!,
    armies: document.getElementById("armies")!,
    cities: document.getElementById("cities")!,
    dialogs: document.getElementById("dialogs")!,
    wizards: document.getElementById("wizards")!,
    atlas: document.getElementById("atlas")!,
    surveyor: document.getElementById("surveyor")!,
    treasury: document.getElementById("treasury")!,
    diplomacy: document.getElementById("diplomacy")!,
    presentation: document.getElementById("presentation")!,
    accessList: document.getElementById("access-list")!,
  },
  mapHint,
  undefined,
  {
    // The top bar's Game entry opens the Game menu; F10 writes the Continue save (T-106, UI-04).
    onGame: () => void gameMenu.open(),
    onGameClose: () => gameMenu.close(),
    onReportBug: () => void gameMenu.openReportBug(),
    onSave: async () => {
      await saveContinue();
      await gameMenu.refresh();
    },
    onKeys: (overrides) => void settingsPage.setKeymap(overrides),
    summary: () => settingsRef?.current().toggles.end_of_turn_summary ?? true,
    toggles: () => settingsRef?.current().toggles,
    palette: () => settingsRef?.current().display.palette,
    onHallOfFame: () => void openHall(),
    onNewGame: () => {
      endHotseat();
      demo.leave();
      showNotice("");
      showScreen(false);
    },
    favouriteSpells: () => settingsRef?.current().favouriteSpells ?? [],
    onFavouriteSpells: (spells) => void settingsPage.setFavouriteSpells(spells),
    onTopScreen: (open) => {
      if (!restoringSession && !devReplays && router.current() === Route.Playing) {
        patchRestoredSession({ playingScreen: playingScreenName(open) });
      }
    },
    onNews: (open) => {
      if (!restoringSession && !devReplays && router.current() === Route.Playing) patchRestoredSession({ playingScreen: open ? NEWS_TOKEN : undefined });
    },
  },
);
// The news stays beside the save, under the hash of the game it belongs to (B-11).
const writeSave = store.write.bind(store);
store.write = async (slot, bytes) => {
  const entry = await writeSave(slot, bytes);
  storeNews(await core.hash(), demo.log.stored());
  return entry;
};
// The Game menu's save and load dialog (T-054b): saves the core's game to a slot, loads a slot back
// into the core and redraws the map.
const gameMenu = mountGameMenu(document.getElementById("game-menu")!, {
  slots: () => store.list(),
    save: async (slot, title) => {
      const bytes = await core.saveCompact(title ?? english.t("ui/game/save-title"), new Date().toISOString(), savedNames());
      await store.write(slot, bytes);
    },
  load: async (slot) => {
    const bytes = await store.read(slot);
    if (bytes === null) throw new SaveError({ kind: "slot-empty", slot });
    endHotseat();
    // Read first: the bytes move to the Worker with the load.
    const wizards = readSavedWizards(bytes);
    const missing = await loadWithMods(bytes);
    if (missing.length > 0) {
      await showMissingMods(document.getElementById("dialogs")!, missing);
    }
    await restoreWizardNames(slot, wizards);
    await showLiveGame();
  },
  remove: async (slot) => {
    await store.remove(slot);
  },
  export: async (slot) => {
    const blob = await store.exportSave(slot);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `save${slot}.myst`;
    a.click();
    URL.revokeObjectURL(url);
  },
  import: async (slot, file) => {
    await store.importSave(file, slot);
  },
  settings: () => openSettings(),
  reportBug: async (description) => {
    const state = await core.saveCompact(
      english.t("ui/game/save-title"),
      new Date().toISOString(),
      savedNames(),
    );
    return submitBugReport(resolveServerUrl(), {
      description,
      state,
      metadata: {
        mode: BugReportMode.local,
        clientVersion: CLIENT_VERSION,
        userAgent: typeof navigator !== "undefined" ? navigator.userAgent : undefined,
      },
    });
  },
  onClose: () => demo.screen.setOpen(undefined),
  quit: () => {
    endHotseat();
    demo.leave();
    showNotice("");
    router.go(home);
    void menu.refresh();
  },
});
// The main menu (T-105, SET-01) and the new-game options screen (SET-02 to SET-05). Both read their
// lists from the setup content. Starting a game from the options is not wired to the core yet, and
// Hall of Fame lists the stored entries (T-115a); Quit shows a farewell; online starts from the join page.
const notice = document.getElementById("menu-notice")!;
const menuHost = document.getElementById("main-menu")!;
const newGameHost = document.getElementById("new-game")!;
const showNotice = (text: string): void => {
  notice.textContent = text;
};
const settingsHost = document.getElementById("settings")!;
// Settings returns to where it was opened from (B-02): a running game stays running; from the start
// screen (or anywhere else) it goes back to the start screen.
let settingsFrom: Route | undefined;
function openSettings(): void {
  settingsFrom = router.current();
  router.go(Route.Settings);
  settingsPage.open();
}
function closeSettings(): void {
  const from = settingsFrom;
  settingsFrom = undefined;
  if (from === Route.Playing || from === Route.Lobby) router.go(from);
  else showScreen(true);
}
// Back to the main menu from any screen; the setup steps start over at the world options.
const showScreen = (menu: boolean): void => {
  if (menu) router.go(home);
  else showStep(newGameHost);
};
// The setup route's steps: world options, wizard, spells/race/banner. One shows at a time.
const wizardHost = document.getElementById("wizard")!;
const setupHost = document.getElementById("setup-choices")!;
const summaryHost = document.getElementById("setup-summary")!;
function showStep(step: HTMLElement): void {
  router.go(Route.Setup);
  for (const h of [newGameHost, wizardHost, setupHost, summaryHost]) h.hidden = h !== step;
  if (!restoringSession && !devReplays) {
    const setupStep: SetupStepName =
      step === wizardHost
        ? SETUP_STEP_TOKENS[1]
        : step === setupHost
          ? SETUP_STEP_TOKENS[2]
          : step === summaryHost
            ? SETUP_STEP_TOKENS[3]
            : SETUP_STEP_TOKENS[0];
    patchRestoredSession({ route: Route.Setup, setupStep });
  }
}
// The Settings screen (T-490, SYS-02): the stored settings load at startup; OK writes them, Esc only applies them.
// The new-game screen starts from the stored last options (T-500); a start sends the rule toggles and saves them.
const backendOpen = openSettingsBackend();
const lazyBackend: RecordBackend = { get: async (key) => (await backendOpen).get(key), put: async (key, value) => (await backendOpen).put(key, value) };
const settingsPage = mountSettingsPage(settingsHost, lazyBackend, () => closeSettings());
settingsRef = settingsPage;
// The stored key bindings reach the screen once settings are read (T-106a, T-114a).
void settingsPage.ready.then(() => {
  const s = settingsPage.current();
  fillText(document);
  demo.screen.setKeys(s.keymap);
});
(window as unknown as { mystSettings: unknown }).mystSettings = settingsPage;
// Clean-room procedural audio (T-830b) & live key bindings (T-913): follow the settings live.
const audio = startAudio(document, document.getElementById("map"), demo.presentation);
settingsPage.subscribe((s) => {
  audio.settings(s);
  setModelDetail(s.display.models);
  demo.screen.setKeys(s.keymap);
});
(window as unknown as { mystAudio: unknown }).mystAudio = audio.engine;
// Server-provided data mods (T-122): the controller caches and verifies bundles fetched from a server.
const modsController = new ModsController(lazyBackend, workerChecker(new Worker(new URL("./mods.worker.ts", import.meta.url), { type: "module" })), coreSource);
(window as unknown as { mystMods: ModsController }).mystMods = modsController;
// The content rows the next game starts from: Core, or Core with the enabled mods merged in.
let gameRows: ContentRow[] | undefined;
// The content rows a loaded save needs: enabled mods if any, otherwise Core content at its manifest schema.
const resolveLoadContent = async (): Promise<{ rows: ContentRow[]; schema?: number }> => {
  await ensureBuiltinMods(modsController);
  const active = await modsController.active().catch(() => undefined);
  if (active?.ok) return { rows: active.rows };
  return { rows: contentRows(), schema: (coreManifest as { schemaVersion: number }).schemaVersion };
};
const loadWithMods = async (bytes: Uint8Array) => {
  await ensureBuiltinMods(modsController);
  const [installed, removals, content] = await Promise.all([
    modsController.installedMods(),
    modsController.removedMods(),
    resolveLoadContent(),
  ]);
  const missing = await core.loadWithMods(bytes, installed, removals, content);
  gameRows = content.rows;
  return missing;
};
const SLOT_WIZARD_TOKENS = ["mysteries:slot-wizard-names:v1", "portrait:"] as const;
const SLOT_WIZARD_KEY = SLOT_WIZARD_TOKENS[0];
// Puts back the names a save carries, and lists the loaded game's end in the Hall like that of a new one. A save from
// before B-20 has no names: the browser may still know the player's own.
const restoreWizardNames = async (slot: number, wizards: SavedWizard[]): Promise<void> => {
  forgetWizardNames();
  const { wizard } = await core.seatSummary(0);
  startedWizard = wizard;
  for (const w of wizards) {
    rememberWizardName(w.id, w.name);
    rememberWizardRace(w.id, w.race);
    rememberWizardPortrait(w.id, w.face);
  }
  if (wizard === undefined) return hallTracker.arm(null);
  if (!hasWizardName(wizard)) {
    try {
      const old = JSON.parse(localStorage.getItem(SLOT_WIZARD_KEY) ?? "{}") as Record<string, string>;
      rememberWizardPortrait(wizard, old[`${SLOT_WIZARD_TOKENS[1]}${slot}`]);
      rememberWizardName(wizard, old[String(slot)]);
    } catch {
      // Ignore storage unavailability.
    }
    ensureWizardName(wizard, english.t("ui/wizard/default-name"));
  }
  const race = wizardRace(wizard);
  hallTracker.arm({ wizard, name: wizardLabel(wizard), race: race ? labelText(race) : "", debug: false });
};
// Loads a save slot into the core and redraws the map, as the Game menu's Load does.
const loadSlot = async (slot: number): Promise<void> => {
  const bytes = await store.read(slot);
  if (bytes === null) throw new SaveError({ kind: "slot-empty", slot });
  endHotseat();
  // Read first: the bytes move to the Worker with the load.
  const wizards = readSavedWizards(bytes);
  const missing = await loadWithMods(bytes);
  if (missing.length > 0) {
    await showMissingMods(document.getElementById("dialogs")!, missing);
  }
  await restoreWizardNames(slot, wizards);
  await showLiveGame();
  router.go(Route.Playing);
};
// Shows the game the core runs now on the map: a new game or a load starts every panel over (T-828).
const showLiveGame = async (): Promise<void> => {
  await demo.startLive(newsOf(await core.hash()));
  mapHint.textContent = "";
};
const newGameChoices = newGameLists(setupContent as SetupRow[]);
// The premade wizards are their own file; setup.json holds none, and an unnamed rival would show as its number.
rememberWizardCandidates(wizardContent.filter((r) => r.kind === "wizardPreset").map((r) => english.t(r.nameKey)));
// The start screen's 3D scene (docs/ui-visual-guide.md §2) runs only while the main menu is the route.
const startScreen = mountStartScreen({
  screen: document.querySelector<HTMLElement>(".screen-menu")!,
  stage: document.getElementById("start-stage")!,
  title: document.getElementById("shell-title")!,
  menu: menuHost,
  intro: document.getElementById("presentation")!,
});
(window as unknown as { mystStart: unknown }).mystStart = startScreen;
// The scene stands still while a game loads and is freed when the map takes over; a load that fails brings it back.
const loadFromMenu = async (slot: number): Promise<void> => {
  startScreen.hold(true);
  try {
    await loadSlot(slot);
  } finally {
    startScreen.hold(false);
  }
};
const menuHandlers: Parameters<typeof mountMainMenu>[1] = {
  slots: () => store.list(),
  continue: async () => {
    await loadFromMenu(CONTINUE_SLOT);
    showNotice("");
  },
  load: loadFromMenu,
  newGame: () => {
    showNotice("");
    showScreen(false);
  },
  multiplayer: () => {
    showNotice("");
    router.go(Route.Lobby);
  },
  settings: () => {
    showNotice("");
    openSettings();
  },
  hallOfFame: () => {
    showNotice("");
    void openHall();
  },
  // T-888: a browser tab has no exit item; only an installed app shell offers "Exit".
  exit: () => {
    showNotice("");
    router.go(Route.Farewell);
    window.close(); // Only works for a tab a script opened; otherwise the farewell stays.
  },
  // T-888: the footer's version line. The build injects VITE_APP_VERSION; a dev server has none, so
  // the footer shows no version rather than a hard-coded one (the string lint forbids literals).
  version: import.meta.env.VITE_APP_VERSION as string | undefined,
  appShell: false,
};
// One menu mount serves every route: the Dev route (`?dev=replays`) shows the main-menu screen among its
// screens (router.ts), so the plaque's host is visible on the dev harness too — a second mount there would
// duplicate every item and break the e2e strict-mode locators.
const menu = mountMainMenu(menuHost, menuHandlers);
startScreen.setActive(router.current() === Route.MainMenu);
// UX-31: the camera's arrival out of the clouds is the intro; it runs once, when the stored settings allow it.
void settingsPage.ready.then(() => {
  if (settingsPage.current().newGame.intro) startScreen.arrive();
});
router.onChange((route) => {
  startScreen.setActive(route === Route.MainMenu);
  // The saves may have changed while another screen showed: Continue and Load Game follow them.
  if (route === Route.MainMenu || route === Route.Dev) void menu.refresh().catch(() => undefined);
  lobbyActive = route === Route.Lobby;
  lobbyHandle?.setActive(lobbyActive);
  if (!restoringSession && !devReplays && route !== Route.Setup) {
    patchRestoredSession({
      route,
      setupStep: undefined,
      ...(route !== Route.Playing ? { playingScreen: undefined } : {}),
    });
  }
});
// Every row of the Core content: the start request reads the setup numbers from them (T-302, design).
// The raw Core files are written in the schema version of their manifest; rows from the mod loader are current.
const rowSchema = (): number | undefined => (gameRows ? undefined : (coreManifest as { schemaVersion: number }).schemaVersion);
let cachedContentRows: ContentRow[] | undefined;
const contentRows = (): ContentRow[] => {
  if (!cachedContentRows) {
    const files = import.meta.glob("../../../data/core-content/content/*.json", { eager: true, import: "default" }) as Record<string, ContentRow[]>;
    cachedContentRows = Object.values(files).flat();
  }
  return cachedContentRows;
};
// Starts a game in the core from the chosen options, then shows it. Single player and hotseat start here.
// The labels a single-player game is listed under in the Hall of Fame (the wizard's name and race).
const HOTSEAT_ATTR_TOKENS = ["data-hotseat-seat", "--hotseat-banner"] as const;
const [HOTSEAT_SEAT_ATTR, HOTSEAT_BANNER_VAR] = HOTSEAT_ATTR_TOKENS;
const hotseatSlot = new HotseatSlot();
let aiWatchStop: (() => void) | undefined;
// Stops the hotseat game's AI Workers and clears hotseat HUD/veil state when another game starts or loads (T-851, T-828a).
const endHotseat = (): void => {
  aiWatchStop?.();
  aiWatchStop = undefined;
  hotseatSlot.end();
  void core.setHotseatActive(false);
  const screenEl = document.getElementById("screen");
  const mapEl = document.getElementById("map");
  const handoverEl = document.getElementById("handover");
  const hudEl = document.getElementById("ai-watch-bar");
  const shell = screenEl?.closest<HTMLElement>(".playing-shell");
  shell?.removeAttribute(HOTSEAT_SEAT_ATTR);
  shell?.style.removeProperty(HOTSEAT_BANNER_VAR);
  if (screenEl) screenEl.hidden = false;
  if (mapEl) mapEl.hidden = false;
  handoverEl?.replaceChildren();
  if (hudEl) {
    hudEl.replaceChildren();
    hudEl.hidden = true;
  }
};
const startGame = async (options: NewGameOptions, setup?: SetupChoice, labels?: { name: string; race: string; face?: string; books?: Record<string, number>; wizardTraits?: string[]; portrait?: number }, seatSetups?: SeatSetup[]): Promise<void> => {
  if (options.mode === GameMode.Online) {
    // An online game is joined in the lobby (T-828).
    showNotice("");
    router.go(Route.Lobby);
    return;
  }
  await settingsPage.ready;
  const seed = BigInt.asUintN(64, BigInt(Math.floor(Math.random() * 2 ** 32)) * 2n ** 32n + BigInt(Math.floor(Math.random() * 2 ** 32)));
  if (options.mode === GameMode.Hotseat || options.mode === GameMode.AiVsAi) {
    const isAiVsAi = options.mode === GameMode.AiVsAi;
    const autoSeats = isAiVsAi ? Array.from({ length: options.wizards }, (_, i) => i) : options.autoSeats;
    const humansCount = isAiVsAi ? 0 : options.humans;
    const aiCount = isAiVsAi ? options.wizards : options.ai;
    // A hotseat game (T-690): every wizard is a local human; the handover screen takes over between them.
    try {
      // The previous hotseat game's AI Workers stop when a new game replaces it (T-808a).
      endHotseat();
      // The AI module and its Workers load here, at the first hotseat game with AI seats, not at page start.
      // The Core content goes to the core and to the AI Workers alike (T-851).
      const rows = gameRows ?? contentRows();
      const startReq = withSettings(withSeatSetups(startRequest(options, seed.toString(), rows, [], undefined, undefined, undefined, rowSchema()), seatSetups ?? []), applyRules(settingsPage.current(), options));
      const profileId = startReq.ai_profile ?? "";
      const ai = async (seats: number[]) => {
        if (seats.length === 0) return undefined;
        const [{ hotseatAiPool }, { startAiWorkers }] = await Promise.all([import("./hotseat-ai"), import("./ai-workers")]);
        return hotseatAiPool(startReq, seats, { width: options.width, height: options.height, workers: startAiWorkers, content: { rows, schema: rowSchema(), profileId } });
      };
      // The per-seat top bar: banner colours by seat, from the banner rows in palette order (T-851).
      const banners = (rows as SetupChoiceRow[]).filter((r) => r.kind === "banner").sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
      const palette = banners.map((r) => r.id);
      // With per-seat setups each human seat's banner is its own pick; the other seats take the free colours in order (T-861).
      const picked = Array.from({ length: options.wizards }, (_, seat) => seatSetups?.find((s) => s.seat === seat)?.setup.banner ?? "");
      const chosen = seatSetups?.length ? seatBannersPicked(palette, picked, options.wizards) : seatBanners(palette, startReq.banner || palette[0] || "", options.wizards);
      const colours = chosen.map((id) => banners.find((r) => r.id === id)?.colour ?? "");
      const names = Array.from({ length: options.wizards }, (_, seat) => seatSetups?.find((s) => s.seat === seat)?.name ?? "");
      const screenEl = document.getElementById("screen")!;
      const mapEl = document.getElementById("map")!;
      const shell = screenEl.closest<HTMLElement>(".playing-shell");
      let unifiedStarted = false;
      const hotseatController: SessionController = {
        seatLabel: (seat) => names[seat] || undefined,
        seats: () => {
          const seat = hotseatSlot.current?.seat;
          return seat !== null && seat !== undefined ? [seat] : [0];
        },
        endTurn: async () => {
          const session = hotseatSlot.current;
          if (!session || session.seat === null) throw new Error(english.t("ui/status/not-ready"));
          if (session.isSpectator) {
            await session.stepAiTurn();
            return { t: "Ok", seq: "0", events: [], patch: { ops: [] }, hash: "0" } as unknown as SessionReply;
          }
          const reply = await session.endTurn(session.seat);
          if (reply.t !== "Ok") return reply as unknown as SessionReply;
          const batch = reply.batches[0];
          return {
            t: reply.t,
            seq: batch?.seq ?? "0",
            events: reply.batches.flatMap((b) => b.events),
            patch: { ops: [] },
            hash: batch?.hash ?? "0",
          } as unknown as SessionReply;
        },
      };
      // Only an AI-vs-AI game has a control strip (Step, Play, the seat to watch); a hotseat game uses the main screen's own resource bar and Next turn button (UX-29).
      const hudHost = document.getElementById("ai-watch-bar")!;
      let playing = false;
      let stepping = false;
      let watchAbort = false;
      aiWatchStop = () => {
        watchAbort = true;
        playing = false;
      };
      const stepOnce = async () => {
        const session = hotseatSlot.current;
        if (!session || stepping || watchAbort) return;
        stepping = true;
        try {
          await session.stepAiTurn();
        } catch (err) {
          playing = false;
          showNotice(String(err));
        } finally {
          stepping = false;
        }
      };
      const hud = isAiVsAi
        ? {
            show(h: Parameters<SeatHud["show"]>[0]) {
              hudHost.replaceChildren();
              hudHost.hidden = h === null;
              if (!h) return;
              const stepBtn = document.createElement("button");
              stepBtn.setAttribute("type", stepBtn.tagName.toLowerCase());
              stepBtn.textContent = english.t("ui/ai-watch/step");
              stepBtn.addEventListener("click", () => void stepOnce());
              const playBtn = document.createElement("button");
              playBtn.setAttribute("type", playBtn.tagName.toLowerCase());
              playBtn.textContent = english.t(playing ? "ui/ai-watch/pause" : "ui/ai-watch/play");
              playBtn.addEventListener("click", () => {
                playing = !playing;
                playBtn.textContent = english.t(playing ? "ui/ai-watch/pause" : "ui/ai-watch/play");
                if (playing) {
                  void (async () => {
                    while (playing && !watchAbort) {
                      await stepOnce();
                      if (!playing || watchAbort) break;
                      await new Promise((r) => setTimeout(r, 250));
                    }
                  })();
                }
              });
              hudHost.append(stepBtn, playBtn);
              for (let s = 0; s < options.wizards; s++) {
                const seatBtn = document.createElement("button");
                seatBtn.setAttribute("type", seatBtn.tagName.toLowerCase());
                seatBtn.textContent = english.t("ui/ai-watch/seat", { seat: s + 1 });
                if (s === h.seat) seatBtn.disabled = true;
                seatBtn.style.borderBottomColor = colours[s] ?? "";
                seatBtn.addEventListener("click", () => {
                  const session = hotseatSlot.current;
                  if (session) void session.watchSeat(s).catch((err: unknown) => showNotice(String(err)));
                });
                hudHost.append(seatBtn);
              }
            },
          }
        : undefined;
      await hotseatSlot.start(
        startReq,
        { seed: seed.toString(), width: options.width, height: options.height, wizards: options.wizards, auto: autoSeats, humans: humansCount, ai: aiCount, spectate: isAiVsAi, core },
        {
          handover: document.getElementById("handover")!,
          map: mapEl,
          screen: screenEl,
          ai,
          hud,
          names,
          colours,
          onSeat: async (seat) => {
            if (seat === null) {
              shell?.removeAttribute(HOTSEAT_SEAT_ATTR);
              shell?.style.removeProperty(HOTSEAT_BANNER_VAR);
              return;
            }
            shell?.setAttribute(HOTSEAT_SEAT_ATTR, String(seat));
            shell?.style.setProperty(HOTSEAT_BANNER_VAR, colours[seat] ?? "");
            if (!unifiedStarted) {
              unifiedStarted = true;
              await core.setHotseatActive(true);
              if (seatSetups) {
                for (const s of seatSetups) {
                  try {
                    const sum = await core.seatSummary(s.seat);
                    if (sum.wizard !== undefined) {
                      rememberWizardName(sum.wizard, s.name);
                      rememberWizardRace(sum.wizard, s.setup.race);
                      const pickedBanner = setupChoiceLists(rows as SetupChoiceRow[]).banners.find((b) => b.id === s.setup.banner);
                      if (pickedBanner) rememberWizardBanner(sum.wizard, { index: pickedBanner.index, colour: pickedBanner.colour });
                    }
                  } catch {
                    // Seat may not be active yet.
                  }
                }
              }
              await demo.startHotseat(hotseatController, seat);
              mapHint.textContent = "";
            } else {
              await demo.switchSeat(seat);
            }
          },
        },
      );
      router.go(Route.Playing);
    } catch (err) {
      showNotice(String(err));
      showScreen(true);
    }
    return;
  }
  endHotseat();
  try {
    const request = withSettings(startRequest(options, seed.toString(), gameRows ?? contentRows(), setup ? setupPicks(setup.spells) : [], setup?.race, setup?.banner, labels?.books, rowSchema(), labels ? { name: labels.name, portrait: labels.portrait ?? 0, wizardTraits: labels.wizardTraits ?? [] } : undefined), applyRules(settingsPage.current(), options));
    // Debug hook for e2e/setup-choices.spec.ts: the setup choices the last start sent.
    (window as unknown as { mystStartRequest?: unknown }).mystStartRequest = { picks: request.picks, books: request.books, races: request.races, banner: request.banner };
    await core.startGame(request);
    // The last game's wizards are not this one's.
    forgetWizardNames();
    // The human's wizard gets the stored rule toggles (SetOption), and the options just used are saved.
    await sendRuleOptions(core, applyRules(settingsPage.current(), options), 0);
    // A game the page starts is never debug (start.rs); its human wizard's end is listed (T-115a).
    const human = await core.seatSummary(0);
    startedWizard = human.wizard;
    if (human.wizard !== undefined) {
      const resolvedName = labels?.name?.trim() || english.t("ui/wizard/default-name");
      rememberWizardName(human.wizard, resolvedName);
      rememberWizardPortrait(human.wizard, labels?.face);
      rememberWizardRace(human.wizard, setup?.race);
      const banners = setupChoiceLists((gameRows ?? contentRows()) as SetupChoiceRow[]).banners;
      const pickedBanner = (setup?.banner ? banners.find((b) => b.id === setup.banner) : undefined) ?? banners[0];
      if (pickedBanner) rememberWizardBanner(human.wizard, { index: pickedBanner.index, colour: pickedBanner.colour });
    }
    hallTracker.arm(human.wizard === undefined ? null : { wizard: human.wizard, name: labels?.name || english.t("ui/hall/unnamed"), race: labels?.race ?? "", debug: false });
    const settingsSt = settingsStore(lazyBackend);
    const saved = await settingsSt.load();
    await settingsPage.setToggles(applyRules(settingsPage.current(), options).toggles);
    await settingsSt.save({ ...settingsPage.current(), newGame: storedFromOptions(options, saved.newGame) });
    try {
      await saveContinue();
    } catch {
      // Ignore continue-slot write failure; gameplay is already live.
    }
    await showLiveGame();
    showNotice("");
    router.go(Route.Playing);
  } catch (err) {
    showNotice(String(err));
    router.go(home);
  }
  void menu.refresh();
};
// The single-player start goes through the wizard (SET-06 to SET-12) and the starting spells, race and
// banner screen (SET-11, SET-13, SET-14). The start request carries the spells (picks), race and banner;
// the core reads them all (T-390).
const hallHost = document.getElementById("hall")!;
const farewellHost = document.getElementById("farewell")!;
// The Hall of Fame (T-115a): the page opens it from the menu and after a game it started ends.
const hall = hallStore(lazyBackend);
const openHall = async (): Promise<void> => {
  renderHallList(hallHost, await hall.load());
  router.go(Route.Hall);
};
const hallTracker = trackGameEnd(core, hall, (entries) => {
  renderHallList(hallHost, entries);
  if (!demo.presentation.current()) router.go(Route.Hall);
});
// The Continue save is written when each turn of a single-player game opens (SYS-04, B-04). Hotseat and AI-vs-AI
// games keep no Continue save (their seats and AI Workers cannot be rebuilt from one), and an online game lives on
// the server, not here.
core.onReply((reply) => {
  if (reply.t !== "Ok" || devReplays || restoringSession || lobbyActive || hotseatSlot.current) return;
  const turn = turnOpenedBy(reply.events);
  if (turn === undefined || turn <= 1) return;
  void saveContinue().then(() => gameMenu.refresh()).catch(() => undefined);
});
hallHost.querySelector("button")!.addEventListener("click", () => showScreen(true));
farewellHost.querySelector("button")!.addEventListener("click", () => showScreen(true));
const bookCounts = (wizard: WizardChoice, presets: ReturnType<typeof wizardLists>["presets"]): Record<string, number> =>
  wizard.kind === "premade" ? presets.find((p) => p.id === wizard.id)?.books ?? {} : wizard.wizard.books;
// The setup screen takes the wizard's book counts, so it is mounted once the wizard is chosen.
// Protocol token of the setup flow, not user-facing text.
const SUMMARY_STEP_TOKENS = { summary: "summary" } as const;

const mountSummaryStep = (
  options: NewGameOptions,
  choice: WizardChoice,
  setup: SetupChoice,
  lists: ReturnType<typeof wizardLists>,
  setupLists: ReturnType<typeof setupChoiceLists>,
): void => {
  const wizardTraits = choiceWizardTraits(lists, choice);
  const race = setupLists.races.find((r) => r.id === setup.race);
  const preset = choice.kind === "premade" ? lists.presets.find((p) => p.id === choice.id)?.nameKey : undefined;
  const name = choice.kind === "premade" ? (choice.name ?? (preset ? english.t(preset) : "")) : choice.wizard.name;
  const labels = { name, face: choiceFace(choice), race: race ? english.t(race.nameKey) : "", books: bookCounts(choice, lists.presets), wizardTraits, portrait: choicePortrait(lists, choice) };
  const worlds = newGameLists(setupContent as SetupRow[]);
  const nameOf = (list: { id: string; nameKey: string }[], id: string): string => {
    const entry = list.find((c) => c.id === id);
    return entry ? english.t(entry.nameKey) : id;
  };
  const banner = setupLists.banners.find((b) => b.id === setup.banner);
  const booksList = lists.realms
    .filter((r) => (labels.books[r.id] ?? 0) > 0)
    .map((r) => `${labels.books[r.id]} ${english.t(r.nameKey)}`)
    .join(", ");
  const wizardTraitsList = wizardTraits.length > 0
    ? wizardTraits.map((id) => {
        const entry = lists.wizardTraits.find((x) => x.id === id);
        return entry ? english.t(entry.nameKey) : id;
      }).join(", ")
    : english.t("ui/wizard/no-wizardTraits");
  const spellCount = Object.values(setup.spells).reduce((acc, ids) => acc + ids.length, 0);
  mountSummary(summaryHost, {
    rows: summaryRows(
      { step: SUMMARY_STEP_TOKENS.summary, options, wizard: choice, setup },
      {
        mode: english.t(options.mode === GameMode.Hotseat ? "ui/new-game/mode/hotseat" : options.mode === GameMode.Online ? "ui/new-game/mode/online" : "ui/new-game/mode/single"),
        difficulty: nameOf(worlds.difficulties, options.difficulty),
        land: nameOf(worlds.lands, options.land),
        magic: nameOf(worlds.magics, options.magic),
        wizard: name,
        race: labels.race,
        banner: banner ? english.t(banner.nameKey) : setup.banner,
      },
    ),
    details: {
      portraitIndex: labels.portrait,
      ...(choice.kind === "premade" ? { presetId: choice.id } : {}),
      books: booksList,
      wizardTraits: wizardTraitsList,
      spellCount,
      spellNames: Object.entries(setup.spells)
        .filter(([, ids]) => ids.length > 0)
        .map(([realmId, ids]) => ({
          realm: english.t(setupLists.realms.find((r) => r.id === realmId)?.nameKey ?? realmId),
          names: ids.map((id) => english.t(setupLists.spells.find((sp) => sp.id === id)?.nameKey ?? id)),
        })),
      bannerColour: banner?.colour,
    },
    onEdit: (step) => showStep(step === "world" ? newGameHost : step === "wizard" ? wizardHost : setupHost),
    onStart: () => void startGame(options, setup, labels),
    onBack: () => showStep(setupHost),
  });
  showStep(summaryHost);
};

const mountSetupStep = (
  options: NewGameOptions,
  choice: WizardChoice,
  lists: ReturnType<typeof wizardLists>,
  setupLists: ReturnType<typeof setupChoiceLists>,
  initialSetup?: SetupChoice,
): void => {
  const wizardTraits = choiceWizardTraits(lists, choice);
  mountSetupChoices(setupHost, setupLists, bookCounts(choice, lists.presets), wizardTraitFlags(wizardTraits), {
    initialChoice: initialSetup,
    onChange: (draft) => {
      if (!restoringSession && !devReplays) patchRestoredSession({ setupChoice: draft });
    },
    done: (setup: SetupChoice) => {
      if (!restoringSession && !devReplays) patchRestoredSession({ setupChoice: setup });
      mountSummaryStep(options, choice, setup, lists, setupLists);
    },
    back: () => showStep(wizardHost),
    palette: () => settingsPage.current().display.palette,
  });
  showStep(setupHost);
};

const beginWizard = (
  options: NewGameOptions,
  initial?: { wizardState?: WizardScreenState; setupChoice?: SetupChoice },
): void => {
  const rows = gameRows ?? contentRows();
  const lists = wizardLists(rows as WizardRow[]);
  const setupLists = setupChoiceLists(rows as SetupChoiceRow[]);
  const difficultyIndex = Math.max(0, newGameLists(setupContent as SetupRow[]).difficulties.findIndex((d) => d.id === options.difficulty));
  if (!restoringSession && !devReplays) patchRestoredSession({ newGameOptions: options });
  mountWizardScreen(wizardHost, lists, difficultyIndex, {
    initial: initial?.wizardState,
    onStateChange: (wizardState) => {
      if (!restoringSession && !devReplays) patchRestoredSession({ wizardState });
    },
    done: (choice: WizardChoice) => {
      showNotice("");
      if (!restoringSession && !devReplays) patchRestoredSession({ wizardChoice: choice });
      mountSetupStep(options, choice, lists, setupLists, initial?.setupChoice);
    },
    back: () => showStep(newGameHost),
  });
  showStep(wizardHost);
};
// The hotseat start runs the wizard and the setup screen once per human seat (T-861, LP-09); the banners
// and races earlier seats took are disabled on the later seats' screens (SET-14).
const beginHotseatSetup = (options: NewGameOptions): void => {
  const rows = gameRows ?? contentRows();
  const lists = wizardLists(rows as WizardRow[]);
  const setupLists = setupChoiceLists(rows as SetupChoiceRow[]);
  const difficultyIndex = Math.max(0, newGameLists(setupContent as SetupRow[]).difficulties.findIndex((d) => d.id === options.difficulty));
  const seats = humanSeats({ wizards: options.wizards, autoSeats: options.autoSeats });
  const step = (index: number, done: SeatSetup[]): void => {
    const seat = { number: index + 1, of: seats.length };
    const previous = (): void => (index === 0 ? showStep(newGameHost) : step(index - 1, done.slice(0, -1)));
    mountWizardScreen(wizardHost, lists, difficultyIndex, {
      seat,
      done: (choice: WizardChoice) => {
        showNotice("");
        const wizardTraits = choiceWizardTraits(lists, choice);
        const books = bookCounts(choice, lists.presets);
        const preset = choice.kind === "premade" ? lists.presets.find((p) => p.id === choice.id)?.nameKey : undefined;
        const name = choice.kind === "premade" ? (choice.name ?? (preset ? english.t(preset) : "")) : choice.wizard.name;
        mountSetupChoices(setupHost, setupLists, books, wizardTraitFlags(wizardTraits), {
          seat,
          taken: () => takenBy(done),
          done: (setup: SetupChoice) => {
            const next = [...done, { seat: seats[index]!, name, setup, books, wizardTraits }];
            if (next.length < seats.length) step(index + 1, next);
            else void startGame(options, undefined, undefined, next);
          },
          back: () => showStep(wizardHost),
          palette: () => settingsPage.current().display.palette,
        });
        showStep(setupHost);
      },
      back: previous,
    });
    showStep(wizardHost);
  };
  step(0, []);
};
const syncNewGameMods = (): void => {
  void modChoices(modsController).then((mods) => newGame.setMods(mods));
};
const newGame = mountNewGame(newGameHost, newGameChoices, {
  start: (options: NewGameOptions) => {
    // The enabled mods are merged by the loader before anything starts; a set that does not load stops the start.
    void ensureBuiltinMods(modsController).then(() => modsController.active()).then(
      (active) => {
        if (active && !active.ok) {
          showNotice(english.t("ui/new-game/mods/error", { message: active.error?.message ?? "" }));
          return;
        }
        gameRows = active?.rows;
        if (options.mode === GameMode.Single) beginWizard(options);
        else if (options.mode === GameMode.Hotseat) beginHotseatSetup(options);
        else void startGame(options);
      },
      (err: unknown) => showNotice(String(err)),
    );
  },
  // Quick start: the default choices, no wizard, spells or summary steps (UX-17).
  quick: (options: NewGameOptions) => {
    void ensureBuiltinMods(modsController).then(() => modsController.active()).then(
      (active) => {
        if (active && !active.ok) {
          showNotice(english.t("ui/new-game/mods/error", { message: active.error?.message ?? "" }));
          return;
        }
        gameRows = active?.rows;
        if (options.mode === GameMode.Single) {
          const rows = (gameRows ?? contentRows()) as (WizardRow & SetupChoiceRow)[];
          const q = quickStartSetup(rows);
          void startGame(options, q.setup, {
            name: q.labels.nameKey ? english.t(q.labels.nameKey) : "",
            race: q.labels.raceNameKey ? english.t(q.labels.raceNameKey) : "",
            face: q.labels.face,
            books: q.labels.books,
            wizardTraits: q.labels.wizardTraits,
            portrait: q.labels.portrait,
          });
        } else {
          void startGame(options);
        }
      },
      (err: unknown) => showNotice(String(err)),
    );
  },
  toggleMod: (id: string, enabled: boolean) => {
    void modsController.setEnabled(id, enabled).then(syncNewGameMods);
  },
  back: () => showScreen(true),
});
// The screen starts from the stored last options once the settings are read (T-500).
const restoredSession = devReplays ? undefined : readRestoredSession();
void settingsPage.ready.then(() => {
  syncNewGameMods();
  if (restoredSession?.newGameOptions) {
    newGame.seed({ ...restoredSession.newGameOptions, rules: rulesFromSettings(settingsPage.current()) });
  } else {
    newGame.seed({ ...seedFromSettings(settingsPage.current().newGame, newGameChoices), rules: rulesFromSettings(settingsPage.current()) });
  }
});

const restoreInitialSession = (): void => {
  if (!restoredSession || restoredSession.route === Route.MainMenu || restoredSession.route === Route.Farewell || restoredSession.route === Route.Dev) {
    showScreen(true);
    return;
  }
  restoringSession = true;
  try {
    if (restoredSession.route === Route.Settings) {
      router.go(Route.Settings);
      settingsPage.open();
      return;
    }
    if (restoredSession.route === Route.Hall) {
      void openHall();
      return;
    }
    if (restoredSession.route === Route.Lobby) {
      router.go(Route.Lobby);
      return;
    }
    if (restoredSession.route === Route.Setup) {
      const opts = restoredSession.newGameOptions;
      if (restoredSession.setupStep === "wizard" && opts) {
        beginWizard(opts, { wizardState: restoredSession.wizardState, setupChoice: restoredSession.setupChoice });
        return;
      }
      if (restoredSession.setupStep === "setup-choices" && opts && restoredSession.wizardChoice) {
        const rows = gameRows ?? contentRows();
        const lists = wizardLists(rows as WizardRow[]);
        const setupLists = setupChoiceLists(rows as SetupChoiceRow[]);
        beginWizard(opts, { wizardState: restoredSession.wizardState, setupChoice: restoredSession.setupChoice });
        mountSetupStep(opts, restoredSession.wizardChoice, lists, setupLists, restoredSession.setupChoice);
        return;
      }
      if (restoredSession.setupStep === "summary" && opts && restoredSession.wizardChoice && restoredSession.setupChoice) {
        const rows = gameRows ?? contentRows();
        const lists = wizardLists(rows as WizardRow[]);
        const setupLists = setupChoiceLists(rows as SetupChoiceRow[]);
        beginWizard(opts, { wizardState: restoredSession.wizardState, setupChoice: restoredSession.setupChoice });
        mountSetupStep(opts, restoredSession.wizardChoice, lists, setupLists, restoredSession.setupChoice);
        mountSummaryStep(opts, restoredSession.wizardChoice, restoredSession.setupChoice, lists, setupLists);
        return;
      }
      showStep(newGameHost);
      return;
    }
    if (restoredSession.route === Route.Playing) {
      showScreen(true);
      const savedScreen = restoredSession.playingScreen;
      void loadFromMenu(CONTINUE_SLOT).then(
        () => {
          if (savedScreen === NEWS_TOKEN) demo.screen.openNews();
          else if (savedScreen !== undefined) {
            demo.openScreen(TopScreen[savedScreen]);
            if (savedScreen === playingScreenName(TopScreen.Game)) void gameMenu.open();
          }
        },
        () => {
          showScreen(true);
        },
      );
      return;
    }
    showScreen(true);
  } finally {
    restoringSession = false;
  }
};
restoreInitialSession();

// Debug hook for e2e/main-menu.spec.ts (T-851): the seat on turn ends its turn, as the End Turn button will.
(window as unknown as { mystHotseat: { endTurn(): Promise<void> } }).mystHotseat = {
  endTurn: async () => {
    const session = hotseatSlot.current;
    if (session?.seat != null) await session.endTurn(session.seat);
  },
};
// Debug hook for e2e/save-dialog.spec.ts: the core's game hash, and its save bytes (what an autosave writes).
(window as unknown as { mystGame: { hash(): Promise<string>; bytes(): Promise<Uint8Array> } }).mystGame = {
  hash: () => core.hash(),
  bytes: () => core.saveCompact(english.t("ui/game/save-title"), new Date().toISOString()),
};
// Debug hook for e2e/bench.spec.ts (T-116a): the core itself, so the browser benchmarks time the
// round trip (command in, patch out; seat view; explain) on the replayed game.
(window as unknown as { mystBench: { core: CoreClient } }).mystBench = { core };
// Debug hook for e2e/render-bench.spec.ts (T-117a): the large-map pan and zoom benchmark.
(window as unknown as { mystRender: { bench(opts: RenderBenchOptions): Promise<RenderBenchReport> } }).mystRender = { bench: runRenderBench };
// Debug hook for e2e/ai-workers.spec.ts (T-118a): a local game of AI seats played by the Worker pool.
(window as unknown as { mystAi: { run(opts: AiDemoOptions): Promise<AiDemoReport> } }).mystAi = { run: (opts) => runAiDemo(core, opts) };

// Replays the recorded session log and reports the hash after each step.
async function replay(): Promise<{ lines: string[]; match: boolean }> {
  await core.init({
    seed: session.seed,
    width: session.width,
    height: session.height,
    debug: session.debug,
    controllers: session.controllers as CoreSetup["controllers"],
  });
  const lines: string[] = [];
  for (const [i, step] of session.log.entries()) {
    const reply = await core.submit(step.seat, step.cmd as Command);
    if (reply.t !== "Ok") throw new Error(english.t("spike/refused", { i, reply: JSON.stringify(reply) }));
    lines.push(english.t("spike/step", { i, seat: step.seat }));
  }
  const hash = await core.hash();
  const view = await core.seatView(0);
  lines.push(
    english.t("spike/hash", { hash }),
    english.t("spike/view", { rows: view.entities.length, tiles: view.terrain.length }),
  );
  // Explain (T-028a): the debug stat, and a stat the game does not have, for seat 0.
  const explained = await core.explain(0, { stat: 1, subject: { kind: "World" } });
  const refused = await core.explain(0, { stat: 99, subject: { kind: "World" } });
  explainOut.textContent = JSON.stringify({ explained, refused });
  return { lines, match: hash === session.hash };
}

// Saves the replayed game and loads the bytes back (T-025c). The save must equal the native save
// in the fixture byte for byte, and the loaded game must report the recorded hash.
async function saveRoundTrip(): Promise<{ lines: string[]; match: boolean }> {
  const native = fromHex(session.save_hex);
  const saved = await core.save(session.title, session.saved_at);
  const same = saved.length === native.length && saved.every((b, i) => b === native[i]);
  await core.load(native);
  const hash = await core.hash();
  const lines = [
    english.t("spike/save", {
      bytes: saved.length,
      comparison: english.t(same ? "spike/save-identical" : "spike/save-differ"),
    }),
    english.t("spike/load", { hash }),
  ];
  return { lines, match: same && hash === session.hash };
}

// Loads the finished online game the server saved (T-041, AT-MP-10). The load replays every logged
// command and checks its hash, so a load that succeeds matched after each one; the final hash must
// be the one recorded beside the save.
async function onlineReplay(): Promise<{ lines: string[]; match: boolean }> {
  const url = new URL("../../../fixtures/online-replay.myst", import.meta.url);
  const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
  await core.load(bytes);
  const hash = await core.hash();
  const lines = [
    english.t("spike/online-load", { bytes: bytes.length, commands: online.entries }),
    english.t("spike/hash", { hash }),
  ];
  return { lines, match: hash === online.hash };
}

function fromHex(text: string): Uint8Array {
  return Uint8Array.from(text.match(/../g) ?? [], (byte) => parseInt(byte, 16));
}

if (devReplays) {
  void replay()
  .then(
    ({ lines, match }) => {
      out.textContent = lines.join("\n");
      status.textContent = english.t(match ? "spike/status/match" : "spike/status/mismatch");
    },
    (err: unknown) => {
      out.textContent = english.t("spike/failed", { reason: String(err) });
      status.textContent = english.t("spike/status/error");
    },
  )
  .then(saveRoundTrip)
  .then(
    ({ lines, match }) => {
      saveOut.textContent = lines.join("\n");
      saveStatus.textContent = english.t(match ? "spike/status/match" : "spike/status/mismatch");
    },
    (err: unknown) => {
      saveOut.textContent = english.t("spike/failed", { reason: String(err) });
      saveStatus.textContent = english.t("spike/status/error");
    },
  )
  .then(onlineReplay)
  .then(
    ({ lines, match }) => {
      onlineOut.textContent = lines.join("\n");
      onlineStatus.textContent = english.t(match ? "spike/status/match" : "spike/status/mismatch");
    },
    (err: unknown) => {
      onlineOut.textContent = english.t("spike/failed", { reason: String(err) });
      onlineStatus.textContent = english.t("spike/status/error");
    },
  )
  // The map view (T-043) runs its own demo game after the replays, since loading a save replaces
  // the Worker's game.
  .then(() => demo.start())
  .then(
    () => {
      mapHint.textContent = "";
    },
    (err: unknown) => (mapHint.textContent = String(err)),
  );
}
