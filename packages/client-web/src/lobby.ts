// The lobby page (T-053a, T-892): the controller behind `ui`'s lobby screen. It makes the HTTP calls
// (client-sdk's `LobbyClient`), keeps the display name, the one server address and the seat token in
// IndexedDB, polls the open games, hands the seat over to the join page when its game starts (the
// game leaves the open list), and builds the invite links of a game it created. It runs no rules:
// the server checks every request.
import { DEFAULT_LOBBY_URL, LobbyClient, LobbyError, LobbyTokens, inviteLink, openLobbyStore, type LobbyServerStatus, type LobbyStore, type OpenGameOptions, type OpenRow, type StoredSeat } from "client-sdk";
import { english } from "i18n";
import { mountLobby, type LobbyState } from "ui";
import type { ConnectSeat } from "./join";

const POLL_MS = 1000;

// The server status tokens (T-892): protocol values, not user-facing strings.
const SERVER_CHECKING_TOKENS: LobbyServerStatus[] = ["checking"];
const SERVER_REACHABLE_TOKENS: LobbyServerStatus[] = ["reachable"];
const SERVER_UNREACHABLE_TOKENS: LobbyServerStatus[] = ["unreachable"];
const SERVER_CHECKING: LobbyServerStatus = SERVER_CHECKING_TOKENS[0];
const SERVER_REACHABLE: LobbyServerStatus = SERVER_REACHABLE_TOKENS[0];
const SERVER_UNREACHABLE: LobbyServerStatus = SERVER_UNREACHABLE_TOKENS[0];

function errorText(error: unknown): string {
  if (error instanceof LobbyError) return english.t("ui/lobby/error", { message: error.message });
  return english.t("ui/lobby/unreachable");
}

export interface LobbyHandle {
  /** Enables or pauses active-route polling; entering Lobby triggers an immediate refresh (T-921). */
  setActive(active: boolean): void;
  /** Manually refreshes open games once. */
  refresh(): Promise<void>;
  /** Stops polling and removes listeners. */
  dispose(): void;
}

/**
 * Resolves the multiplayer server base URL ().
 * Defaults to the hosting server (`window.location.origin`), with an optional `?server=` query
 * parameter override for local dev/tests.
 */
export function resolveServerUrl(
  search: string = typeof window !== "undefined" ? window.location.search : "",
  origin: string = typeof window !== "undefined" ? window.location.origin : "",
): string {
  const override = new URLSearchParams(search).get("server")?.trim();
  if (override) return override;
  if (origin && origin !== "null") return origin;
  return DEFAULT_LOBBY_URL;
}

/**
 * Mounts the lobby in `host`, talking to the hosting server (or `?server=` override).
 * `connect` joins a started game; `onBack` returns to the previous menu.
 */
export async function mountLobbyPage(
  host: HTMLElement,
  connect: ConnectSeat,
  onBack?: () => void,
  store?: LobbyStore,
  options?: { active?: boolean; serverUrl?: string },
): Promise<LobbyHandle> {
  const db = store ?? (await openLobbyStore());
  const stored = await db.account();
  const seat0 = await db.seat();
  const serverUrl = options?.serverUrl ?? resolveServerUrl();
  const state: LobbyState = {
    name: stored?.name ?? "",
    serverStatus: SERVER_CHECKING,
    rows: [],
    waiting: null,
    invites: null,
    message: null,
  };
  let held: StoredSeat | null = seat0;
  const view = mountLobby(host, {
    onSaveName: (name, password) => void saveName(name, password),
    onRetry: () => void checkServer(),
    onRefresh: () => void refresh(),
    onCreate: (options) => void create(options),
    onClaim: (game, seat) => void claim(game, seat),
    onCopyInvite: (url) => void copyInvite(url),
    onLeaveWaiting: () => void leaveWaiting(),
    onManualJoin: (game, token) => void connect(serverUrl, game, token),
    onBack,
  });
  const client = () => new LobbyClient(serverUrl);
  const paint = () => view.update(state);

  /** T-892: does the server answer? The status dot and the disabled forms follow. */
  const checkServer = async () => {
    state.serverStatus = SERVER_CHECKING;
    state.message = null;
    paint();
    try {
      state.rows = await client().listGames();
      state.serverStatus = SERVER_REACHABLE;
    } catch {
      state.serverStatus = SERVER_UNREACHABLE;
    }
    paint();
  };

  const copyInvite = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      state.message = english.t("ui/lobby/invite/copied");
    } catch {
      state.message = english.t("ui/lobby/unreachable");
    }
    paint();
  };

  const saveName = async (name: string, password: string) => {
    if (!name) {
      state.message = english.t("ui/lobby/name-needed");
      return paint();
    }
    try {
      // A taken name means the account exists: sign in to it with the password.
      const account = await client()
        .createAccount(name, password)
        .catch((error: unknown) => {
          if (error instanceof LobbyError && error.status === 409) return client().login(name, password);
          throw error;
        });
      await db.saveAccount({ name, token: account.token });
      state.name = name;
      state.message = null;
    } catch (error) {
      state.message = errorText(error);
    }
    paint();
  };

  /** The stored account's token, or null with the message set when no name is saved yet. */
  const token = async (): Promise<string | null> => {
    const account = await db.account();
    if (!account) state.message = english.t("ui/lobby/name-needed");
    return account?.token ?? null;
  };

  const refresh = async () => {
    try {
      state.rows = await client().listGames();
      state.serverStatus = SERVER_REACHABLE;
      if (state.message === english.t("ui/lobby/unreachable")) {
        state.message = null;
      }
    } catch (error) {
      state.serverStatus = SERVER_UNREACHABLE;
      state.message = error instanceof LobbyError ? errorText(error) : null;
      return paint();
    }
    if (held) {
      const row: OpenRow | null = state.rows.find((r) => r.game === held!.game) ?? null;
      if (row) {
        state.waiting = { game: held.game, seat: held.seat, row };
      } else {
        // The game left the open list: it has started, and this browser holds one of its seats.
        const started = held;
        held = null;
        syncPolling();
        state.waiting = null;
        await db.dropSeat();
        state.message = english.t("ui/lobby/waiting/started");
        void connect(serverUrl, started.game, started.token);
      }
    }
    paint();
  };

  const create = async (options: Omit<OpenGameOptions, "seed">) => {
    const accountToken = await token();
    if (!accountToken) return paint();
    try {
      const seed = Math.floor(Math.random() * 2 ** 31);
      const game = await client().openGame(accountToken, { ...options, seed });
      // T-892: one invite link per human seat of the game this page created. The seat token comes
      // from the claim: the host claims its first human seat, and the other seats' tokens arrive
      // with the join flow, so only that seat has a link until then.
      const first = options.seats.indexOf(LobbyTokens.kind.human);
      if (first >= 0) {
        await claimed(accountToken, game, first);
        state.invites = [{ seat: first, url: inviteLink(window.location.origin, serverUrl, game, held!.token) }];
      }
    } catch (error) {
      state.message = errorText(error);
    }
    await refresh();
  };

  const claimed = async (accountToken: string, game: number, seat: number) => {
    const claim = await client().claimSeat(accountToken, game, seat);
    held = { game, seat: claim.seat, token: claim.token };
    syncPolling();
    await db.saveSeat(held);
    state.message = null;
  };

  const claim = async (game: number, seat: number) => {
    const accountToken = await token();
    if (!accountToken) return paint();
    try {
      await claimed(accountToken, game, seat);
    } catch (error) {
      state.message = errorText(error);
    }
    await refresh();
  };

  const leaveWaiting = async () => {
    if (!held) return;
    const accountToken = await token();
    if (!accountToken) return paint();
    const leaving = held;
    try {
      await client().unclaimSeat(accountToken, leaving.game, leaving.seat);
    } catch (error) {
      if (!(error instanceof LobbyError && error.status === 404)) {
        state.message = errorText(error);
        return paint();
      }
    }
    held = null;
    syncPolling();
    state.waiting = null;
    state.invites = null;
    await db.dropSeat();
    await refresh();
  };

  let active = options?.active ?? false;
  let disposed = false;
  let timer: ReturnType<typeof setInterval> | undefined;

  const stopTimer = (): void => {
    if (timer !== undefined) {
      clearInterval(timer);
      timer = undefined;
    }
  };

  const syncPolling = (): void => {
    const visible = typeof document === "undefined" || !document.hidden;
    if (!disposed && (active || held !== null) && visible) {
      if (timer === undefined) {
        timer = setInterval(() => void refresh(), POLL_MS);
      }
    } else {
      stopTimer();
    }
  };

  const onVisibilityChange = (): void => {
    if (!disposed && (active || held !== null) && !document.hidden) {
      void refresh();
    }
    syncPolling();
  };

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibilityChange);
  }

  const setActive = (next: boolean): void => {
    if (disposed) return;
    const becameActive = next && !active;
    active = next;
    if (becameActive) {
      if (typeof document === "undefined" || !document.hidden) {
        void refresh();
      }
    }
    syncPolling();
  };

  const dispose = (): void => {
    disposed = true;
    stopTimer();
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    }
  };

  // Initial paint uses cached/default state; server polling only starts when Lobby is the active route (T-921).
  paint();
  if (active) {
    if (typeof document === "undefined" || !document.hidden) {
      await refresh();
    }
    syncPolling();
  }

  return { setActive, refresh, dispose };
}
