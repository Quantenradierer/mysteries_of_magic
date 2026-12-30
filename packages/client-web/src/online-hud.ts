// The online seat's game screen (T-828b): the single-player top bar, sidebar and modals on the seat's
// own view. Every command goes to the server through the seat's socket; the numbers come from the
// view core's seat summary and the map's drawn model; what needs the ruleset (open decisions) is a
// server query. The screens that need the game's content (Magic, Spells, Armies, Cities, Wizards, the
// City panel) are server queries too (T-850, design); the plane button and key switch the map's plane (T-849).
import { builders, type ArmiesView, type CitiesOverviewView, type Command, type DecisionRow, type Event, type MagicView, type OnlineMapModel, type Piece, type SeatQuery, type SeatSummary, type SessionReply, type SpellsView, type TaxView, type TileRef, type TreasureRow, type TurnStateView, type TurnStatus, type UnitCard } from "client-sdk";
import { english } from "i18n";
import { terrainColour } from "renderer";
import { goldNet, heroLevelDetail, manaNet, mountDialogs, mountGameMenu, mountScreen, nameOf, nextTotals, progressLines, rememberCityName, rememberUnits, TopScreen, TurnLog, waitingItems, type NewsPlace, type Ownership, type WaitingItem, type Minimap, type MountedScreen, type Notice, type Selection, type TotalsMemory, type TurnUiMode, type ViewAction } from "ui";
import { idleUnits, placeName, stackOrders } from "./realm-facts";
import { CUE, emitSfx } from "./sfx-bus";
import { takeCoveredSpoils } from "./spoils";
import { mountOnlineScreens } from "./online-screens";

/** The id of the top bar slot the turn status mounts in. */
export const TURN_SLOT_SELECTOR = "join-turn";
const TURN_MODE_TOKENS = ["sequential", "concurrent"] as const;
const SEPARATOR_TOKENS = [", "] as const;

/** The parts of the seat's connection the screen uses (the page's socket, or a test's). */
export interface HudSocket {
  command(seat: number, cmd: Command, turn: number): void;
  ready(): void;
  query<T>(query: SeatQuery): Promise<T | null>;
}

export interface HudMap {
  onDrawn(listener: (model: OnlineMapModel, selected: Piece | undefined) => void): void;
  /** While surveying, a click or the pointer reports its square here; true keeps the click from the map. */
  setInspector?(inspector: ((plane: number, x: number, y: number) => boolean) | undefined): void;
  /** Closes an open city dialog on a map click; true keeps the click from the map. */
  setDismissCity?(dismiss: (() => boolean) | undefined): void;
  centreOn(x: number, y: number): void;
  /** Brings a point, in tiles with fractions, smoothly to the middle of the view (the minimap). */
  glideTo?(x: number, y: number): void;
  /** The held scroll keys move the map without steps; false when it cannot do that. */
  steer?(dx: number, dy: number): boolean;
  scrollBy(dx: number, dy: number, page?: boolean): void;
  scrollToEdge(east: boolean, width: number): void;
  /** Shows the next plane. */
  togglePlane(): void;
  /** One plane's model, whichever is on show. */
  modelOf(plane: number): OnlineMapModel | undefined;
  /** Shows a square of any plane in the middle of the view (a news line's "Show"). */
  showPlace?(plane: number, x: number, y: number): void;
  /** Selects a unit's stack and centres on it ("Next unit"). */
  selectUnit?(unit: number): void;
  /** A click on a stack slot: the unit joins or leaves the active stack (T-842). */
  toggleUnit?(unit: number): void;
  /** The active units of the selected stack, in id order (T-842). */
  activeUnits?(): number[];
  /** The previewed path of the selection, if any (the HUD's Go To). */
  path?(): TileRef[] | undefined;
  /** Current camera heading in radians; 0 looks north. */
  heading?(): number;
  /** Notifies when the camera view (pan, zoom, heading) changes. */
  onView?(listener: () => void): void;
}

export interface HudHosts {
  screen: HTMLElement;
  menu: HTMLElement;
  dialogs: HTMLElement;
  unavailable: HTMLElement;
  /** Where the empire screens' hosts go (T-850). */
  screens: HTMLElement;
}

export interface HudDeps {
  hosts: HudHosts;
  seat(): number;
  socket(): HudSocket | undefined;
  summary(seat: number): Promise<SeatSummary>;
  map: HudMap;
  /** Leaves the game for the lobby. */
  leave(): void;
  /** Opens the Settings page. */
  settings(): void;
  /** Submits a bug report with the current online game state. */
  reportBug?(description: string): Promise<{ id: string } | void>;
}

export interface OnlineHud {
  /** Re-reads the seat's state and its open decisions; the page calls it after each frame. */
  refresh(): void;
  /** Pushes incoming server batch events into the turn log and online announcements (T-828b). */
  pushEvents(events: Event[]): void;
  /** Updates the HUD with the latest concurrent turn status (`T-896`). */
  setTurn(status: TurnStatus | null): void;
  /** Clears buffered turn log entries and announcements when starting a new session. */
  reset(): void;
  /** Closes any open top screen and city panel (e.g. when entering a battle). */
  closeOverlays(): void;
  screen: MountedScreen;
  dispose(): void;
}

const OK_REPLY = { t: "Ok" } as unknown as SessionReply;

/** The minimap of the shown plane: each known tile in its terrain colour, the rest `null` (WLD-05). */
export function minimapOf(model: OnlineMapModel, heading = 0): Minimap {
  const tiles: (number | null)[] = [];
  for (let i = 0; i < model.width * model.height; i++) {
    const value = model.terrain.get(i);
    tiles.push(value === undefined ? null : terrainColour(value, model.plane));
  }
  return { width: model.width, height: model.height, tiles, heading };
}

export function mountOnlineHud(deps: HudDeps): OnlineHud {
  let model: OnlineMapModel | undefined;
  let selected: Piece | undefined;
  let memory: TotalsMemory | undefined;
  let gone = false;
  const log = new TurnLog();
  let currentDecisions: DecisionRow[] = [];
  const notices: Notice[] = [];
  let lastWizard: number | undefined;
  const knownUnitRecords = new Map<number, string>();
  let turnStatus: TurnStatus | null = null;
  let turnState: TurnStateView | null = null;
  let lastSelection: Selection = {};
  let lastSummary: SeatSummary | undefined;
  const enchantments = new Map<number, string>();
  // The first screen after joining shows no old news; from then on a turn that brought some opens it (UX-09).
  let turnBegan = false;

  const computeTurnUi = (
    seat: number,
  ): { mover: string; turnMode: TurnUiMode; uiDisabled: boolean; waitingForOthers: boolean } => {
    const concurrent = turnStatus !== null || turnState?.mode === TURN_MODE_TOKENS[1];
    if (concurrent) {
      const acting = turnStatus?.acting ?? turnState?.acting ?? [];
      const awaiting = turnStatus?.awaiting ?? turnState?.awaiting ?? [];
      const waitingForOthers = acting.includes(seat) && !awaiting.includes(seat);
      const allReady = acting.length > 0 && awaiting.length === 0;
      const mover = allReady
        ? english.t("ui/mover/resolving")
        : awaiting.length > 0 && awaiting.length < acting.length
          ? english.t("ui/mover/waiting", {
              movers: awaiting.map((s) => english.t("ui/mover/seat", { seat: s + 1 })).join(SEPARATOR_TOKENS[0]),
            })
          : english.t("ui/mover/all");
      return {
        mover,
        turnMode: TURN_MODE_TOKENS[1],
        uiDisabled: allReady,
        waitingForOthers,
      };
    }
    const active = turnState ? turnState.active : seat;
    const mover = active !== null ? english.t("ui/mover/seat", { seat: active + 1 }) : english.t("ui/mover/ai");
    return {
      mover,
      turnMode: TURN_MODE_TOKENS[0],
      uiDisabled: turnState !== null && active !== seat,
      waitingForOthers: false,
    };
  };

  const cities = (): (NewsPlace & { id: number })[] => [0, 1].flatMap((plane) => (deps.map.modelOf(plane)?.cities ?? []).map((c) => ({ id: c.id, plane, x: c.x, y: c.y })));
  const near = (at: NewsPlace): string => placeName(at, cities(), model?.width ?? 0);
  const placeOf = ({ city, unit }: { city?: number; unit?: number }): NewsPlace | undefined => {
    for (const plane of [0, 1]) {
      const of = deps.map.modelOf(plane);
      const piece = city !== undefined ? of?.cities.find((c) => c.id === city) : of?.units.find((u) => u.id === unit);
      if (piece) return { plane, x: piece.x, y: piece.y };
    }
    return undefined;
  };
  const named = (records: Map<number, string>, id: number): string | undefined => {
    const record = records.get(id);
    return record === undefined ? undefined : nameOf(record);
  };
  const showNews = (): void => {
    const began = turnBegan;
    turnBegan = false;
    screen.setNews(log.all(), began ? { open: log.worthTelling(log.current()) } : {});
  };

  const showDialogs = (): void => {
    if (deps.hosts.screen.hidden) return;
    dialogs.show({
      decisions: currentDecisions,
      notices: [...notices],
      near,
      gold: lastSelection.totals?.gold,
      goldPerTurn: lastSelection.totals?.goldChange,
    });
  };

  const send = (cmd: Command): Promise<SessionReply> => {
    const socket = deps.socket();
    if (!socket) return Promise.reject(new Error(english.t("join/status/failed")));
    if (cmd.t === builders.EndTurn().t) {
      const seat = deps.seat();
      log.closing();
      if (seat >= 0) {
        const concurrent = turnStatus !== null || turnState?.mode === TURN_MODE_TOKENS[1];
        if (concurrent) {
          if (turnStatus) {
            turnStatus = { ...turnStatus, awaiting: turnStatus.awaiting.filter((s) => s !== seat) };
          }
          if (turnState) {
            turnState = { ...turnState, awaiting: turnState.awaiting.filter((s) => s !== seat) };
          }
        } else if (turnState) {
          const idx = turnState.acting.indexOf(seat);
          const nextSeat = idx >= 0 && idx + 1 < turnState.acting.length ? turnState.acting[idx + 1] : null;
          turnState = {
            ...turnState,
            active: nextSeat,
            awaiting: turnState.awaiting.filter((s) => s !== seat),
          };
        } else {
          turnState = { mode: TURN_MODE_TOKENS[0], active: null, acting: [], awaiting: [] };
        }
        screen.update({ ...lastSelection, ...computeTurnUi(seat) });
      }
      socket.ready();
    } else socket.command(deps.seat(), cmd, 0);
    return Promise.resolve(OK_REPLY);
  };

  const hideNotice = () => {
    notice.replaceChildren();
    deps.hosts.unavailable.hidden = true;
  };
  const closeNotice = () => {
    hideNotice();
    screen.setOpen(undefined);
  };
  const showNotice = () => {
    const text = document.createElement("p");
    Object.assign(text, { role: "status" });
    text.textContent = english.t("join/hud/unavailable");
    const close = document.createElement("button");
    Object.assign(close, { type: "button" });
    close.textContent = english.t("join/hud/close");
    close.addEventListener("click", closeNotice);
    notice.replaceChildren(text, close);
    deps.hosts.unavailable.hidden = false;
  };
  const notice = deps.hosts.unavailable;
  notice.hidden = true;

  const menu = mountGameMenu(deps.hosts.menu, {
    slots: async () => [],
    save: () => Promise.reject(new Error(english.t("join/hud/save-unavailable"))),
    load: () => Promise.reject(new Error(english.t("join/hud/save-unavailable"))),
    quit: deps.leave,
    // T-848: resigning tells the server, then leaves for the lobby.
    resign: () => {
      void send(builders.Resign());
      deps.leave();
    },
    settings: deps.settings,
    reportBug: deps.reportBug,
    onClose: () => screen.setOpen(undefined),
  });
  const dialogs = mountDialogs(
    deps.hosts.dialogs,
    send,
    (index) => {
      notices.splice(index, 1);
      showDialogs();
    },
  );

  // The empire screens answer from the server's seat queries; the top bar owns which is open.
  const screens = mountOnlineScreens({
    container: deps.hosts.screens,
    socket: () => deps.socket(),
    send,
    close: () => {
      screen.setOpen(undefined);
      screens.open(undefined);
    },
    openArmies: () => {
      screen.setOpen(TopScreen.Armies);
      screens.open(TopScreen.Armies);
    },
    planes: () => ({ plane: model?.plane ?? 0, other: otherPlane() }),
    seats: () => lastSummary?.seats ?? 1,
    selectUnit: (unit) => deps.map.selectUnit?.(unit),
    showPlace: (at) => showPlace(at),
    world: async (plane) => {
      const of = deps.map.modelOf(plane) ?? model;
      if (!of) throw new Error(english.t("ui/status/not-ready"));
      return { minimap: minimapOf(of), cities: of.cities.map((c) => ({ x: c.x, y: c.y, mine: c.mine })) };
    },
  });
  const screen = mountScreen(deps.hosts.screen, send, {
    statusId: TURN_SLOT_SELECTOR,
    onGame: () => void menu.open(),
    onGameClose: () => menu.close(),
    onReportBug: deps.reportBug ? () => void menu.openReportBug() : undefined,
    onScreen: (next, part) => {
      if (next === TopScreen.Game) {
        hideNotice();
        screens.open(undefined);
        return;
      }
      if (next === undefined) {
        hideNotice();
        screens.open(undefined);
        return;
      }
      hideNotice();
      screens.open(next, part);
    },
    onWaiting: (item) => void goTo(item),
    onNextUnit: (quiet, unitId) => nextUnit(quiet, unitId),
    onCentre: (x, y, plane) => (plane === undefined ? deps.map.centreOn(x, y) : showPlace({ plane, x, y })),
    onGlide: (x, y) => (deps.map.glideTo ? deps.map.glideTo(x, y) : deps.map.centreOn(Math.floor(x), Math.floor(y))),
    onSteer: (dx, dy) => deps.map.steer?.(dx, dy) ?? false,
    onView: (action: ViewAction) => {
      const m = deps.map;
      switch (action) {
        case "centre":
          if (selected) m.centreOn(selected.x, selected.y);
          return;
        case "scrollLeft":
          return m.scrollBy(-1, 0);
        case "scrollRight":
          return m.scrollBy(1, 0);
        case "scrollUp":
          return m.scrollBy(0, -1);
        case "scrollDown":
          return m.scrollBy(0, 1);
        case "scrollPageUp":
          return m.scrollBy(0, -1, true);
        case "scrollPageDown":
          return m.scrollBy(0, 1, true);
        case "scrollHome":
          return m.scrollToEdge(false, model?.width ?? 0);
        case "scrollEnd":
          return m.scrollToEdge(true, model?.width ?? 0);
        case "plane":
          return m.togglePlane();
        default:
          return;
      }
    },
    onToggleUnit: (unit) => deps.map.toggleUnit?.(unit),
  });

  const showPlace = (at: NewsPlace): void => {
    if (at.plane !== (model?.plane ?? 0) && deps.map.showPlace) deps.map.showPlace(at.plane, at.x, at.y);
    else deps.map.centreOn(at.x, at.y);
  };
  const otherPlane = (): boolean => (lastSummary?.planes ?? 1) > 1 && [0, 1].every((plane) => (deps.map.modelOf(plane)?.terrain.size ?? 0) > 0);
  const nextUnit = (quiet = false, unitId?: number): void => {
    const idle = idleUnits(lastSummary?.units ?? []);
    if (idle.length === 0) return quiet ? undefined : screen.toast?.(english.t("ui/stack/all-moved"));
    const at = selected ? idle.indexOf(selected.id) : -1;
    const target = unitId !== undefined && idle.includes(unitId) ? unitId : idle[(at + 1) % idle.length]!;
    deps.map.selectUnit?.(target);
  };
  // A line of the waiting list (UX-01): go where it is settled.
  const goTo = async (item: WaitingItem): Promise<void> => {
    if (item.kind === "units") nextUnit();
    else if (item.kind === "city" && item.city !== undefined) screens.city(item.city, true);
    else if (item.kind === "research") {
      await offerResearch();
      showDialogs();
    }
  };
  const offerResearch = async (): Promise<void> => {
    const book = await deps.socket()?.query<SpellsView>({ q: "Spells" }).catch(() => null);
    if (book && !book.researching && book.offered.length > 0 && !notices.some((n) => n.t === "research")) {
      notices.push({ t: "research", wizard: book.wizard, offered: book.offered, researchIncome: book.research_income });
    }
  };

  let reading = 0;
  let lastTurn: number | undefined;
  const refresh = (): void => {
    const seat = deps.seat();
    if (seat < 0) return;
    const mine = ++reading;
    // The food the seat's cities make per turn needs the ruleset, so the server answers (T-849, design).
    const overviewOf = (): Promise<CitiesOverviewView["cities"]> =>
      (deps.socket()?.query<CitiesOverviewView>({ q: "CitiesOverview" }) ?? Promise.resolve(null))
        .then((view) => (Array.isArray(view?.cities) ? view.cities : []))
        .catch(() => []);
    const askList = <T>(query: SeatQuery): Promise<T | null> => (deps.socket()?.query<T>(query) ?? Promise.resolve(null)).catch(() => null);
    // The projected per-turn income from the core's Tax Collector and Magic views (T-871).
    const projectionsOf = (): Promise<{ goldPerTurn: number; manaPerTurn: number; power?: number; vizier?: boolean }> =>
      Promise.all([
        deps.socket()?.query<TaxView>({ q: "Tax" }) ?? Promise.resolve(null),
        deps.socket()?.query<MagicView>({ q: "Magic" }) ?? Promise.resolve(null),
      ])
        .then(([tax, magic]) => {
          for (const e of magic?.enchantments ?? []) enchantments.set(e.id, e.record);
          return { tax, magic };
        })
        .then(({ tax, magic }) => ({
          goldPerTurn: tax ? goldNet(tax) : 0,
          manaPerTurn: magic ? manaNet(magic) : 0,
          power: magic?.power,
          vizier: tax?.auto_production,
        }))
        .catch(() => ({ goldPerTurn: 0, manaPerTurn: 0 }));
    const turnStateOf = (): Promise<TurnStateView | null> =>
      (deps.socket()?.query<TurnStateView>({ q: "TurnState" }) ?? Promise.resolve(null))
        .then((v) => (v && typeof v === "object" && Array.isArray((v as Partial<TurnStateView>).acting) ? v : null))
        .catch(() => null);
    // The numbers of the selected stack, for its cards (UX-05).
    const cardsOf = (): Promise<Map<number, UnitCard>> => {
      const at = selected;
      const units = at && model ? model.units.filter((p) => p.mine && p.x === at.x && p.y === at.y && p.plane === at.plane).map((p) => p.id) : [];
      const none = new Map<number, UnitCard>();
      if (units.length === 0) return Promise.resolve(none);
      return (deps.socket()?.query<UnitCard[]>({ q: "UnitCards", units }) ?? Promise.resolve(null)).then((rows) => (Array.isArray(rows) ? new Map(rows.map((c) => [c.id, c])) : none)).catch(() => none);
    };
    void Promise.all([deps.summary(seat), overviewOf(), projectionsOf(), turnStateOf(), askList<DecisionRow[]>({ q: "Decisions" }), askList<SpellsView>({ q: "Spells" }), cardsOf()])
      .then(([s, overview, projections, nextTurnState, decisions, book, cards]) => {
        if (gone || mine !== reading) return;
        lastSummary = s;
        for (const c of overview) rememberCityName(c.id, c.name);
        const food = overview.filter((c) => c.mine).reduce((sum, c) => sum + c.food, 0);
        currentDecisions = Array.isArray(decisions) ? decisions : [];
        // A research pick the seat has made closes its dialog (ECO-11).
        if (book?.researching) for (let i = notices.length - 1; i >= 0; i--) if (notices[i]!.t === "research") notices.splice(i, 1);
        if (Array.isArray(book?.known)) log.noteSpells(book.known.map((k) => k.id));
        showNews();
        if (nextTurnState !== null) turnState = nextTurnState;
        if (lastTurn !== undefined && s.turn > lastTurn) emitSfx(CUE.chime);
        lastTurn = s.turn;
        if (s.wizard !== null) lastWizard = s.wizard;
        const next = nextTotals(memory, { turn: s.turn, gold: s.gold, mana: s.mana, food, goldPerTurn: projections.goldPerTurn, manaPerTurn: projections.manaPerTurn });
        memory = next.memory;
        const sel: Selection = {
          totals: next.totals,
          turn: s.turn,
          plane: model?.plane ?? 0,
          planes: s.planes,
          wizard: s.wizard ?? undefined,
          power: projections.power,
          otherPlane: otherPlane(),
          waiting: waitingItems({ decisions: currentDecisions, book: Array.isArray(book?.offered) ? book : null, cities: overview, units: idleUnits(s.units), vizier: projections.vizier }),
          progress: progressLines(book),
          ...computeTurnUi(seat),
        };
        if (model) sel.minimap = minimapOf(model, deps.map.heading?.() ?? 0);
        if (selected && model) {
          // The unit card's movement points and order come from the seat summary, like the local
          // map's `decoratePiece`; the stack carries them too so subset moves show who acts ().
          const decorate = (p: Piece): Piece & { moves?: number; order?: unknown; card?: UnitCard } => {
            const row = s.units.find((r) => r.id === p.id);
            return row === undefined ? p : { ...p, moves: row.moves_left / 2, order: row.standing_order ?? row.turn_order, card: cards.get(p.id) };
          };
          sel.unit = decorate(selected);
          sel.stack = model.units
            .filter((p) => p.mine && p.x === selected!.x && p.y === selected!.y && p.plane === selected!.plane)
            .map(decorate);
          sel.active = deps.map.activeUnits?.() ?? [selected.id];
          Object.assign(sel, stackOrders(sel.stack.map((u) => u.id), new Set(sel.active), s.units));
          sel.path = deps.map.path?.();
        }
        lastSelection = sel;
        screen.update(sel);
        showDialogs();
      })
      .catch(() => undefined);
    screens.refresh();
  };

  const pushEvents = (events: Event[]): void => {
    if (gone || events.length === 0) return;
    const seat = deps.seat();
    for (const e of events) {
      if (e.kind.t === "WizardCreated" && e.kind.seat === seat) lastWizard = e.kind.wizard;
    }
    for (const u of model?.units ?? []) if (u.record) knownUnitRecords.set(u.id, u.record);
    rememberUnits(model?.units);
    const who: Ownership = {
      wizard: lastWizard,
      seat,
      city: (id) => [0, 1].some((plane) => deps.map.modelOf(plane)?.cities.some((c) => c.mine && c.id === id)),
      unit: (id) => [0, 1].some((plane) => deps.map.modelOf(plane)?.units.some((u) => u.mine && u.id === id)),
      unitName: (id) => named(knownUnitRecords, id),
      enchantmentName: (id) => named(enchantments, id),
      place: placeOf,
      near,
    };
    const alerts = log.push(events, who);
    if (alerts.some((a) => a.t === "turn" && a.turn > 1)) turnBegan = true;
    const risen = events.flatMap((e) => (e.kind.t === "HeroLevelUp" && who.unit(e.kind.unit) ? [e.kind.unit] : []));
    if (risen.length > 0) {
      void deps.socket()?.query<ArmiesView>({ q: "Armies" }).then((armies) => {
        for (const unit of risen) {
          const hero = armies?.heroes.find((h) => h.id === unit);
          const detail = hero ? heroLevelDetail(hero) : undefined;
          if (detail) log.describe(unit, detail);
        }
        if (!gone) showNews();
      }).catch(() => undefined);
    }
    if (alerts.length === 0) return;
    void (async () => {
      for (const alert of alerts) {
        if (alert.t === "research") {
          await offerResearch();
        } else if (alert.t === "battle") {
          for (const plane of [0, 1]) {
            const rows = await deps.socket()?.query<TreasureRow[]>({ q: "Treasure", plane, x: alert.x, y: alert.y }).catch(() => null);
            if (takeCoveredSpoils(alert.x, alert.y)) continue;
            if (rows && rows.length > 0) notices.push({ t: "treasure", rows });
          }
        }
      }
      if (!gone) showDialogs();
    })();
  };

  const setTurn = (status: TurnStatus | null): void => {
    turnStatus = status;
    if (status !== null) {
      turnState = {
        mode: TURN_MODE_TOKENS[1],
        active: null,
        acting: status.acting,
        awaiting: status.awaiting,
      };
    }
    const seat = deps.seat();
    if (!gone && seat >= 0) {
      screen.update({ ...lastSelection, ...computeTurnUi(seat) });
    }
  };

  const reset = (): void => {
    log.reset();
    lastSummary = undefined;
    turnBegan = false;
    screen.setNews([], { seen: true });
    currentDecisions = [];
    notices.length = 0;
    lastWizard = undefined;
    lastTurn = undefined;
    memory = undefined;
    turnStatus = null;
    turnState = null;
    lastSelection = {};
    showDialogs();
  };

  deps.map.setInspector?.((plane, x, y) => screens.inspect({ plane, x, y }));
  deps.map.setDismissCity?.(() => screens.dismissCity());
  deps.map.onView?.(() => {
    if (gone || !model || !lastSelection.minimap) return;
    // The tiles stay the same array, so the minimap keeps the chart it has painted.
    lastSelection = { ...lastSelection, minimap: { ...lastSelection.minimap, heading: deps.map.heading?.() ?? 0 } };
    screen.update(lastSelection);
  });
  deps.map.onDrawn((m, sel) => {
    model = m;
    selected = sel;
    refresh();
  });

  return {
    refresh,
    pushEvents,
    setTurn,
    reset,
    closeOverlays: () => {
      screen.setOpen(undefined);
      screens.closeAll();
    },
    screen,
    dispose: () => {
      gone = true;
      screens.dispose();
      screen.dispose();
      menu.dispose();
      dialogs.dispose();
    },
  };
}
