// Online join form (T-046): one seat of a game on `mysteries-server`, over the WebSocket. The page shows
// what the server sends and sends the seat's commands; it runs no rules (architecture §1, §7).
// `window.mystJoin` is the hook `e2e/online.spec.ts` uses.
import {
  OnlineCoreClient,
  OnlineSocket,
  seatCities,
  seatUnits,
  submitBugReport,
  BugReportMode,
  type BattleInfoView,
  type BattleView,
  type ConnectionState,
  type DecisionRow,
  type Event,
  type RangedPreviewView,
  type UnitView,
  type Command,
  type LegalActs,
  type MapPieces,
  type SeatConnState,
  type SeatSummary,
  type PathPreview,
  type SeatQuery,
  type ServerMsg,
  type ArmiesView,
  type TreasureRow,
  type SessionReply,
  type TurnStatus,
} from "client-sdk";
import { english } from "i18n";
import { CLIENT_VERSION } from "./version";
import {
  battleQuick,
  mountDefenderChoice,
  mountOnlineBanner,
  mountTurnStatus,
  type MountedDefenderChoice,
  type MountedOnlineBanner,
  type MountedTurnStatus,
  type SeatBannerEntry,
  replyText,
} from "ui";
import { startBattle, type BattleControl, type BattleLink, type BattleDebug } from "./battle";
import { mountOnlineHud, TURN_SLOT_SELECTOR, type OnlineHud } from "./online-hud";
import { mountOnlineMap, type OnlineMapDebug } from "./online-map";
import { resolveServerUrl } from "./lobby";

const CONN_TOKENS = ["connected", "reconnecting", "disconnected"] as const;
const [CONN_CONNECTED, CONN_RECONNECTING, CONN_DISCONNECTED] = CONN_TOKENS;
const SEAT_TOKENS = ["grace", "ai_taken_over", "reclaimed"] as const;
const [SEAT_GRACE, , SEAT_RECLAIMED] = SEAT_TOKENS;
const BATTLE_EVENT_TOKENS = ["BattleEnded", "WizardCreated"] as const;
const [EVENT_BATTLE_ENDED, EVENT_WIZARD_CREATED] = BATTLE_EVENT_TOKENS;

/** What the page has seen since it joined. */
export interface JoinState {
  seat: number;
  units: number[];
  cities: number[];
  /** Accepted inputs (batches) received, the turn ends included. */
  batches: number;
  /** Refusals sent to this seat alone. */
  refused: number;
  /** The reason of the last refusal (the server's error as JSON), or null (T-150). */
  lastRefusal: string | null;
  /** Frames the server answered with BadInput (T-151): their count and the last message. */
  badInputs: number;
  lastBadInput: string | null;
  /** Every event kind the seat has been sent in a batch, in order. */
  seen: { t: string }[];
  /** The turn's state in a simultaneous game (T-049a), as the server last sent it; else null. */
  turn: TurnStatus | null;
}

export interface JoinHook {
  ready: boolean;
  state(): JoinState | null;
  command(cmd: Command): void;
  endTurn(): void;
  /** The seat's units, cities and visible tiles, from its view core (T-046c). */
  mapPieces(): Promise<MapPieces>;
  /** The seat's path for one of its units to a tile, from its view core (T-046c). */
  pathPreview(unit: number, x: number, y: number): Promise<PathPreview | null>;
  /** The battle the seat is in, from its view core (T-046b). */
  battleView(): Promise<BattleView | null>;
  /** The battle acts and movable units the server accepts from the seat now (T-150, design). */
  legalActs(): Promise<LegalActs | null>;
  /** The seat's own state in brief, from its view core (T-151, design). */
  seatSummary(): Promise<SeatSummary>;
  /** The seat's map on the page, drawn from the frames and the view core (T-046e). */
  map: OnlineMapDebug;
  /** The seat's battle screen (T-046g), once it has started. */
  battle?: BattleDebug;
}

declare global {
  interface Window {
    mystJoin?: JoinHook;
  }
}

/** Joins a seat with its server address, game and token (the lobby hands its started game over). */
export type ConnectSeat = (url: string, game: number, token: string) => Promise<void>;

/** Fetches the bundles a game's lock names before a join and returns the lock hash to join with (T-122). */
export type EnsureLock = (serverUrl: string, game: number) => Promise<string | undefined>;

/**
 * The online battle link (T-828b): the view core answers the battle's shape; everything that needs
 * the ruleset (walls, ranged previews, the Auto step, unit views, open decisions) is a query to the
 * server, which holds it. A seat's queries answer for that seat alone.
 */
export interface OnlineBattleLink extends BattleLink {
  /** The acts and movable units the server accepts from the seat now. The replica lacks some of what the act checks read, so it is never asked. */
  legalActs(): Promise<LegalActs | null>;
  /**
   * Feeds the server's answer to the oldest pending send (): a `Batch` resolves it with
   * `undefined` (the battle view still flows through `onMessage`), a `Rejected` resolves it with
   * the refusal so the caller can react. Other messages leave the queue untouched.
   */
  settled(msg: ServerMsg): void;
}

export function onlineBattleLink(
  seat: () => number,
  socket: () => OnlineSocket | undefined,
  view: Pick<OnlineCoreClient, "battleView">,
): OnlineBattleLink {
  const ask = <T>(query: SeatQuery): Promise<T | null> => socket()?.query<T>(query) ?? Promise.resolve(null);
  // Sends awaiting the server's answer, in the order they went out (). The server answers
  // a seat's commands in order, so the first pending send is the one a Batch or Rejected belongs to.
  const pending: { resolve: (reply: SessionReply | undefined) => void }[] = [];
  const settled = (msg: ServerMsg): void => {
    if (msg.t !== "Batch" && msg.t !== "Rejected") return;
    const next = pending.shift();
    if (!next) return;
    // On a socket drop the resolver simply never fires: Auto halts instead of spamming ().
    if (msg.t === "Rejected") next.resolve({ t: "Rejected", error: msg.error });
    else next.resolve(undefined);
  };
  return {
    get seat() {
      return seat();
    },
    send: (s, cmd) => {
      const open = socket();
      if (!open) return Promise.reject(new Error(english.t("join/status/failed")));
      open.command(s, cmd, 0);
      // Resolves with the server's Batch/Rejected for this send, not immediately (),
      // so callers that await the reply never race ahead of the unchanged view.
      return new Promise<SessionReply | undefined>((resolve) => pending.push({ resolve }));
    },
    settled,
    battleView: (s) => view.battleView(s),
    legalActs: () => ask<LegalActs>({ q: "LegalActs" }),
    battleInfo: () => ask<BattleInfoView>({ q: "BattleInfo" }),
    rangedPreview: (_s, attacker, target) => ask<RangedPreviewView>({ q: "RangedPreview", attacker, target }),
    battleAutoStep: () => ask<Command>({ q: "BattleAutoStep" }),
    unitView: (_s, unit) => ask<UnitView>({ q: "UnitView", unit }),
    decisions: () => ask<DecisionRow[]>({ q: "Decisions" }),
    vaultItems: async () => (await ask<ArmiesView>({ q: "Armies" }))?.items ?? null,
    spoils: async (_s, x, y) => {
      const rows = [...((await ask<TreasureRow[]>({ q: "Treasure", plane: 0, x, y })) ?? []), ...((await ask<TreasureRow[]>({ q: "Treasure", plane: 1, x, y })) ?? [])];
      return { rows, items: (await ask<ArmiesView>({ q: "Armies" }))?.items ?? [] };
    },
  };
}

/** What the page does when the seat leaves the game or opens Settings from the game menu. */
export interface JoinHooks {
  leave?(): void;
  settings?(): void;
}

export function mountJoin(ensureLock?: EnsureLock, hooks: JoinHooks = {}): ConnectSeat {
  const log = document.getElementById("join-log")!;
  const lines: string[] = [];
  const status = document.getElementById("join-status")!;
  let socket: OnlineSocket | undefined;
  // The seat's view core, in its own Worker (T-046c, design): it answers the map's questions
  // from the frames the server sends, and runs no rules.
  const view = new OnlineCoreClient(new Worker(new URL("./view.worker.ts", import.meta.url), { type: "module" }));
  // The seat's map (T-046e): terrain from the frames, pieces and paths from the view core. A move
  // picked on the map goes to the server like any other command.
  const mapHost = document.getElementById("join-map")!;
  const map = mountOnlineMap(mapHost, document.getElementById("join-path")!, view, (cmd) => socket?.command(seat, cmd, 0));
  // The seat's battle screen (T-046g, design): T-045's screen on the seat's view. Its acts go to
  // the server like any other command; their results come back as batches, which `onMessage` hands
  // to it with the battle as the view core holds it after each one. It replaces the map while a
  // battle is on, as on the single-player page.
  const joinHudHost = document.getElementById("join-hud")!;
  const joinScreenHost = document.getElementById("join-screen")!;
  const joinPathHost = document.getElementById("join-path")!;
  const setBattleVisible = (active: boolean): void => {
    mapHost.hidden = active;
    joinScreenHost.hidden = active;
    joinPathHost.hidden = active;
    if (active) {
      joinHudHost.setAttribute("data-battle", "");
      mountedHud?.closeOverlays();
    } else joinHudHost.removeAttribute("data-battle");
  };
  const battleLink = onlineBattleLink(
    () => seat,
    () => socket,
    view,
  );
  const battle: Promise<BattleControl> = startBattle(
    battleLink,
    {
      field: document.getElementById("join-battle-field")!,
      panel: document.getElementById("join-battle-panel")!,
      onActive: setBattleVisible,
      turnTimerSecs: 60,
    },
    () => setBattleVisible(false),
  );
  // Battle updates are applied in the order the frames came. Each one's battle view is asked for
  // when its frame is fed to the view core, so it answers the battle right after that frame.
  let battleQueue: Promise<void> = Promise.resolve();
  const toBattle = (answer: Promise<BattleView | null>, apply: (control: BattleControl, now: BattleView | null) => void): void => {
    battleQueue = battleQueue
      .then(async () => {
        const control = await battle;
        apply(control, await answer);
        setBattleVisible(control.active());
      })
      .catch((err) => line(String(err)));
  };
  // What the page knows of the seat. A new connection starts it again.
  let seat = -1;
  // The full game screen (T-828b): top bar, sidebar, game menu, decisions; its commands go to the socket.
  // Mounted at the first snapshot, so the single-player start pays nothing for it.
  const mountHud = (): OnlineHud => mountOnlineHud({
    hosts: {
      screen: document.getElementById("join-screen")!,
      menu: document.getElementById("join-game-menu")!,
      dialogs: document.getElementById("join-dialogs")!,
      unavailable: document.getElementById("join-unavailable")!,
      screens: document.getElementById("join-overlays")!,
    },
    seat: () => seat,
    socket: () => socket,
    summary: (s) => view.seatSummary(s),
    map,
    leave: () => {
      socket?.close();
      socket = undefined;
      restart();
      hooks.leave?.();
    },
    settings: () => hooks.settings?.(),
    reportBug: async (description) => {
      if (!activeServerUrl || activeGameId === undefined) {
        throw new Error(english.t("ui/game/report-bug-failed"));
      }
      return submitBugReport(activeServerUrl, {
        description,
        gameId: activeGameId,
        metadata: {
          mode: BugReportMode.online,
          clientVersion: CLIENT_VERSION,
          seat,
          turn,
          userAgent: typeof navigator !== "undefined" ? navigator.userAgent : undefined,
        },
      });
    },
  });
  let mountedHud: OnlineHud | undefined;
  const hud = {
    refresh: () => (mountedHud ??= mountHud()).refresh(),
    pushEvents: (events: Event[]) => (mountedHud ??= mountHud()).pushEvents(events),
    setTurn: (nextTurn: TurnStatus | null) => (nextTurn ? (mountedHud ??= mountHud()) : mountedHud)?.setTurn(nextTurn),
    reset: () => mountedHud?.reset(),
    refused: (text: string) => mountedHud?.screen.toast?.(text, true, false),
  };
  let joined = false;
  let units = seatUnits();
  let cities = seatCities();
  let batches = 0;
  let refused = 0;
  let lastRefusal: string | null = null;
  let badInputs = 0;
  let lastBadInput: string | null = null;
  let seen: { t: string }[] = [];
  // The simultaneous turn (T-049a, design): the server's last turn status, and the timer's
  // deadline for that turn. The timer runs from the turn's start, which this page learns of when
  // the status for the turn number first arrives; a later status of the same turn keeps it.
  let turn: TurnStatus | null = null;
  let activeServerUrl: string | undefined;
  let activeGameId: number | undefined;
  let deadline: { turn: number; at: number } | null = null;
  let connState: ConnectionState | null = null;
  interface TrackedSeat {
    seat: number;
    state: SeatConnState;
    graceSecs: number | null;
    expiresAt: number | null;
  }
  const seatStatuses = new Map<number, TrackedSeat>();
  const seatWizards = new Map<number, number>();
  let pendingDefender: { battle: number; defender: number; deadline: number } | null = null;
  const noteEvents = (events: Event[]): void => {
    for (const e of events) {
      if (e.kind.t === EVENT_WIZARD_CREATED) seatWizards.set(e.kind.seat, e.kind.wizard);
    }
  };
  const bannerHost = document.getElementById("join-online-banner");
  const onlineBanner: MountedOnlineBanner | undefined = bannerHost ? mountOnlineBanner(bannerHost) : undefined;
  const drawBanner = () => {
    if (!onlineBanner) return;
    const now = Date.now();
    const seats: SeatBannerEntry[] = [];
    for (const [id, entry] of seatStatuses.entries()) {
      if (entry.state === SEAT_RECLAIMED && entry.expiresAt !== null && entry.expiresAt <= now) {
        seatStatuses.delete(id);
        continue;
      }
      const graceSecs =
        entry.state === SEAT_GRACE && entry.expiresAt !== null
          ? Math.max(0, Math.ceil((entry.expiresAt - now) / 1000))
          : entry.graceSecs;
      seats.push({ seat: entry.seat, state: entry.state, graceSecs, wizard: seatWizards.get(entry.seat) });
    }
    seats.sort((a, b) => a.seat - b.seat);
    onlineBanner.update({ connection: connState, seats });
  };
  const defenderHost = document.getElementById("join-defender-choice");
  const defenderChoice: MountedDefenderChoice | undefined = defenderHost
    ? mountDefenderChoice(defenderHost, {
        onTactical: () => {
          pendingDefender = null;
          drawDefender();
        },
        onQuick: () => {
          if (!pendingDefender || !socket || seat < 0) return;
          socket.command(seat, battleQuick(pendingDefender.battle, 0), 0);
          pendingDefender = null;
          drawDefender();
        },
      })
    : undefined;
  const drawDefender = () => {
    if (!defenderChoice) return;
    if (!pendingDefender) return defenderChoice.update(null);
    const left = Math.max(0, Math.ceil((pendingDefender.deadline - Date.now()) / 1000));
    if (left <= 0) {
      pendingDefender = null;
      return defenderChoice.update(null);
    }
    defenderChoice.update({
      battle: pendingDefender.battle,
      defender: pendingDefender.defender,
      defenderWizard: seatWizards.get(pendingDefender.defender),
      isDefender: pendingDefender.defender === seat,
      secondsLeft: left,
    });
  };
  // The turn status lives in the top bar's slot, which the screen renders on its first draw.
  let turnPanel: MountedTurnStatus | undefined;
  const drawTurn = () => {
    if (!turnPanel) {
      const slot = document.getElementById(TURN_SLOT_SELECTOR);
      if (!slot) return;
      turnPanel = mountTurnStatus(slot, () => socket?.ready());
    }
    if (!turn || !joined) return turnPanel.update(null);
    const left = deadline ? Math.max(0, Math.ceil((deadline.at - Date.now()) / 1000)) : null;
    turnPanel.update({
      turn: turn.turn,
      seats: turn.acting.map((s) => ({ seat: s, ready: !turn!.awaiting.includes(s) })),
      secondsLeft: left,
      canReady: turn.awaiting.includes(seat),
    });
  };
  setInterval(() => {
    drawTurn();
    drawBanner();
    drawDefender();
  }, 1000);
  const hudHost = document.getElementById("join-hud")!;
  const joinMapHint = document.getElementById("join-map-hint");
  const setJoinedVisible = (visible: boolean): void => {
    hudHost.hidden = !visible;
    log.hidden = !visible;
    if (joinMapHint) joinMapHint.hidden = !visible;
    joinPathHost.hidden = !visible;
  };
  setJoinedVisible(false);
  const restart = () => {
    setJoinedVisible(false);
    seat = -1;
    joined = false;
    units = seatUnits();
    cities = seatCities();
    batches = 0;
    refused = 0;
    lastRefusal = null;
    badInputs = 0;
    lastBadInput = null;
    seen = [];
    turn = null;
    deadline = null;
    connState = null;
    seatStatuses.clear();
    seatWizards.clear();
    pendingDefender = null;
    // A stale battle (finished results or mid-log) clears with the session; its queued log lines
    // must not leak into the next join ().
    void battle.then((c) => c.sync(null));
    hud.setTurn(null);
    hud.reset();
    drawTurn();
    drawBanner();
    drawDefender();
  };

  const line = (text: string) => {
    lines.push(text);
    log.textContent = lines.join("\n");
  };

  const onMessage = (msg: ServerMsg, bytes: Uint8Array) => {
    if (msg.t === "Snapshot") {
      joined = true;
      setJoinedVisible(true);
      seat = msg.seat;
      units.addSnapshot(msg);
      cities.addSnapshot(msg);
      void view.snapshot(msg.seat, bytes).catch((err) => line(String(err)));
      map.snapshot(msg);
      toBattle(view.battleView(msg.seat), (control, now) => control.sync(now));
      hud.refresh();
      line(english.t("join/line/snapshot", { seat, units: units.list().length, cities: cities.list().length }));
      drawTurn();
    } else if (msg.t === "Batch") {
      // Answers the oldest pending battle send so anything awaiting it (Auto) proceeds ().
      battleLink.settled(msg);
      batches++;
      noteEvents(msg.events);
      units.apply(msg.patch.ops);
      cities.apply(msg.patch.ops);
      void view.batch(bytes).catch((err) => line(String(err)));
      map.batch(msg);
      toBattle(view.battleView(seat), (control, now) => control.advance(now, msg.events));
      hud.pushEvents(msg.events);
      hud.refresh();
      for (const e of msg.events) seen.push(e.kind);
      if (
        pendingDefender &&
        msg.events.some((e) => e.kind.t === EVENT_BATTLE_ENDED && e.kind.battle === pendingDefender!.battle)
      ) {
        pendingDefender = null;
        drawDefender();
      }
      line(english.t("join/line/batch", { seq: msg.seq, events: msg.events.length, changes: msg.patch.ops.length }));
    } else if (msg.t === "Missed") {
      const replayed = msg.entries.flatMap((entry) => entry.events);
      if (replayed.length > 0) {
        noteEvents(replayed);
        hud.pushEvents(replayed);
        for (const e of replayed) seen.push(e.kind);
        hud.refresh();
      }
    } else if (msg.t === "SeatStatus") {
      const secs = msg.grace_secs ?? null;
      const expiresAt =
        msg.state === SEAT_GRACE && secs !== null
          ? Date.now() + secs * 1000
          : msg.state === SEAT_RECLAIMED
            ? Date.now() + 5000
            : null;
      seatStatuses.set(msg.seat, { seat: msg.seat, state: msg.state, graceSecs: secs, expiresAt });
      drawBanner();
    } else if (msg.t === "DefenderChoice") {
      pendingDefender = { battle: msg.battle, defender: msg.defender, deadline: Date.now() + msg.secs * 1000 };
      drawDefender();
    } else if (msg.t === "Rejected") {
      // Resolves the oldest pending battle send with the refusal so Auto stops ().
      battleLink.settled(msg);
      refused++;
      const reason = JSON.stringify(msg.error);
      lastRefusal = reason;
      line(english.t("join/line/refused", { reason }));
      // A refusal comes to this seat alone: shown on the battle screen too while a battle is on.
      toBattle(Promise.resolve(null), (control) => {
        if (control.active()) control.refused(reason);
        else hud.refused(replyText({ t: "Rejected", error: msg.error } as SessionReply));
      });
    } else if (msg.t === "BadInput") {
      badInputs++;
      lastBadInput = msg.message;
      line(english.t("join/line/bad", { message: msg.message }));
    } else if (msg.t === "Turn") {
      if (deadline?.turn !== msg.turn) deadline = { turn: msg.turn, at: Date.now() + msg.timer_secs * 1000 };
      turn = msg;
      hud.setTurn(msg);
      drawTurn();
    }
  };

  // Joins a seat with its token. The form shows the seat joined; the lobby calls this once its game
  // has started (T-053a).
  const connectTo = async (url: string, game: number, token: string) => {
    socket?.close();
    restart();
    activeServerUrl = url;
    activeGameId = game;
    lines.length = 0;
    log.textContent = "";
    status.textContent = english.t("join/status/connecting");
    document.getElementById("join-section")?.removeAttribute("data-idle");
    const urlInput = document.getElementById("join-url") as HTMLInputElement | null;
    const gameInput = document.getElementById("join-game") as HTMLInputElement | null;
    const tokenInput = document.getElementById("join-token") as HTMLInputElement | null;
    if (urlInput) urlInput.value = url;
    if (gameInput) gameInput.value = String(game);
    if (tokenInput) tokenInput.value = token;
    try {
      const lock = await ensureLock?.(url, game);
      socket = await OnlineSocket.open(url, game, token, onMessage, {
        lock,
        onState: (nextState) => {
          connState = nextState;
          if (nextState === CONN_CONNECTED) status.textContent = english.t("join/status/joined");
          else if (nextState === CONN_RECONNECTING) status.textContent = english.t("join/status/reconnecting");
          else if (nextState === CONN_DISCONNECTED) status.textContent = english.t("join/status/disconnected");
          drawBanner();
        },
      });
      status.textContent = english.t("join/status/joined");
    } catch {
      status.textContent = english.t("join/status/failed");
    }
  };

  const connect = () =>
    connectTo(
      resolveServerUrl(),
      Number((document.getElementById("join-game") as HTMLInputElement).value),
      (document.getElementById("join-token") as HTMLInputElement).value,
    );

  document.getElementById("join-connect")!.addEventListener("click", () => void connect());

  window.mystJoin = {
    ready: true,
    state: () =>
      joined
        ? {
            seat,
            units: units.list(),
            cities: cities.list(),
            batches,
            refused,
            lastRefusal,
            badInputs,
            lastBadInput,
            seen: [...seen],
            turn,
          }
        : null,
    command: (cmd) => {
      if (!socket) throw new Error(english.t("join/status/failed"));
      socket.command(seat, cmd, 0);
    },
    endTurn: () => socket?.ready(),
    mapPieces: () => view.mapPieces(seat),
    pathPreview: (unit, x, y) => view.pathPreview(seat, unit, x, y),
    battleView: () => view.battleView(seat),
    legalActs: () => battleLink.legalActs(),
    seatSummary: () => view.seatSummary(seat),
    map: map.debug,
  };
  void battle.then((control) => {
    if (window.mystJoin) window.mystJoin.battle = control.debug;
  });
  return connectTo;
}
