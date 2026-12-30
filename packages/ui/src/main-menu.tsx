// The main menu (SET-01, T-105; T-888): Continue first with the save's wizard, turn and time when a
// save exists, then New Game, Load Game, Multiplayer and Settings; Hall of Fame sits at the same
// level as Settings. The exit item is "Exit" in an installed app shell only; a browser tab has no
// exit item at all (there is nothing to quit to). The footer carries the version. The menu never
// touches the core or the save store: the page passes the save index and the actions in.
import { freshRoot } from "./fresh-root";
import { CONTINUE_SLOT, FIRST_SLOT, type SaveEntry } from "client-sdk";
import { english } from "i18n";
import { useLocale } from "./use-locale";
import { continueAvailable, formatSaveTimestamp, loadAvailable } from "./game-menu";
import { typingTarget } from "./keymap";
import data from "./main-menu-data.json";

/** The page's side of the menu. Each action resolves once the page has finished what it does. */
export interface MainMenuHandlers {
  slots(): Promise<SaveEntry[]>;
  continue(): Promise<void>;
  load(slot: number): Promise<void>;
  newGame(): void;
  multiplayer(): void;
  settings(): void;
  hallOfFame(): void;
  /** Leaves the app (installed shell only). */
  exit(): void;
  version?: string;
  appShell?: boolean;
}

/** The menu items, as numeric tags (the string lint flags item names written as literals). */
export const MenuItem = { Continue: 0, Load: 1, New: 2, Multiplayer: 3, Settings: 4, HallOfFame: 5, Exit: 6 } as const;
export type MenuItem = (typeof MenuItem)[keyof typeof MenuItem];

/** The main list's items, in menu order (T-888): one flat list; Hall of Fame sits at the same
 * level as Settings. */
export const MAIN_ITEMS: readonly MenuItem[] = [MenuItem.Continue, MenuItem.New, MenuItem.Load, MenuItem.Multiplayer, MenuItem.Settings, MenuItem.HallOfFame];
const PRIMARY_ITEMS: readonly MenuItem[] = [MenuItem.Continue, MenuItem.New, MenuItem.Load, MenuItem.Multiplayer];
const HOTKEY_HINTS: Readonly<Record<string, string>> = data.hotkeyHints;
const HOTKEY_KEYS: Readonly<Record<string, string>> = data.hotkeyKeys;

/** The menu's pages: the item list, or the list of named saves to load. */
export const MenuPage = { Main: 0, Load: 1 } as const;
export type MenuPage = (typeof MenuPage)[keyof typeof MenuPage];

/** The hotkey of each item (SET-01). */
export const HOTKEYS: Record<string, MenuItem> = {
  c: MenuItem.Continue,
  l: MenuItem.Load,
  n: MenuItem.New,
  m: MenuItem.Multiplayer,
  s: MenuItem.Settings,
  h: MenuItem.HallOfFame,
};

export interface MainMenuState {
  page: MenuPage;
  saves: SaveEntry[];
  /** The result of the last action, already a message. */
  message?: string;
}

interface ViewProps extends MainMenuState {
  onItem(item: MenuItem): void;
  onSlot(slot: number): void;
  onBack(): void;
  /** The app shell's version line for the footer (T-888). */
  version?: string;
  /** True in an installed app shell, where leaving is offered as "Exit" (T-888). */
  appShell?: boolean;
}

const NAMED_SLOTS = Array.from({ length: CONTINUE_SLOT - FIRST_SLOT }, (_, i) => FIRST_SLOT + i);

/** The main list's items on screen for these saves, in menu order. Continue is first when a save exists
 * (T-888); Continue and Load Game are hidden when no such save exists (SET-01, SYS-04). */
export function visibleItems(saves: SaveEntry[]): MenuItem[] {
  return MAIN_ITEMS.filter((item) => {
    if (item === MenuItem.Continue) return continueAvailable(saves);
    if (item === MenuItem.Load) return loadAvailable(saves);
    return true;
  });
}

/** The Continue line's save details: the wizard, the turn and the time of the save (T-888). */
export function continueDetails(saves: SaveEntry[]): { title: string; turn: number; savedAt: string } | undefined {
  const entry = saves.find((s) => s.slot === CONTINUE_SLOT);
  return entry ? { title: entry.title, turn: entry.turn, savedAt: formatSaveTimestamp(entry.savedAt) } : undefined;
}

const LABEL_KEYS: Record<MenuItem, string> = {
  [MenuItem.Continue]: "ui/menu/continue",
  [MenuItem.Load]: "ui/menu/load-game",
  [MenuItem.New]: "ui/menu/new-game",
  [MenuItem.Multiplayer]: "ui/menu/multiplayer",
  [MenuItem.Settings]: "ui/settings/open",
  [MenuItem.HallOfFame]: "ui/menu/hall-of-fame",
  [MenuItem.Exit]: "ui/menu/exit",
};

/** The menu as markup. Pure: props in, elements out. */
export function MainMenuView(props: ViewProps) {
  useLocale();
  const { page, saves, message, appShell } = props;
  const details = continueDetails(saves);
  const visible = visibleItems(saves);
  const leadItem = visible[0];
  const firstSecondaryIndex = visible.findIndex((item) => !PRIMARY_ITEMS.includes(item));
  return (
    <section className="main-menu" role="region" aria-label={english.t("ui/menu/heading")}>
      <h2>{english.t("ui/menu/heading")}</h2>
      {page === MenuPage.Main && (
        <>
          <ul>
            {visible.map((item, index) => {
              const isPrimary = PRIMARY_ITEMS.includes(item);
              const isLead = item === leadItem && isPrimary;
              const isContinue = item === MenuItem.Continue;
              const liClass = [
                isPrimary ? data.classes.itemPrimary : data.classes.itemSecondary,
                index === firstSecondaryIndex ? data.classes.itemDivider : "",
              ]
                .filter(Boolean)
                .join(" ");
              const btnClass = [
                isLead ? data.classes.btnLead : "",
                isContinue ? data.classes.btnContinue : "",
                !isPrimary ? data.classes.btnSecondary : "",
              ]
                .filter(Boolean)
                .join(" ");
              const hint = HOTKEY_HINTS[String(item)];
              const keyCode = HOTKEY_KEYS[String(item)];
              return (
                <li key={item} className={liClass} data-menu-tier={isPrimary ? 1 : 2}>
                  <button
                    type="button"
                    className={btnClass || undefined}
                    aria-keyshortcuts={keyCode}
                    onClick={() => props.onItem(item)}
                  >
                    <span className="menu-btn-row">
                      <span className="menu-btn-label">{english.t(LABEL_KEYS[item])}</span>
                      {hint ? <span className="menu-hotkey" data-hotkey={hint} aria-hidden="true" /> : null}
                    </span>
                    {isContinue && details ? (
                      <span className="menu-continue-details">{english.t("ui/menu/continue-details", details)}</span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
          {appShell && (
            <button type="button" onClick={() => props.onItem(MenuItem.Exit)}>
              {english.t("ui/menu/exit")}
            </button>
          )}
        </>
      )}
      {page === MenuPage.Load && (
        <>
          <h3>{english.t("ui/menu/load-heading")}</h3>
          <ul>
            {NAMED_SLOTS.filter((slot) => saves.some((s) => s.slot === slot)).map((slot) => {
              const entry = saves.find((s) => s.slot === slot);
              return (
                <li key={slot}>
                  <button type="button" onClick={() => props.onSlot(slot)}>
                    {english.t("ui/game/slot-row", { slot, title: entry?.title ?? "", turn: entry?.turn ?? 0, savedAt: entry ? formatSaveTimestamp(entry.savedAt) : "" })}
                  </button>
                </li>
              );
            })}
          </ul>
          <button type="button" onClick={props.onBack}>
            {english.t("ui/game/back")}
          </button>
        </>
      )}
      {message && <p role="status">{message}</p>}
      {props.version ? (
        <footer className="menu-footer">
          <span>{english.t("ui/menu/version", { version: props.version })}</span>
        </footer>
      ) : null}
    </section>
  );
}

export interface MountedMainMenu {
  /** Re-reads the save index; the page calls it after a save or load changes the slots. */
  refresh(): Promise<void>;
}

/** Mounts the menu in `host` and listens for the hotkeys. Hotkeys work only for items on screen. */
export function mountMainMenu(host: HTMLElement, handlers: MainMenuHandlers): MountedMainMenu {
  const root = freshRoot(host);
  let state: MainMenuState = { page: MenuPage.Main, saves: [] };

  const draw = (): void => {
    root.render(
      <MainMenuView
        {...state}
        onItem={(item) => runItem(item)}
        onSlot={(slot) => void runLoad(slot)}
        onBack={() => {
          state = { ...state, page: MenuPage.Main, message: undefined };
          draw();
        }}
        version={handlers.version}
        appShell={handlers.appShell}
      />,
    );
  };

  const refresh = async (): Promise<void> => {
    state = { ...state, saves: await handlers.slots() };
    draw();
  };

  const fail = (): void => {
    state = { ...state, message: english.t("ui/menu/failed") };
    draw();
  };

  const runLoad = async (slot: number): Promise<void> => {
    try {
      await handlers.load(slot);
      state = { ...state, page: MenuPage.Main, message: undefined };
    } catch {
      fail();
    }
  };

  const runItem = (item: MenuItem): void => {
    switch (item) {
      case MenuItem.Continue:
        void handlers.continue().catch(fail);
        return;
      case MenuItem.Load:
        state = { ...state, page: MenuPage.Load, message: undefined };
        draw();
        return;
      case MenuItem.New:
        handlers.newGame();
        return;
      case MenuItem.Multiplayer:
        handlers.multiplayer();
        return;
      case MenuItem.Settings:
        handlers.settings();
        return;
      case MenuItem.HallOfFame:
        handlers.hallOfFame();
        return;
      case MenuItem.Exit:
        handlers.exit();
        return;
    }
  };

  // The menu's page is showing when no element from the host up to the document is hidden (B-03): the
  // router hides a screen's element, so a game or another screen never has its keys taken.
  const showing = (): boolean => {
    for (let el: HTMLElement | null = host; el; el = el.parentElement) if (el.hidden) return false;
    return host.isConnected;
  };

  const onKey = (event: KeyboardEvent): void => {
    if (!showing()) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (typingTarget(event.target as HTMLElement | null)) return;
    const item = HOTKEYS[event.key.toLowerCase()];
    if (item === undefined || state.page !== MenuPage.Main || !visibleItems(state.saves).includes(item)) return;
    event.preventDefault();
    // Capture phase: the key is the menu's, so a game on the same page (the dev route) never sees it (n is Next turn there).
    event.stopPropagation();
    runItem(item);
  };
  window.addEventListener("keydown", onKey, true);

  draw();
  void refresh();
  return { refresh };
}
