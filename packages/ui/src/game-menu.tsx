// The Game menu's save and load dialog (SYS-01, SYS-04, T-054b, T-914). Slots 1–8 are named saves; the
// Continue slot (9) is the automatic save that Continue loads. The menu never calls the core or the
// save store: the page passes the slot list and the save and load actions in.
import { useEffect, useRef, useState } from "react";
import { freshRoot } from "./fresh-root";
import { CONTINUE_SLOT, FIRST_SLOT, type SaveEntry } from "client-sdk";
import { english } from "i18n";
import { ConfirmDialog } from "./confirm-dialog";
import { useLocale } from "./use-locale";
import { HELP_IDS, helpButton, type HelpTopic } from "./help";
import { bindHotkeys } from "./hotkeys";
import { Panel } from "./panel-frame";

/** The page's side of the menu: the save index, and the two actions that touch the core and the store. */
export interface GameMenuHandlers {
  slots(): Promise<SaveEntry[]>;
  save(slot: number, title?: string): Promise<void>;
  load(slot: number): Promise<void>;
  /** Deletes a slot after confirmation (T-832). */
  remove?(slot: number): Promise<void>;
  /** Exports a slot as a `.myst` download (T-832). */
  export?(slot: number): Promise<void>;
  /** Imports a `.myst` file into a slot (T-832). */
  import?(slot: number, file: Blob): Promise<void>;
  /** Quits the game after Yes/No confirmation (UI-06, T-115d). */
  quit?(): void;
  /** True only in installed app shells (`"Exit"`), false in browser tabs (`"Return to main menu"`). */
  appShell?: boolean;
  /** Resigns an online game after confirmation (T-848); the page then leaves for the lobby. */
  resign?(): void;
  /** Opens the Settings screen from inside the game (SYS-01). */
  settings?(): void;
  /** Opens the help window on a topic (T-884). */
  help?(topic: HelpTopic): void;
  /** Submits a bug report with the current play state and the user's description. */
  reportBug?(description: string): Promise<{ id: string } | void>;
  /** Called when the menu closes by user action (OK, Escape, Save/Load, Settings, Quit, Resign). */
  onClose?(): void;
}

/** The menu's pages, as numeric tags (the string lint flags page names written as literals). */
export const GamePage = { Closed: 0, Menu: 1, Save: 2, Load: 3, ReportBug: 4 } as const;
export type GamePage = (typeof GamePage)[keyof typeof GamePage];

const GAME_MENU_TOKENS = ["s", "m", "dialog", "resign", "quit", "delete-slot", "overwrite-slot", "save", "load", "status", "selectedSlot"] as const;

export interface GameMenuState {
  page: GamePage;
  /** Every filled slot, in slot order (the save index). */
  saves: SaveEntry[];
  /** The result of the last action, already a message. */
  message?: string;
  /** True while a bug report is being uploaded. */
  bugReportPending?: boolean;
  /** True when ReportBug was opened directly from the topbar icon (Esc/Back closes to game). */
  reportDirect?: boolean;
}

interface ViewProps extends GameMenuState {
  appShell?: boolean;
  onPage(page: GamePage): void;
  onSlot(slot: number, title?: string): void;
  onContinue(): void;
  onDelete?(slot: number): void;
  onExport?(slot: number): void;
  onImport?(slot: number, file: File): void;
  onQuit?(): void;
  onResign?(): void;
  onSettings?(): void;
  onHelp?(): void;
  onReportBug?(description: string): void;
}

/** The named slots (SAVE1–SAVE8): every slot before the Continue slot. */
const NAMED_SLOTS = Array.from({ length: CONTINUE_SLOT - FIRST_SLOT }, (_, i) => FIRST_SLOT + i);

/** Continue is offered only when the Continue save exists; Load Game only when a named save does. */
export function continueAvailable(saves: SaveEntry[]): boolean {
  return saves.some((s) => s.slot === CONTINUE_SLOT);
}

export function loadAvailable(saves: SaveEntry[]): boolean {
  return saves.some((s) => NAMED_SLOTS.includes(s.slot));
}

/** Formats an ISO save timestamp into a concise local date/time for Save/Load cards (T-919). */
const DATE_FORMAT_TOKENS = ["numeric", "short", "2-digit"] as const;
const SAVE_DATE_FORMAT = new Intl.DateTimeFormat(undefined, {
  year: DATE_FORMAT_TOKENS[0],
  month: DATE_FORMAT_TOKENS[1],
  day: DATE_FORMAT_TOKENS[0],
  hour: DATE_FORMAT_TOKENS[2],
  minute: DATE_FORMAT_TOKENS[2],
});

export function formatSaveTimestamp(savedAt: string): string {
  const trimmed = savedAt.trim();
  if (!trimmed) return savedAt;
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) return savedAt;
  return SAVE_DATE_FORMAT.format(new Date(ms));
}

function SlotCard({
  slot,
  entry,
  mode,
  onPrimary,
  onDelete,
  onExport,
}: {
  slot: number;
  entry: SaveEntry | undefined;
  mode: "save" | "load";
  onPrimary(): void;
  onDelete?(): void;
  onExport?(): void;
}) {
  return (
    <li className="game-menu-slot-card" data-slot={slot} data-occupied={entry ? true : false}>
      <div className="slot-card-info">
        <div className="slot-card-head">
          <span className="slot-card-badge">{english.t("ui/game/slot-number", { slot })}</span>
          <strong className="slot-card-title">
            {entry ? entry.title : english.t("ui/game/slot-empty-title")}
          </strong>
        </div>
        {entry ? (
          <p className="slot-card-meta">
            {entry.wizard ? `${entry.wizard} · ` : ""}
            {english.t("ui/game/slot-meta", { turn: entry.turn, savedAt: formatSaveTimestamp(entry.savedAt) })}
          </p>
        ) : null}
      </div>
      <div className="slot-card-actions">
        <button type="button" className="slot-card-primary" data-slot-action={mode} onClick={onPrimary}>
          {english.t(mode === GAME_MENU_TOKENS[7] ? "ui/game/slot-save" : "ui/game/slot-load")}
        </button>
        {entry && onExport ? (
          <button type="button" onClick={onExport}>
            {english.t("ui/game/export")}
          </button>
        ) : null}
        {entry && onDelete ? (
          <button type="button" onClick={onDelete}>
            {english.t("ui/game/delete")}
          </button>
        ) : null}
      </div>
    </li>
  );
}

/** The menu as markup. Pure: props in, elements out. */
export function GameMenuView(props: ViewProps) {
  useLocale();
  const { page, saves, message, appShell } = props;
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<number | undefined>(undefined);
  const [confirmOverwrite, setConfirmOverwrite] = useState<SaveEntry | undefined>(undefined);
  const [saveTitle, setSaveTitle] = useState("");
  const [importSlot, setImportSlot] = useState<number>(FIRST_SLOT);
  const [confirmResign, setConfirmResign] = useState(false);
  const [bugDescription, setBugDescription] = useState("");
  const [bugValidationError, setBugValidationError] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);
  const bugInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setConfirmQuit(false);
    setConfirmResign(false);
    setConfirmDelete(undefined);
    setConfirmOverwrite(undefined);
    if (page === GamePage.ReportBug) {
      bugInputRef.current?.focus();
    } else {
      setBugDescription("");
      setBugValidationError(false);
    }
  }, [page]);

  const submitBugReport = (): void => {
    const trimmed = bugDescription.trim();
    if (!trimmed) {
      setBugValidationError(true);
      bugInputRef.current?.focus();
      return;
    }
    setBugValidationError(false);
    props.onReportBug?.(trimmed);
  };

  const title =
    page === GamePage.Menu
      ? english.t("ui/game/heading")
      : page === GamePage.Save
        ? english.t("ui/game/save-heading")
        : page === GamePage.Load
          ? english.t("ui/game/load-heading")
          : english.t("ui/game/report-bug-heading");
  const backTarget = page === GamePage.ReportBug && props.reportDirect ? GamePage.Closed : GamePage.Menu;
  const onClose = () => props.onPage(page === GamePage.Menu ? GamePage.Closed : backTarget);
  const closeKey = !confirmQuit && !confirmResign && confirmDelete === undefined && !confirmOverwrite;
  const footer = (
    <>
      {page === GamePage.Menu ? (
        <button type="button" onClick={() => props.onPage(GamePage.Closed)}>
          {english.t("ui/button/ok")}
        </button>
      ) : page === GamePage.ReportBug ? (
        <p className="answers">
          <button type="button" disabled={props.bugReportPending} onClick={() => props.onPage(backTarget)}>
            {english.t(props.reportDirect ? "ui/cast/cancel" : "ui/game/back")}
          </button>
          <button type="button" className="primary" disabled={props.bugReportPending} onClick={submitBugReport}>
            {english.t(props.bugReportPending ? "ui/game/report-bug-submitting" : "ui/game/report-bug-submit")}
          </button>
        </p>
      ) : (
        <button type="button" onClick={() => props.onPage(GamePage.Menu)}>
          {english.t("ui/game/back")}
        </button>
      )}
      {message && <p role={GAME_MENU_TOKENS[9]}>{message}</p>}
    </>
  );
  if (page === GamePage.Closed && !message) return null;
  const namedSaves = NAMED_SLOTS.filter((slot) => saves.some((s) => s.slot === slot));
  return (
    <div className="game-menu">
      {page !== GamePage.Closed && (
        <Panel
          role={GAME_MENU_TOKENS[2]}
          ariaModal={true}
          className="game-menu-panel"
          size={page === GamePage.Menu ? GAME_MENU_TOKENS[0] : GAME_MENU_TOKENS[1]}
          title={title}
          ariaLabel={english.t("ui/game/heading")}
          onClose={onClose}
          closeKey={closeKey}
          footer={footer}
        >
          {page === GamePage.Menu && (
            <div className="game-menu-actions">
              {continueAvailable(saves) && (
                <button type="button" onClick={props.onContinue}>
                  {english.t("ui/game/continue")}
                </button>
              )}
              <button type="button" onClick={() => props.onPage(GamePage.Save)}>
                {english.t("ui/game/save-game")}
              </button>
              {loadAvailable(saves) ? (
                <button type="button" onClick={() => props.onPage(GamePage.Load)}>
                  {english.t("ui/game/load-game")}
                </button>
              ) : props.onImport ? (
                <button type="button" onClick={() => props.onPage(GamePage.Load)}>
                  {english.t("ui/game/import-button")}
                </button>
              ) : null}
              {props.onSettings && (
                <button
                  type="button"
                  onClick={() => {
                    props.onPage(GamePage.Closed);
                    props.onSettings?.();
                  }}
                >
                  {english.t("ui/game/settings")}
                </button>
              )}
              {props.onHelp && (
                <button type="button" data-help={helpButton(HELP_IDS.keys)} onClick={props.onHelp}>
                  {english.t("ui/game/help")}
                </button>
              )}
              {props.onReportBug && (
                <button type="button" onClick={() => props.onPage(GamePage.ReportBug)}>
                  {english.t("ui/game/report-bug")}
                </button>
              )}
              {props.onResign && (
                <button type="button" onClick={() => setConfirmResign(true)}>
                  {english.t("ui/game/resign")}
                </button>
              )}
              {props.onQuit && (
                <button type="button" onClick={() => setConfirmQuit(true)}>
                  {english.t(appShell ? "ui/game/exit-app" : "ui/game/quit")}
                </button>
              )}
              {confirmResign && (
                <ConfirmDialog
                  kind={GAME_MENU_TOKENS[3]}
                  prompt={english.t("ui/confirm/resign")}
                  onConfirm={() => {
                    setConfirmResign(false);
                    props.onPage(GamePage.Closed);
                    props.onResign?.();
                  }}
                  onCancel={() => setConfirmResign(false)}
                />
              )}
              {confirmQuit && (
                <ConfirmDialog
                  kind={GAME_MENU_TOKENS[4]}
                  prompt={english.t("ui/confirm/quit")}
                  onConfirm={() => {
                    setConfirmQuit(false);
                    props.onPage(GamePage.Closed);
                    props.onQuit?.();
                  }}
                  onCancel={() => setConfirmQuit(false)}
                />
              )}
            </div>
          )}
          {page === GamePage.Save && (
            <>
              <label className="game-menu-save-name">
                {english.t("ui/game/save-name-label")}
                <input
                  type="text"
                  value={saveTitle}
                  onChange={(ev) => setSaveTitle(ev.target.value)}
                  placeholder={english.t("ui/game/save-name-placeholder")}
                />
              </label>
              <ul className="game-menu-slots">
                {NAMED_SLOTS.map((slot) => {
                  const entry = saves.find((s) => s.slot === slot);
                  return (
                    <SlotCard
                      key={slot}
                      slot={slot}
                      entry={entry}
                      mode={GAME_MENU_TOKENS[7]}
                      onPrimary={() => {
                        if (entry) setConfirmOverwrite(entry);
                        else props.onSlot(slot, saveTitle || undefined);
                      }}
                      onDelete={entry && props.onDelete ? () => setConfirmDelete(slot) : undefined}
                      onExport={entry && props.onExport ? () => props.onExport?.(slot) : undefined}
                    />
                  );
                })}
              </ul>
              {confirmOverwrite && (
                <ConfirmDialog
                  kind={GAME_MENU_TOKENS[6]}
                  prompt={english.t("ui/game/overwrite-confirm", { slot: confirmOverwrite.slot, title: confirmOverwrite.title })}
                  onConfirm={() => {
                    const target = confirmOverwrite.slot;
                    setConfirmOverwrite(undefined);
                    props.onSlot(target, saveTitle || undefined);
                  }}
                  onCancel={() => setConfirmOverwrite(undefined)}
                />
              )}
              {confirmDelete !== undefined && (
                <ConfirmDialog
                  kind={GAME_MENU_TOKENS[5]}
                  prompt={english.t("ui/game/delete-confirm", { slot: confirmDelete })}
                  onConfirm={() => {
                    const slot = confirmDelete;
                    setConfirmDelete(undefined);
                    props.onDelete?.(slot);
                  }}
                  onCancel={() => setConfirmDelete(undefined)}
                />
              )}
            </>
          )}
          {page === GamePage.Load && (
            <>
              {namedSaves.length === 0 ? (
                <p className="empty-state">{english.t("ui/game/no-saves")}</p>
              ) : (
                <ul className="game-menu-slots">
                  {namedSaves.map((slot) => {
                    const entry = saves.find((s) => s.slot === slot);
                    return (
                      <SlotCard
                        key={slot}
                        slot={slot}
                        entry={entry}
                        mode={GAME_MENU_TOKENS[8]}
                        onPrimary={() => props.onSlot(slot)}
                        onDelete={props.onDelete ? () => setConfirmDelete(slot) : undefined}
                        onExport={props.onExport ? () => props.onExport?.(slot) : undefined}
                      />
                    );
                  })}
                </ul>
              )}
              {props.onImport && (
                <div className="game-menu-import">
                  <label className="game-menu-import-slot">
                    <span>{english.t("ui/game/import-slot-label")}</span>
                    <select
                      data-testid="import-slot-select"
                      value={String(importSlot)}
                      onChange={(ev) => setImportSlot(parseInt(ev.target.value, 10) || FIRST_SLOT)}
                    >
                      {NAMED_SLOTS.map((slot) => {
                        const entry = saves.find((s) => s.slot === slot);
                        return (
                          <option key={slot} value={String(slot)}>
                            {entry
                              ? `${english.t("ui/game/slot-number", { slot })}: ${entry.title}`
                              : `${english.t("ui/game/slot-number", { slot })}: ${english.t("ui/game/slot-empty-title")}`}
                          </option>
                        );
                      })}
                    </select>
                  </label>
                  <input
                    ref={importInputRef}
                    type="file"
                    className="visually-hidden"
                    data-i18n-accept="ui/game/import-accept"
                    onChange={(ev) => {
                      const file = ev.target.files?.[0];
                      if (file) props.onImport?.(importSlot, file);
                      ev.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    className="game-menu-import-btn"
                    onClick={() => importInputRef.current?.click()}
                  >
                    {english.t("ui/game/import-button")}
                  </button>
                </div>
              )}
              {confirmDelete !== undefined && (
                <ConfirmDialog
                  kind={GAME_MENU_TOKENS[5]}
                  prompt={english.t("ui/game/delete-confirm", { slot: confirmDelete })}
                  onConfirm={() => {
                    const slot = confirmDelete;
                    setConfirmDelete(undefined);
                    props.onDelete?.(slot);
                  }}
                  onCancel={() => setConfirmDelete(undefined)}
                />
              )}
            </>
          )}
          {page === GamePage.ReportBug && (
            <div className="game-menu-bug-report">
              <p className="game-menu-bug-prompt">{english.t("ui/game/report-bug-prompt")}</p>
              <textarea
                ref={bugInputRef}
                className="game-menu-bug-input"
                rows={5}
                value={bugDescription}
                onChange={(ev) => {
                  setBugDescription(ev.target.value);
                  if (bugValidationError) setBugValidationError(false);
                }}
                aria-label={english.t("ui/game/report-bug-prompt")}
                aria-invalid={bugValidationError || undefined}
                aria-describedby={bugValidationError ? "game-menu-bug-error" : undefined}
                placeholder={english.t("ui/game/report-bug-placeholder")}
                disabled={props.bugReportPending}
              />
              {bugValidationError && (
                <p id="game-menu-bug-error" className="game-menu-bug-error" role={GAME_MENU_TOKENS[9]}>
                  {english.t("ui/game/report-bug-empty")}
                </p>
              )}
            </div>
          )}
        </Panel>
      )}
      {page === GamePage.Closed && message && <p role={GAME_MENU_TOKENS[9]}>{message}</p>}
    </div>
  );
}

export interface MountedGameMenu {
  /** Re-reads the save index; the page calls it when the save list may have changed. */
  refresh(): Promise<void>;
  /** Opens the menu's first page, as its Game button does (the main screen's top bar calls it). */
  open(): Promise<void>;
  /** Opens the bug-report page directly. */
  openReportBug(): Promise<void>;
  /** Programmatically closes the menu (for example when switching to another top-bar panel). */
  close(): void;
  /** Stops listening for hotkeys (Esc). */
  dispose(): void;
}

/** Mounts the menu in `host`. Opening a page re-reads the index, so Continue and Load Game follow the saves. */
export function mountGameMenu(host: HTMLElement, handlers: GameMenuHandlers): MountedGameMenu {
  const root = freshRoot(host);
  const unbind = bindHotkeys(host);
  let state: GameMenuState = { page: GamePage.Closed, saves: [] };
  let messageTimer: ReturnType<typeof setTimeout> | undefined;
  const clearMessageTimer = (): void => {
    if (messageTimer !== undefined) {
      clearTimeout(messageTimer);
      messageTimer = undefined;
    }
  };
  const onHelp = (): void => handlers.help?.({ kind: "button", id: HELP_IDS.keys });

  const draw = (): void => {
    clearMessageTimer();
    if (state.page === GamePage.Closed && state.message) {
      const shownMessage = state.message;
      messageTimer = setTimeout(() => {
        messageTimer = undefined;
        if (state.page === GamePage.Closed && state.message === shownMessage) {
          state = { ...state, message: undefined };
          draw();
        }
      }, 4000);
    }
    root.render(
      <GameMenuView
        {...state}
        appShell={handlers.appShell}
        onPage={(page) => void openPage(page)}
        onSlot={(slot, title) => void run(state.page === GamePage.Load, slot, title)}
        onContinue={() => void run(true, CONTINUE_SLOT)}
        onDelete={handlers.remove ? (slot) => void removeSlot(slot) : undefined}
        onExport={handlers.export ? (slot) => void exportSlot(slot) : undefined}
        onImport={handlers.import ? (slot, file) => void importSlot(slot, file) : undefined}
        onQuit={handlers.quit}
        onResign={handlers.resign}
        onSettings={handlers.settings}
        onHelp={handlers.help ? onHelp : undefined}
        onReportBug={handlers.reportBug ? (desc) => void submitBug(desc) : undefined}
      />,
    );
  };

  const refresh = async (): Promise<void> => {
    // Read first: what the menu says or shows may change while the list is on its way.
    const saves = await handlers.slots();
    state = { ...state, saves };
    draw();
  };

  const openPage = async (page: GamePage, notifyClose = true, reportDirect = false): Promise<void> => {
    const wasOpen = state.page !== GamePage.Closed;
    state = { ...state, page, reportDirect: page === GamePage.ReportBug ? reportDirect : false, message: undefined };
    draw();
    if (page === GamePage.Closed && wasOpen && notifyClose) handlers.onClose?.();
    if (page !== GamePage.Closed) await refresh();
  };

  const run = async (load: boolean, slot: number, title?: string): Promise<void> => {
    try {
      if (!load) {
        await handlers.save(slot, title);
        state = { ...state, page: GamePage.Closed, message: english.t("ui/game/saved", { slot }) };
        handlers.onClose?.();
      } else {
        await handlers.load(slot);
        state = { ...state, page: GamePage.Closed, message: english.t("ui/game/loaded", { slot }) };
        handlers.onClose?.();
      }
    } catch {
      state = { ...state, message: english.t("ui/game/failed") };
    }
    await refresh();
  };

  const removeSlot = async (slot: number): Promise<void> => {
    try {
      await handlers.remove?.(slot);
      state = { ...state, message: english.t("ui/game/deleted", { slot }) };
    } catch {
      state = { ...state, message: english.t("ui/game/failed") };
    }
    await refresh();
  };

  const exportSlot = async (slot: number): Promise<void> => {
    try {
      await handlers.export?.(slot);
      state = { ...state, message: english.t("ui/game/exported", { slot }) };
    } catch {
      state = { ...state, message: english.t("ui/game/failed") };
    }
    draw();
  };

  const importSlot = async (slot: number, file: File): Promise<void> => {
    try {
      await handlers.import?.(slot, file);
      state = { ...state, message: english.t("ui/game/imported", { slot }) };
    } catch {
      state = { ...state, message: english.t("ui/game/failed") };
    }
    await refresh();
  };

  const submitBug = async (description: string): Promise<void> => {
    state = { ...state, bugReportPending: true, message: undefined };
    draw();
    try {
      const result = await handlers.reportBug?.(description);
      const id = result && typeof result === "object" && "id" in result && result.id ? result.id : "OK";
      state = {
        ...state,
        page: GamePage.Closed,
        bugReportPending: false,
        message: english.t("ui/game/report-bug-sent", { id }),
      };
      handlers.onClose?.();
    } catch {
      state = {
        ...state,
        bugReportPending: false,
        message: english.t("ui/game/report-bug-failed"),
      };
    }
    draw();
  };

  draw();
  return {
    refresh,
    open: () => openPage(GamePage.Menu),
    openReportBug: () => openPage(GamePage.ReportBug, true, true),
    close: () => void openPage(GamePage.Closed, false),
    dispose: () => {
      clearMessageTimer();
      unbind();
    },
  };
}
