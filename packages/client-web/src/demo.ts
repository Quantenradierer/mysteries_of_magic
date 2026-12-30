// The single-player demo screen (T-043, T-044, T-044a, T-045): the map, the unit panel, the city
// panel and the battle, wired to one core. `main.ts` mounts it on the page; the Node tests
// (`test/demo.test.ts`, design) mount the same wiring on a DOM with stand-in canvases.
import type { CoreClient, CoreSetup, DisplaySettings, Event } from "client-sdk";
import { english } from "i18n";
import { mountTapTooltips } from "./tooltips";
import { aiTurnPlan, playAiTurn, type AiTurnStage } from "./ai-turn";

/** The pause on each replayed AI move, in milliseconds (presentation only). */
const AI_MOVE_MS = 250;
const AI_TURN_TOKENS = { status: "status", cls: "ai-turn-wait" } as const;
import { builders } from "client-sdk";
import {
  aimsAtWizard,
  itemsFromEvents,
  mountAccessList,
  mountAtlas,
  mountArmiesScreen,
  mountCitiesScreen,
  mountCityPanel,
  mountDialogs,
  mountDiplomacy,
  mountHelp,
  mountHoverCard,
  mountTooltips,
  mountMagicScreen,
  mountPresentation,
  mountScreen,
  mountSpellsScreen,
  mountSurvey,
  mountTreasury,
  mountUnitWindow,
  mountWizardsScreen,
  nameOf,
  PresentationQueue,
  rememberUnits,
  progressLines,
  replyText,
  TopScreen,
  TurnLog,
  heroLevelDetail,
  waitingItems,
  type Alert,
  type EndSummary,
  type HeroDetail,
  type HoverAt,
  type KeyOverrides,
  type MountedCityPanel,
  type MountedHelp,
  type MountedScreen,
  type NewsPlace,
  type Notice,
  type Ownership,
  type ScreenPart,
  type StoredNews,
  type Toggles,
  type WaitingItem,
} from "ui";
import { pixiSurfaces, startMap, type MapHandle, type MapOptions, type Surfaces } from "./map";
import { placeName } from "./realm-facts";
import { singlePlayer, type SessionController } from "./session-controller";
import { CUE, emitSfx } from "./sfx-bus";
import { mountSitePreview } from "./site-preview";
import { takeCoveredSpoils } from "./spoils";

// Default single-player / demo seat when not overridden by hotseat turn switching.
const INITIAL_SEAT = 0;
/** The target rules (MAG-10): `own-`, `enemy-` or any, and what is aimed at. */
const ENEMY_RULE_PREFIX = "enemy-";
const CITY_RULE_SUFFIX = "city";
const WIZARD_RULE_SUFFIX = "wizard";

/** How long the pointer rests on a square before its card shows, in milliseconds. */
const HOVER_MS = 220;
const HOVER_TOKENS = { id: "hover-card" } as const;

/** The elements the demo is mounted in. */
export interface DemoHosts {
  map: HTMLElement;
  battleField: HTMLElement;
  battlePanel: HTMLElement;
  screen: HTMLElement;
  city: HTMLElement;
  /** The help window's host (T-107). */
  help: HTMLElement;
  /** The unit window's host (T-107a). */
  unitWindow: HTMLElement;
  /** The Magic, Spells and Armies screens' hosts (T-109 to T-110a); a page without one has no such screen. */
  magic?: HTMLElement;
  spells?: HTMLElement;
  armies?: HTMLElement;
  cities?: HTMLElement;
  /** The Wizards screen (UX-07), the map tools (UX-03) and the Treasury (UX-20). */
  wizards?: HTMLElement;
  atlas?: HTMLElement;
  surveyor?: HTMLElement;
  treasury?: HTMLElement;
  /** The decision dialogs and announcements (T-111) and the diplomacy screen (T-111b). */
  dialogs?: HTMLElement;
  diplomacy?: HTMLElement;
  /** Full-screen announcements and story/ending sequences (T-114, T-114a). */
  presentation?: HTMLElement;
  /** The screen-reader list of cities and units (LP-08, T-115b). */
  accessList?: HTMLElement;
}

/** The page's side of the main screen: the Game menu, the Continue save and the key storage (T-106). */
export interface DemoHooks {
  onGame?(): void;
  onGameClose?(): void;
  onReportBug?(): void;
  onSave?(): Promise<void>;
  onKeys?(overrides: KeyOverrides): void;
  /** Whether the End of Turn Summary setting is on (SYS-02); the news opens at a turn start that brought some when it is. Default: on. */
  summary?(): boolean;
  /** User settings toggles for presentation announcements (UI-09, SYS-02). */
  toggles?(): Toggles | undefined;
  /** The display palette in force, for the advisors' chart colours (LP-08). */
  palette?(): DisplaySettings["palette"] | undefined;
  /** Opens the Hall of Fame after a game-ending score screen (UI-10, T-114a). */
  onHallOfFame?(): void;
  /** A new game was asked for on the ending's last page (UX-25). */
  onNewGame?(): void;
  /** Pinned favourite spell IDs stored in settings (T-886, LP-18). */
  favouriteSpells?(): string[];
  onFavouriteSpells?(spells: string[]): void;
  /** Optional observer for top-bar screen changes (used to persist active dialog on reload). */
  onTopScreen?(screen: TopScreen | undefined): void;
  /** The news was opened or closed by the player; remembered over a reload like the screens. */
  onNews?(open: boolean): void;
}

const OPEN_DIALOG_TOKENS = ['[role="dialog"]'] as const;

export interface Demo {
  /** The news of the seat on show: every event it was told of, per turn (T-112b, UX-09). */
  readonly log: TurnLog;
  /** The presentation queue of full-screen announcements and story/ending sequences (T-114, T-114a). */
  presentation: PresentationQueue;
  /** Enqueues the UI-10 intro sequence (logos, then intro scene, skippable). */
  playIntro(): void;
  /** Disposes document-level listeners (help, keyboard, presentation). */
  dispose(): void;
  /** The main screen, for the page to load the stored key bindings into. */
  screen: MountedScreen;
  /** Opens a screen as its button does: the page puts back what was open before a reload. */
  openScreen(next: TopScreen): void;
  /** The city panel (with modal open/close for Buy [B], Change [C], OK [O], Esc; T-115d). */
  cityPanel: MountedCityPanel;
  /** The help window: a long press on a `data-help` element or an info button opens it. */
  help: MountedHelp;
  /** Starts the demo game on the core and brings up the map; the panels work from then on. */
  start(): Promise<MapHandle>;
  /**
   * Brings up the map on the game the core already runs (a new game or a load, T-828): the first call
   * mounts the map, later calls start the view over. Either way the previous game's log, notices,
   * open screens, city panel, unit window and battle overlay are gone. A loaded game brings the news stored beside it (B-11).
   */
  startLive(news?: StoredNews): Promise<MapHandle>;
  /**
   * Brings up the Playing shell for a hotseat game on `controller` and swaps the view cleanly when
   * seats hand over (`switchSeat`, T-828a).
   */
  startHotseat(controller: SessionController, initialSeat?: number): Promise<MapHandle>;
  /** Switches every HUD panel and map query to `seat` after confirming handover (T-828a). */
  switchSeat(seat: number): Promise<void>;
  /** Forgets everything of the previous game that the panels hold (the log, announcements, open screens). */
  reset(): void;
  /** Tears down overlays and panels when leaving a game for Main Menu without re-querying the vacated core (T-919). */
  leave(): void;
  /** The map's handle once the map is up. */
  handle(): MapHandle | undefined;
  /** Shows the dialog an alert of the news asks for (a research pick, a site's treasure). The log raises them itself; the tests call it. */
  raise(alert: Alert): Promise<void>;
}

/** Mounts the panels at once (they answer "not ready" until `start` has brought the map up). */
export function mountDemo(
  core: CoreClient,
  setup: Pick<CoreSetup, "seed" | "width" | "height" | "debug" | "controllers">,
  hosts: DemoHosts,
  hint: HTMLElement,
  surfaces: Surfaces = pixiSurfaces,
  hooks: DemoHooks = {},
): Demo {
  let mapHandle: MapHandle | undefined;
  let activeSeat = INITIAL_SEAT;
  let hotseatMode = false;
  const notReady = (): Promise<never> => Promise.reject(new Error(english.t("ui/status/not-ready")));
  // The main screen (T-044) sends its commands through the map's handle once the map is up.
  const send = (cmd: Parameters<CoreClient["submit"]>[1]) => {
    if (!mapHandle) return notReady();
    // What the end of the turn brings is the next turn's news.
    if (cmd.t === "EndTurn") log.closing();
    return mapHandle.command(cmd);
  };
  // The Magic, Spells and Armies screens (T-109 to T-110a): the top bar opens one at a time; each
  // shows the core's view of the seat, fetched again after every map refresh.
  let log = new TurnLog();
  // A turn began: once the screens have the new state, the news opens if there is any.
  let turnBegan = false;
  // Hotseat: the news of the seats that are not on show, with what each owned when it handed over.
  const otherSeats = new Map<number, { log: TurnLog; who: Ownership; turnBegan: boolean }>();
  // Full-screen announcements and story/ending sequences (T-114, T-114a).
  const presentation = new PresentationQueue();
  // T-888: the first-run intro plays once per profile. The page may ask again on every return to the
  // menu route, so a repeat ask is a no-op. A new game, a load or leaving a game does not clear
  // it (B-15): the intro does not come back after every game.
  let introPlayed = false;
  const mountedPresentation =
    hosts.presentation &&
    mountPresentation(hosts.presentation, {
      onSkip: () => void presentation.skip(),
      onHallOfFame: hooks.onHallOfFame,
      onNewGame: hooks.onNewGame,
      summary: () => endSummary(),
      spellAnimations: () => hooks.toggles?.()?.spell_animations ?? true,
    });
  const unsubPresentation = mountedPresentation
    ? presentation.subscribe((item) => mountedPresentation.update(item))
    : undefined;
  // What the ending tells of the game: the score's terms, the cities held and every known wizard's power (UX-25).
  const endSummary = async (): Promise<EndSummary> => {
    const [breakdown, history, overview, { turn }] = await Promise.all([core.scoreBreakdown(activeSeat), core.history(activeSeat), core.citiesOverview(activeSeat), core.seatSummary(activeSeat)]);
    return { turn, cities: overview?.cities.filter((c) => c.mine).length ?? 0, breakdown, history };
  };
  // The map's hover card (UX-10): it waits until the pointer rests, and goes when the pointer leaves or presses.
  const hoverHost = document.createElement("div");
  hoverHost.id = HOVER_TOKENS.id;
  document.body.append(hoverHost);
  const hoverCard = mountHoverCard(hoverHost);
  const sitePreview = mountSitePreview(hosts.map, (x, y) => mapHandle?.pointOf(x, y), (at) => core.tileInfo(activeSeat, at.plane, at.x, at.y));
  let pointer: HoverAt = { x: 0, y: 0 };
  let hovered: NewsPlace | undefined;
  let hoverTimer: ReturnType<typeof setTimeout> | undefined;
  const hideCard = (): void => {
    clearTimeout(hoverTimer);
    hovered = undefined;
    hoverCard.show(null);
  };
  const onPointer = (e: PointerEvent): void => void (pointer = { x: e.clientX, y: e.clientY });
  hosts.map.addEventListener("pointermove", onPointer, true);
  hosts.map.addEventListener("pointerdown", hideCard, true);
  const showCard = async (at: NewsPlace): Promise<void> => {
    const pieces = mapHandle?.pieces();
    if (!pieces) return;
    const here = (p: NewsPlace): boolean => p.plane === at.plane && p.x === at.x && p.y === at.y;
    const units = pieces.units.filter(here);
    const lead = units.find((u) => u.record) ?? units[0];
    const city = pieces.cities.find(here);
    const [tile, unit, cityView] = await Promise.all([core.tileInfo(activeSeat, at.plane, at.x, at.y), lead ? core.unitView(activeSeat, lead.id) : null, city ? core.cityView(activeSeat, city.id) : null]);
    // The pointer went on while the core answered.
    if (hovered !== at) return;
    const site = pieces.sites.find((s) => here(s) && !s.cleared);
    // What the map tells of a town there says more of bare land than the card, which would cover it.
    if (sitePreview.shown() && !lead && !city && !site) return;
    hoverCard.show({ tile, units, lead: unit, city: cityView, site }, pointer);
  };
  const onHover = (at: NewsPlace | undefined): void => {
    if (at && hovered && at.plane === hovered.plane && at.x === hovered.x && at.y === hovered.y) return;
    hideCard();
    if (!at) return;
    hovered = at;
    hoverTimer = setTimeout(() => void showCard(at).catch(hideCard), HOVER_MS);
  };
  const knownUnitRecords = new Map<number, string>();
  const noteUnits = (units: readonly { id: number; record?: string }[] | undefined): void => {
    rememberUnits(units);
    for (const u of units ?? []) {
      if (u.record) knownUnitRecords.set(u.id, u.record);
    }
  };
  // The announcements the seat has not closed yet (UI-11), oldest first.
  const notices: Notice[] = [];
  let talking: number | undefined;
  // What the open screen should show first, and the square the survey card describes.
  let part: ScreenPart | undefined;
  let tile: NewsPlace | undefined;
  let tick = 0;
  let currentGold: number | undefined;
  let currentGoldPerTurn: number | undefined;
  const closeTop = (): void => {
    if (open === TopScreen.Game) hooks.onGameClose?.();
    open = undefined;
    screen.setOpen(undefined);
    hooks.onTopScreen?.(undefined);
    void showScreens();
  };
  const closeTalk = (): void => {
    talking = undefined;
    diplomacy?.show(null);
  };
  // Mounted before the screens: it lies over the Wizards screen, so Escape is its own first.
  const diplomacy =
    hosts.diplomacy &&
    mountDiplomacy(
      hosts.diplomacy,
      send,
      closeTalk,
      () => void mapHandle?.refresh(),
    );
  const magic =
    hosts.magic &&
    mountMagicScreen(
      hosts.magic,
      send,
      closeTop,
    );
  const wizards =
    hosts.wizards &&
    mountWizardsScreen(hosts.wizards, send, {
      onTalk: (rival) => void talk(rival),
      onClose: closeTop,
      palette: () => hooks.palette?.(),
    });
  const atlas =
    hosts.atlas &&
    mountAtlas(hosts.atlas, {
      world: async (plane) => mapHandle?.world(plane) ?? notReady(),
      onCentre: (at) => {
        closeTop();
        void mapHandle?.centre(at.x, at.y, at.plane);
      },
      onClose: closeTop,
      palette: () => hooks.palette?.(),
    });
  const survey = hosts.surveyor && mountSurvey(hosts.surveyor, { tile: (plane, x, y) => core.tileInfo(activeSeat, plane, x, y), onClose: closeTop });
  const treasury =
    hosts.treasury &&
    mountTreasury(hosts.treasury, send, {
      onClose: closeTop,
      explain: async (city, stat) => {
        const reply = await core.explain(activeSeat, { stat, subject: { kind: "City", id: city } });
        if (reply.t !== "Ok") throw new Error(english.t("map/refused", { reply: JSON.stringify(reply) }));
        return reply.explanation;
      },
    });
  const spells =
    hosts.spells &&
    mountSpellsScreen(hosts.spells, send, closeTop, () => hooks.toggles?.()?.spell_book_ordering ?? true, {
      favourites: () => hooks.favouriteSpells?.() ?? [],
      onToggleFavourite: (spellId) => {
        const cur = hooks.favouriteSpells?.() ?? [];
        const next = cur.includes(spellId) ? cur.filter((id) => id !== spellId) : [...cur, spellId];
        hooks.onFavouriteSpells?.(next);
        void showScreens();
      },
      onForge: () => {
        armies?.openForge();
        open = TopScreen.Armies;
        screen.setOpen(TopScreen.Armies);
        void showScreens();
      },
    });
  const cities =
    hosts.cities &&
    mountCitiesScreen(
      hosts.cities,
      (city) => {
        closeTop();
        void mapHandle?.focus({ city, open: true });
      },
      closeTop,
      {
        send,
        city: (id) => core.cityView(activeSeat, id),
        builds: (id) => core.cityBuilds(activeSeat, id),
        onLocate: (city) => {
          closeTop();
          void mapHandle?.focus({ city, open: false });
        },
      },
    );
  const armies =
    hosts.armies &&
    mountArmiesScreen(
      hosts.armies,
      send,
      (design) => core.itemQuote(activeSeat, design),
      closeTop,
      (unit) => {
        closeTop();
        void mapHandle?.focus({ unit }).then(() => mapHandle?.selectUnit(unit));
      },
      (unit) => {
        closeTop();
        void mapHandle?.openUnit(unit);
      },
    );
  let open: TopScreen | undefined;
  const dialogs =
    hosts.dialogs &&
    mountDialogs(
      hosts.dialogs,
      send,
      (index) => {
        notices.splice(index, 1);
        void showDialogs();
      },
    );
  // The map tools: the large map, and the survey card that follows the pointer while the mode is on (T-891).
  const showMapTools = (): void => {
    const planes = mapHandle?.planes() ?? { plane: 0, other: false };
    if (hosts.atlas) hosts.atlas.hidden = open !== TopScreen.Atlas;
    if (hosts.surveyor) hosts.surveyor.hidden = open !== TopScreen.Survey;
    atlas?.show(open === TopScreen.Atlas ? { plane: planes.plane, otherPlane: planes.other, tick } : null);
    const surveying = open === TopScreen.Survey;
    if (!surveying) tile = undefined;
    survey?.show(surveying ? { tile, tick } : null);
    const look = (plane: number, x: number, y: number): void => {
      tile = { plane, x, y };
      survey?.show({ tile, tick });
    };
    mapHandle?.setInspector(surveying ? look : undefined);
    mapHandle?.setHoverListener(surveying ? (x, y) => look(mapHandle?.planes().plane ?? 0, x, y) : undefined);
  };
  // Opens diplomacy with a wizard the seat has met: Parley first, which the core refuses without contact.
  const talk = async (rival: number): Promise<void> => {
    const reply = await send(builders.Parley({ wizard: rival }));
    if (reply.t !== "Ok") return wizards?.say(replyText(reply));
    talking = rival;
    await showScreens();
  };
  const near = (at: NewsPlace): string => placeName(at, mapHandle?.pieces().cities ?? [], mapHandle?.width() ?? setup.width);
  const placeOf = ({ city, unit }: { city?: number; unit?: number }): NewsPlace | undefined => {
    const pieces = mapHandle?.pieces();
    const piece = city !== undefined ? pieces?.cities.find((c) => c.id === city) : pieces?.units.find((u) => u.id === unit);
    return piece && { plane: piece.plane, x: piece.x, y: piece.y };
  };
  const unitName = (id: number): string | undefined => {
    const record = knownUnitRecords.get(id);
    return record === undefined ? undefined : nameOf(record);
  };
  const enchantments = new Map<number, string>();
  const enchantmentName = (id: number): string | undefined => {
    const record = enchantments.get(id);
    return record === undefined ? undefined : nameOf(record);
  };
  const ownership = (): Ownership => ({
    wizard: mapHandle?.wizard(),
    seat: activeSeat,
    city: (id: number) => mapHandle?.owns().cities.has(id) ?? false,
    unit: (id: number) => mapHandle?.owns().units.has(id) ?? false,
    unitName,
    enchantmentName,
    place: placeOf,
    near,
  });
  // The same for a seat that hands the page over: what it owned and saw then.
  const heldOwnership = (): Ownership => {
    const owns = mapHandle?.owns() ?? { cities: new Set<number>(), units: new Set<number>() };
    const { cities, units } = mapHandle?.pieces() ?? { cities: [], units: [] };
    const width = mapHandle?.width() ?? setup.width;
    return {
      ...ownership(),
      wizard: mapHandle?.wizard(),
      seat: activeSeat,
      city: (id) => owns.cities.has(id),
      unit: (id) => owns.units.has(id),
      place: ({ city, unit }) => {
        const piece = city !== undefined ? cities.find((c) => c.id === city) : units.find((u) => u.id === unit);
        return piece && { plane: piece.plane, x: piece.x, y: piece.y };
      },
      near: (at) => placeName(at, cities, width),
    };
  };
  const clearResearchNotices = (): void => {
    for (let i = notices.length - 1; i >= 0; i--) {
      if (notices[i]!.t === "research") notices.splice(i, 1);
    }
  };
  // True while a battle (or its results screen) is open, so overland dialogs wait until it closes.
  let inBattle = false;
  // The dialogs show the open decisions with the announcements .
  async function showDialogs(): Promise<void> {
    if (!dialogs) return;
    if (inBattle) {
      dialogs.show({ decisions: [], notices: [] });
      return;
    }
    const decisions = (await core.decisions(activeSeat)) ?? [];
    if (decisions.length > 0 && currentGold === undefined) {
      currentGold = (await core.magicView(activeSeat))?.gold;
    }
    // A spell's target is asked for by the map's own banner, which can also put it off (UX-04).
    const book = await core.spellsView(activeSeat);
    if (inBattle) {
      dialogs.show({ decisions: [], notices: [] });
      return;
    }
    if (book?.researching) clearResearchNotices();
    const target = book?.target?.decision;
    dialogs.show({ decisions: decisions.filter((d) => d.id !== target), notices: [...notices], gold: currentGold, goldPerTurn: currentGoldPerTurn, near });
  }
  // What an alert of the log asks the page to show (UI-11): looked up in the core's views.
  const raise = async (alert: Alert): Promise<void> => {
    if (alert.t === "turn") return;
    if (alert.t === "research") {
      const book = await core.spellsView(activeSeat);
      if (book && !book.researching && book.offered.length > 0 && !notices.some((n) => n.t === "research")) notices.push({ t: "research", wizard: book.wizard, offered: book.offered, researchIncome: book.research_income });
    } else {
      for (const plane of [0, 1]) {
        const rows = await core.treasure(activeSeat, plane, alert.x, alert.y);
        if (takeCoveredSpoils(alert.x, alert.y)) continue;
        if (rows && rows.length > 0) notices.push({ t: "treasure", rows });
      }
    }
  };
  const aiStage = (): AiTurnStage => ({
    show: async (move) => {
      await mapHandle?.centre(move.x, move.y);
      await new Promise<void>((resolve) => setTimeout(resolve, AI_MOVE_MS));
    },
    keyPress: () =>
      new Promise<void>((resolve) => {
        const hint = document.createElement("div");
        hint.className = AI_TURN_TOKENS.cls;
        hint.setAttribute("role", AI_TURN_TOKENS.status);
        hint.textContent = english.t("ui/ai-turn/wait");
        if (hosts.presentation) hosts.presentation.hidden = false;
        (hosts.presentation ?? document.body).append(hint);
        const MODIFIER_TOKENS: readonly string[] = ["Shift", "Control", "Alt", "Meta"];
        const done = (e: KeyboardEvent): void => {
          if (MODIFIER_TOKENS.includes(e.key)) return;
          document.removeEventListener("keydown", done, true);
          hint.remove();
          if (hosts.presentation) hosts.presentation.hidden = !presentation.current();
          resolve();
        };
        document.addEventListener("keydown", done, true);
      }),
  });
  // A hero's new level reads with its rank and abilities, as the core lists them.
  const tellHeroes = async (events: readonly Event[], into: TurnLog): Promise<void> => {
    const risen = events.flatMap((e) => (e.kind.t === "HeroLevelUp" && (mapHandle?.owns().units.has(e.kind.unit) ?? false) ? [e.kind.unit] : []));
    if (risen.length === 0) return;
    const heroes = (await core.armiesView(activeSeat))?.heroes ?? [];
    for (const unit of risen) {
      const hero = heroes.find((h) => h.id === unit);
      const detail = hero ? heroLevelDetail(hero) : undefined;
      if (detail) into.describe(unit, detail);
    }
    showNews();
  };
  // Hotseat turns end through the session, not `submit`: each seat's own batch is its news.
  core.onHotseatReply?.((reply) => {
    if (reply.t !== "Ok") return;
    for (const { seat, events } of reply.batches) {
      const held = seat === activeSeat ? undefined : otherSeats.get(seat);
      if (seat !== activeSeat && !held) continue;
      const began = (held?.log ?? log).push(events, held?.who ?? ownership()).some((a) => a.t === "turn" && a.turn > 1);
      if (began && held) held.turnBegan = true;
      else if (began) turnBegan = true;
    }
  });
  core.onReply((reply) => {
    if (reply.t !== "Ok") return;
    noteUnits(mapHandle?.pieces().units);
    const who = ownership();
    const alerts = log.push(reply.events, who);
    // Turn 1 has nothing to report, and the boot game announces it at any moment.
    if (alerts.some((a) => a.t === "turn" && a.turn > 1)) turnBegan = true;
    void tellHeroes(reply.events, log);
    for (const [seat, held] of otherSeats) {
      if (seat !== activeSeat && held.log.push(reply.events, held.who).some((a) => a.t === "turn")) held.turnBegan = true;
    }
    for (const e of reply.events) {
      if (e.kind.t === "TurnStarted") {
        emitSfx(CUE.chime);
      } else if (e.kind.t === "BuildCompleted") emitSfx(CUE.city);
    }
    const queued = itemsFromEvents(reply.events, { wizard: who.wizard, toggles: hooks.toggles?.() });
    if (queued.length > 0) presentation.enqueue(queued);
    // The AI seats' turn: their moves replayed and the hold for a key press (T-864).
    const plan = aiTurnPlan(reply.events, hooks.toggles?.(), (unit) => mapHandle?.owns().units.has(unit) ?? false);
    if (plan.moves.length > 0 || plan.wait) void playAiTurn(plan, aiStage());
    void Promise.all(alerts.map(raise)).then(showDialogs);
  });
  // The screen-reader list mirrors the canvas: cities and units, each a button that shows the piece on the map.
  const accessList = hosts.accessList && mountAccessList(hosts.accessList, (target) => void mapHandle?.focus(target));
  // The news panel follows the log; a turn that brought something opens it, one that brought nothing leaves the map alone (UX-09).
  function showNews(): void {
    const began = turnBegan;
    turnBegan = false;
    screen.setNews(log.all(), began ? { open: hooks.summary?.() !== false && log.worthTelling(log.current()) } : {});
  }
  // What still waits for the seat, for the list above Next turn (UX-01).
  const showWaiting = async (book: Awaited<ReturnType<CoreClient["spellsView"]>>): Promise<void> => {
    const [decisions, overview] = await Promise.all([core.decisions(activeSeat), core.citiesOverview(activeSeat)]);
    screen.setWaiting(
      waitingItems({ decisions: decisions ?? [], book, cities: overview?.cities ?? [], units: mapHandle?.idle() ?? [], vizier: mapHandle?.books().tax?.auto_production }),
      progressLines(book),
      book?.target && book.target.decision !== aimLater ? book.target : undefined,
    );
  };
  // The spell the player put off aiming; the waiting list brings it back (UX-04).
  let aimLater: number | undefined;
  // A line of that list was picked: go where it is settled.
  const goTo = async (item: WaitingItem): Promise<void> => {
    if (item.kind === "city" && item.city !== undefined) {
      if (await mapHandle?.focus({ city: item.city, open: true })) cityPanel.openBook();
    } else if (item.kind === "units") await mapHandle?.nextUnit();
    else if (item.kind === "research") {
      await raise({ t: "research", wizard: mapHandle?.wizard() ?? 0 });
      await showDialogs();
    } else if (item.kind === "target") {
      // A spell aimed at a wizard is answered on the Wizards screen, any other on the map.
      aimLater = undefined;
      const rule = (await core.spellsView(activeSeat))?.target?.rule ?? "";
      await showScreens();
      if (rule.endsWith(WIZARD_RULE_SUFFIX)) return openScreen(TopScreen.Wizards);
      const pieces = mapHandle?.pieces();
      const mine = !rule.startsWith(ENEMY_RULE_PREFIX);
      const at = (rule.endsWith(CITY_RULE_SUFFIX) ? pieces?.cities : [...(pieces?.units ?? []), ...(pieces?.cities ?? [])])?.find((p) => p.mine === mine);
      if (at) await mapHandle?.centre(at.x, at.y, at.plane);
    }
  };
  const openScreen = (next: TopScreen): void => {
    talking = undefined;
    open = next;
    part = undefined;
    screen.setOpen(next);
    hooks.onTopScreen?.(next);
    void showScreens();
  };
  const showScreens = async (): Promise<void> => {
    if (mapHandle) noteUnits(mapHandle.pieces().units);
    if (accessList && mapHandle) accessList.update(mapHandle.pieces());
    if (hosts.magic) hosts.magic.hidden = open !== TopScreen.Magic;
    if (hosts.spells) hosts.spells.hidden = open !== TopScreen.Spells;
    if (hosts.armies) hosts.armies.hidden = open !== TopScreen.Armies;
    if (hosts.cities) hosts.cities.hidden = open !== TopScreen.Cities;
    if (hosts.wizards) hosts.wizards.hidden = open !== TopScreen.Wizards;
    if (hosts.treasury) hosts.treasury.hidden = open !== TopScreen.Treasury;
    if (!mapHandle) return;
    // The target prompt of a finished cast is answered on the map, whichever screen is open.
    const book = await core.spellsView(activeSeat);
    // One aimed at a wizard is not: the map stays usable meanwhile.
    const aim = book?.target;
    aiming = aim && aim.decision !== aimLater ? aim.decision : undefined;
    mapHandle?.setTarget(aim && aim.decision !== aimLater && !aimsAtWizard(aim.rule) ? aim : undefined);
    for (const e of mapHandle.books().magic?.enchantments ?? []) enchantments.set(e.id, e.record);
    if (book) {
      log.noteSpells(book.known.map((k) => k.id));
      // A research pick the seat has made closes its dialog (ECO-11).
      if (book.researching) clearResearchNotices();
    }
    showNews();
    await showWaiting(book);
    const wantsSheet = open === TopScreen.Magic || open === TopScreen.Wizards || open === TopScreen.Treasury || talking !== undefined;
    const sheet = wantsSheet ? await core.magicView(activeSeat) : null;
    magic?.show(open === TopScreen.Magic ? sheet : null);
    const tax = open === TopScreen.Treasury || open === TopScreen.Cities ? await core.taxView(activeSeat) : null;
    treasury?.show(open === TopScreen.Treasury && sheet && tax ? { magic: sheet, tax } : null);
    if (open === TopScreen.Wizards && sheet && wizards) {
      const [strengths, history, army, summary] = await Promise.all([core.astrologer(activeSeat), core.history(activeSeat), core.armiesView(activeSeat), core.seatSummary(activeSeat)]);
      wizards.show({
        magic: sheet,
        strengths: strengths ?? [],
        history,
        heroes: army?.heroes.flatMap((h) => h.record ?? []) ?? [],
        unmet: Math.max(0, summary.seats - 1 - sheet.rivals.length),
        section: part,
        target: book?.target?.rule.endsWith(WIZARD_RULE_SUFFIX) ? { decision: book.target.decision, spell: book.target.spell } : undefined,
      });
    } else wizards?.show(null);
    // The diplomacy screen follows its wizard: the treaty gem and mood after each proposal.
    const rival = talking === undefined ? undefined : sheet?.rivals.find((r) => r.id === talking);
    diplomacy?.show(
      sheet && rival
        ? { rival, wizard: sheet.wizard, gold: sheet.gold, mana: sheet.mana, knownSpells: book?.known.map((s) => s.id) ?? [] }
        : null,
    );
    tick += 1;
    showMapTools();
    await showDialogs();
    spells?.show(open === TopScreen.Spells ? book || null : null);
    const army = open === TopScreen.Armies ? await core.armiesView(activeSeat) : null;
    const overview = open === TopScreen.Cities ? await core.citiesOverview(activeSeat) : null;
    cities?.show(overview ? { ...overview, tax: tax ?? undefined } : null);
    armies?.show(army ? { armies: army, designer: await core.designerView(activeSeat) } : null);
  };
  // Escape or "Later": the map answers clicks as usual again, and the waiting list keeps the spell.
  let aiming: number | undefined;
  const putOffAim = (): boolean => {
    if (aiming === undefined) return false;
    aimLater = aiming;
    void showScreens();
    return true;
  };
  const screen = mountScreen(hosts.screen, send, {
    ...hooks,
    nextMover: () => (hotseatMode ? english.t("ui/mover/ai") : undefined),
    onScreen: (next, nextPart) => {
      talking = undefined;
      if (next !== undefined) cityPanel.close();
      open = next;
      part = nextPart;
      hooks.onTopScreen?.(next);
      void showScreens();
    },
    onWaiting: (item) => void goTo(item),
    onView: (action) => void mapHandle?.view(action),
    onToggleUnit: (unit) => mapHandle?.toggleUnit(unit),
    onPassed: () => mapHandle?.letGo(),
    onGo: () => void mapHandle?.go().catch((err: unknown) => screen.toast?.(String(err), true)),
    onCrossPlane: () => void mapHandle?.crossPlane().catch((err: unknown) => screen.toast?.(String(err), true)),
    onOpenUnit: (unit) => void mapHandle?.openUnit(unit),
    onNextUnit: (quiet, unitId) =>
      void mapHandle?.nextUnit(unitId).then((ok) => {
        if (!ok && !quiet) screen.toast?.(english.t("ui/stack/all-moved"));
      }),
    onRelease: () => {
      if (!putOffAim()) mapHandle?.release();
    },
    onAimLater: () => void putOffAim(),
    onCentre: (x, y, plane) => void mapHandle?.centre(x, y, plane),
    onGlide: (x, y) => mapHandle?.glideTo(x, y),
    onSteer: (dx, dy) => mapHandle?.steer(dx, dy) ?? false,
    debug: setup.debug,
  });
  const help = mountHelp(hosts.help, () => hooks.toggles?.()?.expanding_help ?? true);
  // The city panel (T-044a) sends its commands and explain queries through the map's handle too.
  const cityPanel = mountCityPanel(
    hosts.city,
    (cmd) => (mapHandle ? mapHandle.command(cmd) : notReady()),
    (stat) => (mapHandle ? mapHandle.explain(stat) : notReady()),
    {
      onPrev: () => void mapHandle?.cycleCity(-1),
      onNext: () => void mapHandle?.cycleCity(1),
      builds: (city) => core.cityBuilds(activeSeat, city),
      project: (x, y) => mapHandle?.pointOf(x, y),
      onLand: (city) => void mapHandle?.centre(city.x, city.y, city.plane),
      onClose: (city) => {
        if (city.mine) mapHandle?.letGo();
      },
    },
  );
  // Hover and keyboard-focus tooltips (UI-03, T-884), plus tap on touch screens (B-06).
  const tooltips = mountTooltips(document);
  const tapTooltips = mountTapTooltips(document);
  // The unit window (UNT-02, T-107a) & Hero detail (UI-06, T-115d): a click on another side's unit, a double click or Info on an own one.
  const showUnit = async (view: Parameters<typeof unitWindow.show>[0]): Promise<void> => {
    if (!view) {
      unitWindow.show(null);
      return;
    }
    const army = await core.armiesView(activeSeat);
    const heroRow = army?.heroes.find((h) => h.id === view.id);
    const hero: HeroDetail | undefined = heroRow
      ? {
          slots: heroRow.slots.map((s) => {
            const item = army?.items.find((it) => it.id === s.item);
            return { kind: s.kind, item: item ? { record: item.record, powers: item.powers, name: item.name } : undefined };
          }),
        }
      : undefined;
    unitWindow.show(view, hero);
  };
  const unitWindow = mountUnitWindow(
    hosts.unitWindow,
    async (enchantment) => {
      if (!mapHandle) return english.t("ui/status/not-ready");
      const reply = await mapHandle.command(builders.EnchCancel({ enchantment }));
      return reply.t === "Ok" ? english.t("ui/status/ok") : replyText(reply);
    },
    () => mapHandle?.closeUnit(),
    async (unit) => {
      if (!mapHandle) return english.t("ui/status/not-ready");
      const reply = await mapHandle.command(builders.UnitDisband({ units: [unit] }));
      return reply.t === "Ok" ? english.t("ui/status/ok") : replyText(reply);
    },
  );
  // Starts the map (the demo, or a live game) and shows the panels over it.
  const begin = async (options: MapOptions): Promise<MapHandle> => {
    mapHandle = await startMap(
      core,
      setup,
      hosts.map,
      hint,
      (selection) => {
        if (selection.totals) {
          currentGold = selection.totals.gold;
          currentGoldPerTurn = selection.totals.goldChange;
        }
        screen.update(selection);
      },
      {
        field: hosts.battleField,
        panel: hosts.battlePanel,
        animations: () => {
          const t = hooks.toggles?.();
          return { movement: t?.movement_animations ?? true, spells: t?.spell_animations ?? true };
        },
      },
      (city, modal) => cityPanel.update(city, inBattle ? false : modal),
      surfaces,
      {
        help: (topic) => help.open(topic),
        unit: (view) => void showUnit(view),
        refreshed: showScreens,
        hover: onHover,
        site: sitePreview.show,
        busy: () => open !== undefined || talking !== undefined || notices.length > 0 || document.querySelector(OPEN_DIALOG_TOKENS[0]) !== null,
        say: (text, rejected) => screen.toast?.(text, rejected, false),
        toggles: () => hooks.toggles?.(),
        pickSpellUnit: (picker) => screen.setSpellUnitPicker?.(picker),
        dismissCity: () => {
          if (!cityPanel.isOpen()) return false;
          cityPanel.close();
          return true;
        },
        cityOpen: () => cityPanel.isOpen(),
        equip: () => {
          open = TopScreen.Armies;
          screen.setOpen(TopScreen.Armies);
          void showScreens();
        },
        battleActive: (active) => {
          inBattle = active;
          hosts.screen.hidden = active;
          hideCard();
          if (active) {
            closeTop();
            cityPanel.close();
            dialogs?.show({ decisions: [], notices: [] });
          } else void showDialogs();
        },
      },
      options,
    );
    await showScreens();
    return mapHandle;
  };
  // A new game or a load starts the panels over (T-828): nothing of the last game stays on screen.
  const reset = (handover = false): void => {
    inBattle = false;
    hideCard();
    aimLater = undefined;
    if (!handover) {
      log.reset();
      otherSeats.clear();
      turnBegan = false;
    }
    presentation.clear();
    notices.length = 0;
    talking = undefined;
    part = undefined;
    tile = undefined;
    currentGold = undefined;
    currentGoldPerTurn = undefined;
    if (open === TopScreen.Game) hooks.onGameClose?.();
    open = undefined;
    screen.setOpen(undefined);
    cityPanel.update(null);
    cityPanel.close();
    unitWindow.show(null);
    help.close();
    diplomacy?.show(null);
    void showScreens();
  };
  // The news goes on from the game's own turn, with the lines stored beside the save if there are any.
  const resumeNews = async (news?: StoredNews): Promise<void> => {
    const { turn } = await core.seatSummary(activeSeat);
    log.restore(turn, news);
    screen.setNews(log.all(), { seen: true });
  };
  // Clicking the dark scrim outside a dismissible overlay closes it (mandatory decisions and
  // story sequences stay immune so players cannot accidentally dismiss a required choice).
  const scrimUnsubs: Array<() => void> = [];
  const bindScrim = (host: HTMLElement | undefined, onDismiss: () => void): void => {
    if (!host) return;
    const onClick = (event: MouseEvent): void => {
      // The second half of a double click on the map lands here once the first has opened a window: it must stay open.
      if (event.target === host && event.detail < 2) onDismiss();
    };
    host.addEventListener("click", onClick);
    scrimUnsubs.push(() => host.removeEventListener("click", onClick));
  };
  for (const host of [hosts.magic, hosts.spells, hosts.armies, hosts.cities, hosts.wizards, hosts.atlas, hosts.treasury]) {
    bindScrim(host, closeTop);
  }
  bindScrim(hosts.diplomacy, closeTalk);
  bindScrim(hosts.help, () => help.close());
  bindScrim(hosts.unitWindow, () => {
    unitWindow.show(null);
    mapHandle?.closeUnit();
  });
  return {
    get log() {
      return log;
    },
    presentation,
    playIntro: () => {
      if (introPlayed) return;
      introPlayed = true;
      presentation.enqueue([{ t: "sequence", kind: "intro" }]);
    },
    dispose: () => {
      for (const unsub of scrimUnsubs) unsub();
      hideCard();
      hosts.map.removeEventListener("pointermove", onPointer, true);
      hosts.map.removeEventListener("pointerdown", hideCard, true);
      hoverCard.dispose();
      hoverHost.remove();
      sitePreview.dispose();
      unsubPresentation?.();
      mountedPresentation?.dispose();
      magic?.dispose();
      spells?.dispose();
      armies?.dispose();
      cities?.dispose();
      dialogs?.dispose();
      wizards?.dispose();
      atlas?.dispose();
      survey?.dispose();
      treasury?.dispose();
      diplomacy?.dispose();
      cityPanel.dispose();
      unitWindow.dispose();
      help.dispose();
      tapTooltips();
      tooltips.dispose();
      screen.dispose();
    },
    screen,
    openScreen,
    cityPanel,
    help,
    start: () => begin({}),
    startLive: async (news) => {
      activeSeat = INITIAL_SEAT;
      const leavingHotseat = hotseatMode;
      hotseatMode = false;
      reset();
      await resumeNews(news);
      if (mapHandle) {
        mapHandle.setController(singlePlayer);
        if (leavingHotseat) {
          await mapHandle.setSeat(INITIAL_SEAT);
        } else {
          await mapHandle.reset();
        }
        return mapHandle;
      }
      return begin({ live: true });
    },
    startHotseat: async (controller, initialSeat = INITIAL_SEAT) => {
      activeSeat = initialSeat;
      hotseatMode = true;
      reset();
      await resumeNews();
      if (mapHandle) {
        mapHandle.setController(controller);
        await mapHandle.setSeat(activeSeat);
        await showScreens();
        return mapHandle;
      }
      return begin({ live: true, controller, seat: () => activeSeat });
    },
    switchSeat: async (nextSeat) => {
      // Each seat has its own news: the one that leaves keeps hearing what concerns it.
      if (nextSeat !== activeSeat) otherSeats.set(activeSeat, { log, who: heldOwnership(), turnBegan: false });
      const held = otherSeats.get(nextSeat);
      otherSeats.delete(nextSeat);
      activeSeat = nextSeat;
      log = held?.log ?? log;
      turnBegan = held?.turnBegan ?? false;
      reset(true);
      if (!held) {
        log = new TurnLog();
        await resumeNews();
      }
      if (mapHandle) {
        await mapHandle.setSeat(nextSeat);
      }
      await showScreens();
    },
    reset: () => reset(),
    leave: () => {
      hideCard();
      log.reset();
      presentation.clear();
      notices.length = 0;
      talking = undefined;
      part = undefined;
      tile = undefined;
      currentGold = undefined;
      currentGoldPerTurn = undefined;
      if (open === TopScreen.Game) hooks.onGameClose?.();
      open = undefined;
      screen.setOpen(undefined);
      cityPanel.update(null);
      cityPanel.close();
      unitWindow.show(null);
      help.close();
      diplomacy?.show(null);
      dialogs?.show({ decisions: [], notices: [] });
      for (const host of [hosts.magic, hosts.spells, hosts.armies, hosts.cities, hosts.wizards, hosts.atlas, hosts.surveyor, hosts.treasury]) {
        if (host) host.hidden = true;
      }
    },
    handle: () => mapHandle,
    raise: async (alert) => {
      await raise(alert);
      await showDialogs();
    },
  };
}
