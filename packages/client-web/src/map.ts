// The demo map on the page (T-043): a seat's map from its view, with fog, units and a path preview.
// The page owns the game flow (commands and refreshes); the renderer only draws what it is given.
import { builders, CoreClient, debugOp, defaultChosen, localHuman, SeatStore, type CityView, type UnitCard, type UnitView, type SeatSummary, type Command, type CoreSetup, type Event, type Explanation, type Piece, type SitePiece, type MagicView, type MapPieces, type PathPreview, type SessionReply, type TaxView, type TileRef } from "client-sdk";
import { english } from "i18n";
import { type CityTier, type Map3DRenderer, MAX_ZOOM, type MapFeature, terrainColour, WAY_TOWN } from "renderer";
import { createBattleCanvas, createMapCanvas } from "./map-canvas";
import { placeholder } from "skins-placeholder";
import { bannerColour, ensureWizardName, hasWizardName, cityNameOf, goldNet, isUnitTargetRule, manaNet, matchingTargetUnits, nextTotals, rememberCityName, rememberWizardBanner, replyText, targetOption, wizardBanner, type HelpTopic, type Minimap, type Selection, type SpellUnitCandidate, type SpellUnitPickerState, type TotalsMemory, type ViewAction, type WizardBannerInfo } from "ui";
import setupContent from "../../../data/core-content/content/setup.json";
import { startBattle, type BattleControl, type BattleDebug, type BattleHost, type BattleLink, type BattleSurface } from "./battle";
import { setupChoiceLists, type SetupChoiceRow } from "./new-game-lists";
import { stepCosts, turnsAlong } from "./march";
import { idleUnits, isFree, stackOrders } from "./realm-facts";
import { skinUrls as urls } from "./skin";
import { demoSeats, singlePlayer, submitForSeats, type SessionController } from "./session-controller";
import { CUE, emitSfx } from "./sfx-bus";
import type { Site } from "./site-preview";


/** The minimap model: each explored tile in its terrain colour, unexplored tiles `null` (WLD-05). */
function minimapOf(terrain: ReadonlyMap<number, number>, width: number, height: number, plane: number): Minimap {
  const tiles: (number | null)[] = [];
  for (let i = 0; i < width * height; i++) {
    const value = terrain.get(i);
    tiles.push(value === undefined ? null : terrainColour(value, plane));
  }
  return { width, height, tiles };
}

// The map window: how many tiles the canvas shows (the keyboard scrolls by these).
const TILES_X = 20;
const TILES_Y = 14;
// The seat the page plays; which seats it sends commands for is the session controller's (T-828).
const SEAT = 0;
/** A tower's site kind, and the enchantments that let a stack change planes. */
const SITE_TOKENS = { tower: "tower" } as const;
const ACROSS_SUFFIX = ["/astral-gate", "/planar-travel", "/plane-shift", "/plane-shift-planar-travel"] as const;
const PLANE_NAME_TOKENS = ["solarius", "lunarius"] as const;
const TURN_MODE_TOKENS = ["sequential"] as const;

/** The debug hook the browser test reads (test/demo.test.ts). Not part of the game. */
export interface MapDebug {
  ready: boolean;
  stats(): ReturnType<Map3DRenderer["stats"]>;
  fogAt(x: number, y: number): string;
  pick(x: number, y: number): Promise<void>;
  unit(): { x: number; y: number } | undefined;
  preview(): { x: number; y: number }[] | null;
  /** The top-left tile of the map window (T-106a: the scroll keys move it). */
  origin(): { x: number; y: number };
  /** The client point at the centre of a tile, or null when it is out of view (a real pointer goes there). */
  point(x: number, y: number): { x: number; y: number } | null;
  /** The current zoom level: the scale of a tile on screen (1 is `TILE_PX` pixels, T-880). */
  zoom(): number;
  /** The plane the map shows (T-106b). */
  plane(): number;
  /** The size the map took from the game, and the seats it plays (T-828). */
  size(): { width: number; height: number; seats: number[] };
  /** The seat's wizard (tests add enchantments in its name), and the wizard of the other local seat. */
  wizard(): number | undefined;
  rival(): Promise<number | undefined>;
  /** The units and cities the seat sees now (the tests pick their IDs). */
  pieces(): { units: Piece[]; cities: Piece[] };
  /** Shows the window of the other side's unit on a tile, as a left click on it does. */
  help(x: number, y: number): Promise<void>;
  /** The currently selected piece, if any. */
  selected(): Piece | undefined;
}

/** What the page lets the map open (T-107): the help window. */
export interface MapHooks {
  help?(topic: HelpTopic): void;
  /** Shows the unit window on a unit's view, or closes it with null (UNT-02, T-107a). */
  unit?(view: UnitView | null): void;
  /** Runs at the end of every refresh, so the open screens show the new state (T-109). */
  refreshed?(): Promise<void> | void;
  /** The settings toggles the map follows: `show_node_owners` (default on) draws the owner banners on nodes (T-863). */
  toggles?(): { show_node_owners?: boolean } | undefined;
  /** Called whenever a tactical battle opens (`true`) or closes (`false`) (T-890). */
  battleActive?(active: boolean): void;
  /** Tells the player why the map did not do what a click asked. It must not take space from the map. */
  say?(text: string, rejected: boolean): void;
  /** The square the pointer rests on, or nothing once it leaves the map (UX-10). */
  hover?(tile: TileRef | undefined): void;
  /** Where the chosen settlers would found a city, on every change; nothing while none are chosen. */
  site?(site: Site | undefined): void;
  /** Whether a window or a question is open: the map then does not step to the next unit by itself. */
  busy?(): boolean;
  /** Opens the screen where the player equips items, after a battle's results window offers it (UX-24). */
  equip?(): void;
  /** Opens the unit-selection dialog when casting a unit-targeted spell on a stack with multiple eligible units (). */
  pickSpellUnit?(picker: SpellUnitPickerState): void;
  /** Closes an open city dialog on a map click; returns true if one was open and closed. */
  dismissCity?(): boolean;
  /** Whether a city dialog is currently open. */
  cityOpen?(): boolean;
}

// A piece carries no owner yet, so the banner is the seat's own or a rival's (the owner index comes with the piece view).
const OWN_BANNER = { index: 0, colour: "#3a6fd8" };
const RIVAL_BANNER = { index: 1, colour: "#c23b3b" };
const bannerPaletteByIndex = new Map(setupChoiceLists(setupContent as SetupChoiceRow[]).banners.map((b) => [b.index, { index: b.index, colour: b.colour }] as const));
/** A piece dressed for the renderer: its banner and crest, and for a unit its record ID, so the skin can draw the unit's own figure. */
export const withBanner = <T extends Piece>(piece: T, ownBanner?: WizardBannerInfo): T & { banner: string; crest: number; unit?: string } => {
  const b = piece.mine ? (ownBanner ?? OWN_BANNER) : RIVAL_BANNER;
  return { ...piece, banner: bannerColour(b, undefined), crest: b.index, ...(piece.record === undefined ? {} : { unit: piece.record }) };
};

const CITY_TIER_TOKENS = ["outpost", "hamlet", "village", "town", "city"] as const;

/**
 * How the map draws a city: its size by the manual's ranges (design docs "City sizes"; the map
 * has no picture of its own for a capital) and its walls. A rival's walls are not known from outside, and no view tells
 * which city holds a wizard's fortress.
 */
export const cityLook = (city: { outpost: boolean; population: number; buildings: readonly { id: string }[] }): { tier: CityTier; walls: boolean } => ({
  tier: CITY_TIER_TOKENS[city.outpost ? 0 : city.population <= 4 ? 1 : city.population <= 8 ? 2 : city.population <= 12 ? 3 : 4],
  walls: city.buildings.some((b) => b.id === "core:building/city-walls"),
});

/** The sites on one plane as the renderer's map features; an owned node carries its owner's banner and crest. */
export const featuresOf = (sites: readonly SitePiece[], plane: number, ownBanner?: WizardBannerInfo): MapFeature[] =>
  sites
    .filter((s) => s.plane === plane && !(s.kind === "lair" && s.cleared))
    .map((s) => {
      const f: MapFeature = { x: s.x, y: s.y, plane: s.plane, kind: s.kind as MapFeature["kind"] };
      if (s.owner === undefined || s.owner === null) return f;
      const b = s.mine ? (ownBanner ?? OWN_BANNER) : (wizardBanner(s.owner) ?? RIVAL_BANNER);
      return { ...f, banner: bannerColour(b, undefined), crest: b.index };
    });

const SPECIAL_KIND_TOKENS = [undefined, "adamantium", "coal", "gems", "gold", "iron-ore", "mithril", "moonstone", "nightshade", "silver", "starquartz", "wild-game"] as const;
const CORRUPTED_BIT = 4;
/**
 * The marks of the seat's explored tiles as the renderer takes them: the road and river bits per tile of the plane, and
 * a map feature for corruption and for each mineral or other special (codes follow the sorted content IDs).
 */
export const marksOf = (marks: MapPieces["marks"], plane: number, width: number, height: number): { ways: Map<number, number>; features: MapFeature[] } => {
  const ways = new Map<number, number>();
  const features: MapFeature[] = [];
  const offset = plane * width * height;
  for (const [index, flags, special] of marks) {
    const i = index - offset;
    if (i < 0 || i >= width * height) continue;
    const at = { x: i % width, y: Math.floor(i / width), plane };
    if ((flags & ~CORRUPTED_BIT) !== 0) ways.set(i, flags & ~CORRUPTED_BIT);
    if ((flags & CORRUPTED_BIT) !== 0) features.push({ ...at, kind: "corruption" });
    const kind = SPECIAL_KIND_TOKENS[special];
    if (kind !== undefined) features.push({ ...at, kind });
  }
  return { ways, features };
};

/** What the page needs of the map's canvas: `Map3DRenderer`, or a stand-in in the Node tests. */
export type MapSurface = Pick<Map3DRenderer, "update" | "select" | "setPath" | "onPick" | "fogAt" | "stats" | "scrollTo"> &
  Partial<Pick<Map3DRenderer, "destroy" | "setZoom" | "zoomLevel" | "viewOrigin" | "pointOf" | "onView" | "onDoublePick" | "setCursor" | "heading" | "steer" | "glideTo" | "setValidTargets">> & {
    /** The right button sends the chosen units: dragging it aims instead of turning the view. */
    setRightOrders?(on: boolean): void;
    /** The right button on a tile, or a long press. */
    onHelp(handler: (x: number, y: number) => void): void;
    /** How long units still walk on the canvas, in milliseconds. */
    walkLeft?(): number;
  };

/** Makes the canvases the page draws on. The default is three.js, or PixiJS without WebGL 2; the Node tests pass stand-ins. */
export interface Surfaces {
  map(host: HTMLElement): Promise<MapSurface>;
  battle(host: HTMLElement): Promise<BattleSurface>;
}

export const pixiSurfaces: Surfaces = {
  map: (host) => createMapCanvas(host, { tilesX: TILES_X, tilesY: TILES_Y, skin: placeholder, urls, fitHost: true }),
  battle: (host) => createBattleCanvas(host, { skin: placeholder, urls }),
};

/** The map's handle for the page: the screen sends its commands through it (T-044). */
export interface MapHandle {
  /** Submits a command for the seat, then refreshes the map and the selection. */
  command(cmd: Command): Promise<SessionReply>;
  /** The explanation of one stat of the seat's city (T-044a). Rejects with the reason it is refused. */
  explain(stat: number): Promise<Explanation>;
  /** Redraws the map from the core, after the game was replaced (a load, T-054b). */
  refresh(): Promise<void>;
  /** The unit window was closed: the map stops following its unit (T-107a). */
  closeUnit(): void;
  /** Sets the spell target prompt the next map click answers, or clears it (MAG-10, T-109a). */
  setTarget(prompt: { decision: number; rule: string; spell?: string; valid_targets?: readonly string[] } | undefined): void;
  /** The keyboard's map actions (T-106a, T-106b): scroll, centre on the selected unit, switch plane. */
  view(action: ViewAction): Promise<void>;
  /** The seat's wizard, once the map is up. */
  wizard(): number | undefined;
  /** The cities and units of the seat as of the last refresh (the turn report keeps its own lines, T-112b). */
  owns(): { cities: Set<number>; units: Set<number> };
  /** The units and cities the seat sees as of the last refresh (the screen-reader list, T-115b). */
  pieces(): { units: Piece[]; cities: Piece[]; sites: SitePiece[] };
  /** What the last refresh read of the seat's economy: the Treasury's and the Magic screen's numbers. */
  books(): { tax: TaxView | null; magic: MagicView | null };
  /** The seat's units that wait for an order, in the order "Next unit" visits them (UX-01). */
  idle(): number[];
  /** The map's width in tiles: it is a ring from west to east. */
  width(): number;
  /** The plane on show, and whether the player may switch to the other one (UX-32). */
  planes(): { plane: number; other: boolean };
  /** One whole plane for the large map: its explored terrain in colour and the cities the seat sees (T-112). */
  world(plane: number): { minimap: Minimap; cities: { x: number; y: number; mine: boolean }[] };
  /** Shows a city or unit of a report entry on the map: its plane, the window around it and, for a city, its screen (T-112b). */
  focus(target: { city?: number; unit?: number; open?: boolean }): Promise<boolean>;
  /** Cycles through the seat's own cities (`-1` previous, `1` next) while keeping the city modal open (T-875). */
  cycleCity(delta: -1 | 1): Promise<boolean>;
  /** Sends the next map clicks to the Surveyor instead of selecting and moving, or back with `undefined` (T-112). */
  setInspector(inspector: ((plane: number, x: number, y: number) => void) | undefined): void;
  /** Sends the tile the pointer moves over to the Surveyor's floating card, or stops with `undefined` (T-891). */
  setHoverListener(listener: ((x: number, y: number) => void) | undefined): void;
  /** Selects one of the seat's units: its tile's units become the active stack (T-828, T-842). */
  selectUnit(unit: number): void;
  /** Lets the selected stack go. */
  letGo(): void;
  /** Walks the pinned route, as a second click on its target does; without one the next click on the map is the target (again: not any more). */
  go(): Promise<void>;
  /** Moves the active stack to the other plane (a tower, Planar Travel, an Astral Gate). */
  crossPlane(): Promise<void>;
  /** Lets go of the previewed target, or of the selected unit when there is none (Escape). */
  release(): void;
  /** Cycles to the next unit with moves left, returning `false` when every unit has moved (`T-907`). */
  nextUnit(unitId?: number): Promise<boolean>;
  /** Opens the unit detail window for `unit` directly (`T-907`). */
  openUnit(unit: number): Promise<void>;
  /** A click on a stack slot: that unit joins or leaves the active stack; with nothing selected it selects the unit's stack (T-842). */
  toggleUnit(unit: number): void;
  /** The client point of a place on the map in tiles (whole numbers are centres), or undefined when it is out of view. */
  pointOf(x: number, y: number): { x: number; y: number } | undefined;
  /** Centres the map window on a tile, as a click on the minimap does (T-828); with a plane, on that one. */
  centre(x: number, y: number, plane?: number): Promise<void>;
  /** Brings a point of the shown plane, in tiles with fractions, smoothly to the middle (the minimap). */
  glideTo(x: number, y: number): void;
  /** The held scroll keys move the map without steps; false when the canvas cannot do that. */
  steer(dx: number, dy: number): boolean;
  /** Starts the view over for a new game or a load: selection, plane, scroll, city and totals memory cleared, then centred on the seat's first city (T-828). */
  reset(): Promise<void>;
  /** Switches the map and linked queries to `seat` for hotseat handover (T-828a). */
  setSeat(seat: number): Promise<void>;
  /** Replaces the turn/command controller (e.g. switching between SP and Hotseat, T-828a). */
  setController(controller: SessionController): void;
  /** Takes the canvas down (the page leaves the game for good). */
  dispose(): void;
}

/** How the map starts (T-828): a live game the core already runs, or the map demo it sets up itself. */
export interface MapOptions {
  /** True for a game started with `startGame` or loaded: the map sets nothing up. Default: the demo. */
  live?: boolean;
  /** Which seats the page plays; the demo plays all of its seats, a live game seat 0. */
  controller?: SessionController;
  /** Initial active seat provider for hotseat play (T-828a). */
  seat?(): number;
}

/** A route the chosen units would take: the turn each tile is reached in (0 is this one), and whether someone holds its end. */
interface Route {
  path: TileRef[];
  cost: number;
  turns: number[];
  hostile: boolean;
}

export async function startMap(
  core: CoreClient,
  setup: Pick<CoreSetup, "seed" | "width" | "height" | "debug" | "controllers">,
  host: HTMLElement,
  hint: HTMLElement,
  onSelection: (selection: Selection) => void,
  battleHost: BattleHost,
  onCity: (city: CityView | null, modal?: boolean) => void,
  surfaces: Surfaces = pixiSurfaces,
  hooks: MapHooks = {},
  options: MapOptions = {},
): Promise<MapHandle> {
  const live = options.live === true;
  let controller = options.controller ?? (live ? singlePlayer : demoSeats);
  let activeSeat = options.seat?.() ?? 0;
  let cityId: number | undefined;
  if (!live) {
    await core.init({ ...setup, demo: true });
    await submitOk(core, builders.SetSeat({ seat: 0, controller: localHuman }));
    await submitOk(core, builders.SetSeat({ seat: 1, controller: localHuman }));
    const owner = wizardOf(await submitOk(core, builders.CreateWizard({ seat: 0 })));
    // The enemy stack: seat 1's wizard owns the defender, which seat 0 spawns (seats take turns), and
    // both stacks get the combat profile the battle test uses (debug only, neutral test numbers).
    const enemy = wizardOf(await submitOk(core, builders.CreateWizard({ seat: 1 })));
    const attacker = unitOf(await submitOk(core, builders.Spawn({ x: 3, y: 0 })));
    const defender = unitOf(await submitOk(core, builders.Spawn({ x: 3, y: 1 })));
    await submitOk(core, builders.Debug({ op: debugOp.setUnitOwner(defender, enemy) }));
    await submitOk(core, builders.Debug({ op: debugOp.setUnitMelee(attacker, 3) }));
    // The demo city (T-044a) belongs to seat 0's wizard. The spawns above give seat 0 sight of it,
    // and setup commands are allowed in turn 1 only, so the owner is set now.
    const city = (await core.mapPieces(SEAT)).cities[0];
    if (!city) throw new Error(english.t("map/error/no-city"));
    await submitOk(core, builders.SetCityOwner({ city: city.id, wizard: owner }));
    cityId = city.id;
  }

  const store = new SeatStore();
  const cityRaces = new Map<number, string>();
  /** Size and walls of the cities the seat sees, for the map. */
  const cityLooks = new Map<number, ReturnType<typeof cityLook>>();
  const renderer = await surfaces.map(host);
  let pieces = { units: [] as Piece[], cities: [] as Piece[], visible: [] as number[], sites: [] as SitePiece[], marks: [] as MapPieces["marks"] };
  let selected: Piece | undefined;
  // The ids of the selected stack's active units (T-842): the ones a move or an order acts on.
  let active = new Set<number>();
  // The city the player picked to look at, if not the seat's own (T-108b), and whether to open it modally (T-115d).
  let viewed: number | undefined;
  let openCityModal = false;
  let target: { x: number; y: number } | undefined;
  let path: Route | null = null;
  // The route to the tile under the mouse, drawn until a click pins a target.
  let hoverRoute: Route | null = null;
  // The core's paths since the last refresh: neighbouring targets share most of their way.
  const known = new Map<string, Promise<PathPreview | null>>();
  let hoverAt: { x: number; y: number } | undefined;
  // Where the player last had a stack: "Next unit" goes on from there.
  let lastPlace: { plane: number; x: number; y: number } | undefined;
  // "Go to" was pressed: the next click on the map is the target, for either button and for touch.
  let aiming = false;
  // The step to the next unit that is still to come, and whether a battle or a question holds it up.
  let nextStep: ReturnType<typeof setTimeout> | undefined;
  let nextAfterBattle = false;
  // Whether a pointer button is down on the map.
  let held = false;
  let recentMove: { plane: number; x: number; y: number; at: number } | undefined;
  // Tile-by-tile routes of units that just moved, consumed by the next renderer.update so the map animates along the path.
  const pendingWalks = new Map<number, TileRef[]>();
  // The minimap of the last refresh (WLD-05, T-106): explored tiles in their terrain colour.
  let minimap: Minimap | undefined;
  // The plane on show and the planes the world has (T-106b), the map window's origin (T-106a), the
  // seat's summary of the last refresh and the totals strip's memory of the stocks at turn starts.
  let plane = 0;
  let shownPlane: number | undefined;
  let planes = 1;
  // The map's size comes from the game's own summary on every refresh (a load can change it).
  let width = setup.width;
  let height = setup.height;
  let origin = { x: 0, y: 0 };
  let summary: SeatSummary | undefined;
  let books: { tax: TaxView | null; magic: MagicView | null } = { tax: null, magic: null };
  // Whether the seat has seen both planes, whether the shown plane is one of them, and whether the selected stack has a way across (UX-32).
  let bothSeen = false;
  let currentPlaneSeen = true;
  let crossing = false;
  // The totals and the turn they belong to change together, also when a draw falls into a refresh.
  let totals: Selection["totals"];
  let turn: number | undefined;
  // The unit whose window is open (UNT-02): each refresh shows its view again.
  let watched: number | undefined;
  let memory: TotalsMemory | undefined;
  // The open target prompt of an overland cast: a click on the map answers it.
  let prompt: { decision: number; rule: string; spell?: string; valid_targets?: readonly string[] } | undefined;
  let validTargets: ReadonlySet<string> | undefined;

  const validTilesOnPlane = (): TileRef[] | undefined => {
    if (!prompt || !validTargets) return undefined;
    const tiles: TileRef[] = [];
    const seen = new Set<string>();
    const addTile = (x: number, y: number): void => {
      const key = `${x},${y}`;
      if (seen.has(key)) return;
      seen.add(key);
      tiles.push({ plane, x, y });
    };
    const unitTiles = new Map<number, TileRef>();
    for (const u of pieces.units) if (u.plane === plane) unitTiles.set(u.id, { plane, x: u.x, y: u.y });
    const cityTiles = new Map<number, TileRef>();
    for (const c of pieces.cities) if (c.plane === plane) cityTiles.set(c.id, { plane, x: c.x, y: c.y });
    const siteTiles = new Map<number, TileRef>();
    for (const s of pieces.sites) if (s.plane === plane) siteTiles.set(s.id, { plane, x: s.x, y: s.y });
    for (const opt of validTargets) {
      if (opt.startsWith("tile:")) {
        const [p, x, y] = opt.slice(5).split(",").map(Number);
        if (p === plane && Number.isInteger(x) && Number.isInteger(y)) addTile(x!, y!);
      } else if (opt.startsWith("unit:")) {
        const t = unitTiles.get(Number(opt.slice(5)));
        if (t) addTile(t.x, t.y);
      } else if (opt.startsWith("city:")) {
        const t = cityTiles.get(Number(opt.slice(5)));
        if (t) addTile(t.x, t.y);
      } else if (opt.startsWith("node:")) {
        const t = siteTiles.get(Number(opt.slice(5)));
        if (t) addTile(t.x, t.y);
      }
    }
    return tiles;
  };

  const isTileValidTarget = (x: number, y: number): boolean => {
    if (!validTargets) return true;
    if (validTargets.has(`tile:${plane},${x},${y}`)) return true;
    if (pieces.units.some((u) => u.plane === plane && u.x === x && u.y === y && validTargets!.has(`unit:${u.id}`))) return true;
    if (pieces.cities.some((c) => c.plane === plane && c.x === x && c.y === y && validTargets!.has(`city:${c.id}`))) return true;
    if (pieces.sites.some((s) => s.plane === plane && s.x === x && s.y === y && validTargets!.has(`node:${s.id}`))) return true;
    return false;
  };

  const syncValidTargets = (): void => {
    renderer.setValidTargets?.(validTilesOnPlane());
  };
  // The Surveyor's tile pick (T-112): while set, a map click asks about the tile and does nothing else.
  let inspector: ((plane: number, x: number, y: number) => void) | undefined;
  // The Surveyor's map mode (T-891): while set, the tile under the pointer is reported on every move.
  let hoverListener: ((x: number, y: number) => void) | undefined;

  // The map window on the minimap: the tiles the canvas shows from the scroll origin.
  const tileWindow = (): { tilesX: number; tilesY: number } => {
    const view = renderer.viewOrigin?.();
    return view ? { tilesX: view.tilesX, tilesY: view.tilesY } : { tilesX: TILES_X, tilesY: TILES_Y };
  };
  const headingOf = (): number => renderer.heading?.() ?? 0;
  const viewportOf = (): NonNullable<Minimap["viewport"]> => {
    const view = renderer.viewOrigin?.();
    if (view) {
      return { x: ((view.x % width) + width) % width, y: view.y, width: Math.min(view.tilesX, width), height: Math.min(view.tilesY, height) };
    }
    const { tilesX, tilesY } = tileWindow();
    return { x: ((origin.x % width) + width) % width, y: origin.y, width: Math.min(tilesX, width), height: Math.min(tilesY, height) };
  };

  // The numbers of the seat's own units, for the stack cards (UX-05); read again with every refresh.
  let cards = new Map<number, UnitCard>();
  const decoratePiece = (piece: Piece): Piece & { moves?: number; order?: unknown; card?: UnitCard } => {
    const row = summary?.units.find((r) => r.id === piece.id);
    const card = cards.get(piece.id);
    return row === undefined ? piece : { ...piece, moves: row.moves_left / 2, order: row.standing_order ?? row.turn_order, card };
  };

  const notify = (): void => {
    showSite();
    const stack = selected ? stackOf(selected) : [];
    onSelection({
      unit: selected ? decoratePiece(selected) : undefined,
      path: path?.path,
      march: path && path.path.length > 1 ? { turns: path.turns[path.turns.length - 1]!, hostile: path.hostile } : undefined,
      minimap,
      ...stackOrders(stack.map((u) => u.id), active, summary?.units ?? []),
      power: books.magic?.power,
      otherPlane: otherPlane(),
      canPlane: planes > 1 && crossing,
      totals,
      plane,
      planes,
      wizard: summary?.wizard,
      turn,
      mover: controller.endTurn ? (controller.seatLabel?.(activeSeat) ?? english.t("ui/mover/seat", { seat: activeSeat + 1 })) : undefined,
      turnMode: TURN_MODE_TOKENS[0],
      stack: selected ? stack.map(decoratePiece) : undefined,
      active: selected ? [...active].sort((a, b) => a - b) : undefined,
      aiming: selected ? aiming : undefined,
    });
  };

  const showSite = (): void => {
    const { actors, buildBlocker } = stackOrders([...active], active, summary?.units ?? []);
    const hasSettler = [...active].some((id) => summary?.units.find((u) => u.id === id)?.founds_city);
    if (!selected || selected.plane !== plane || (!hasSettler && !buildBlocker && !actors?.Build)) return hooks.site?.(undefined);
    const { x, y } = hoverAt ?? target ?? selected;
    const on = (p: Piece): boolean => p.plane === plane && p.x === x && p.y === y;
    hooks.site?.({ plane, x, y, quiet: on(selected) || pieces.cities.some(on) });
  };

  // The seat's units on a piece's tile, the stack it stands in.
  const stackOf = (piece: Piece): Piece[] => pieces.units.filter((u) => u.mine && u.plane === piece.plane && u.x === piece.x && u.y === piece.y);
  // A unit is free to act with moves left and no order (TRN-02).
  const free = (unit: Piece): boolean => {
    const row = summary?.units.find((r) => r.id === unit.id);
    return row === undefined || isFree(row);
  };
  const otherPlane = (): boolean => planes > 1 && (bothSeen || crossing || !currentPlaneSeen);
  // A fresh selection takes the whole stack, also units without moves: a group never splits on its own.
  const defaultActive = (piece: Piece): Set<number> => new Set(defaultChosen(stackOf(piece).map((u) => u.id), summary?.units ?? []));
  const setBattleActive = (active: boolean): void => {
    host.hidden = active;
    hint.hidden = active;
    const shell = host.closest(".playing-shell");
    if (active) shell?.setAttribute("data-battle", "");
    else shell?.removeAttribute("data-battle");
    battleHost.onActive?.(active);
    hooks.battleActive?.(active);
  };

  // The local core plays both sides of the demo battle, and answers each act at once; in hotseat
  // mode (`controller !== demoSeats && controller !== singlePlayer`) each seat acts on its own side.
  const link: BattleLink = {
    get seat() {
      return controller !== demoSeats && controller !== singlePlayer ? activeSeat : undefined;
    },
    // In a single-player game the page also carries the acts of a rival wizard's side, which the computer chooses.
    get human() {
      return controller === singlePlayer ? 0 : undefined;
    },
    send: (seat, cmd) => core.submit(seat, cmd),
    battleView: (seat) => core.battleView(seat),
    battleInfo: (seat) => core.battleInfo(seat),
    meleePreview: (seat, attacker, target) => core.meleePreview(seat, attacker, target),
    rangedPreview: (seat, attacker, target) => core.rangedPreview(seat, attacker, target),
    battleAutoStep: (seat) => core.battleAutoStep(seat),
    unitView: (seat, unit) => core.unitView(seat, unit),
    decisions: (seat) => core.decisions(seat),
    vaultItems: async (seat) => (await core.armiesView(seat))?.items ?? null,
    spoils: async (seat, x, y) => {
      const rows = [...((await core.treasure(seat, 0, x, y)) ?? []), ...((await core.treasure(seat, 1, x, y)) ?? [])];
      return { rows, items: (await core.armiesView(seat))?.items ?? [] };
    },
    equip: hooks.equip,
  };
  const battle: BattleControl = await startBattle(
    link,
    { ...battleHost, onActive: setBattleActive },
    () => void refresh(),
    surfaces.battle,
  );
  (window as unknown as { mystBattle: BattleDebug }).mystBattle = battle.debug;

  const refresh = async (focusHome = false): Promise<void> => {
    // Hotseat handover (): when a battle is on, the page follows the acting side's seat,
    // so both human sides can act on their turns; seat 0 is no longer assumed anywhere.
    if (link.seat !== undefined) {
      for (const [seat] of setup.controllers) {
        const bv = await core.battleView(seat);
        if (!bv) continue;
        const acting = bv.sides[bv.active]?.seat;
        if (acting !== undefined && acting !== activeSeat) activeSeat = acting;
        break;
      }
    }
    const [seatViewBytes, nextPieces, nextSummary, tax, magic, battleView] = await Promise.all([
      core.seatView(activeSeat),
      core.mapPieces(activeSeat),
      core.seatSummary(activeSeat),
      core.taxView(activeSeat),
      core.magicView(activeSeat),
      core.battleView(activeSeat),
    ]);
    store.load(seatViewBytes);
    pieces = nextPieces;
    const newTurn = summary !== undefined && summary.turn !== nextSummary.turn;
    summary = nextSummary;
    known.clear();
    planes = summary.planes;
    width = summary.width;
    height = summary.height;
    if (plane >= planes) plane = 0;
    const ownUnitIds = pieces.units.filter((u) => u.mine).map((u) => u.id);
    const [cardRows, cityViews] = await Promise.all([
      core.unitCards(activeSeat, ownUnitIds),
      Promise.all(pieces.cities.map(async (c) => [c, await core.cityView(activeSeat, c.id)] as const)),
    ]);
    cards = new Map(cardRows?.map((c) => [c.id, c]));
    // The city panel (T-044a): the city the player picked on the map (T-108b: any city the seat
    // sees, as scouted), else the seat's own.
    const cityViewById = new Map(cityViews.map(([c, cv]) => [c.id, cv]));
    const mine = pieces.cities.find((c) => c.mine);
    let shown = viewed === undefined ? null : (cityViewById.get(viewed) ?? (await core.cityView(activeSeat, viewed)));
    const planeChanged = shownPlane !== undefined && plane !== shownPlane;
    shownPlane = plane;
    // Any plane change (unless opening a city on that plane) closes an open town and drops its focus.
    if ((planeChanged && !openCityModal) || (viewed !== undefined && shown && shown.plane !== plane)) {
      hooks.dismissCity?.();
      viewed = undefined;
      shown = null;
    }
    if (!shown) {
      viewed = undefined;
      shown = mine ? (cityViewById.get(mine.id) ?? null) : null;
    }
    cityId = shown?.id;
    if (shown?.race) cityRaces.set(shown.id, shown.race);
    const modal = openCityModal ? true : undefined;
    openCityModal = false;
    onCity(shown, modal);
    // The totals strip (T-106b, T-871): the stocks from the summary, the food the seat's cities make per turn,
    // and the projected per-turn income from the core's Tax Collector and Magic views.
    let food = 0;
    cityLooks.clear();
    for (const [c, cv] of cityViews) {
      if (cv) cityLooks.set(c.id, cityLook(cv));
      rememberCityName(c.id, cv?.name);
      if (!c.mine) continue;
      if (cv?.race) cityRaces.set(c.id, cv.race);
      food += cv?.food ?? 0;
    }
    books = { tax, magic };
    if (magic) {
      if (!hasWizardName(magic.wizard)) ensureWizardName(magic.wizard, english.t("ui/wizard/default-name"));
      if (magic.banner !== undefined) rememberWizardBanner(magic.wizard, bannerPaletteByIndex.get(magic.banner));
      for (const rival of magic.rivals) {
        if (!hasWizardName(rival.id)) ensureWizardName(rival.id);
        if (rival.banner !== undefined) rememberWizardBanner(rival.id, bannerPaletteByIndex.get(rival.banner));
      }
    }
    const ownBanner = summary.wizard === undefined ? undefined : wizardBanner(summary.wizard);
    const goldPerTurn = tax ? goldNet(tax) : 0;
    const manaPerTurn = magic ? manaNet(magic) : 0;
    ({ totals, memory } = nextTotals(memory, { turn: summary.turn, gold: summary.gold, mana: summary.mana, food, goldPerTurn, manaPerTurn }));
    turn = summary.turn;
    if (watched !== undefined) {
      const view = await core.unitView(activeSeat, watched);
      if (!view) watched = undefined;
      hooks.unit?.(view);
    }
    if (focusHome) {
      // A live game / reset opens on the seat's first city, or its first unit, at full zoom in
      // (, T-880): the capital is not a small icon in a black canvas.
      const home = pieces.cities.find((c) => c.mine) ?? pieces.units.find((u) => u.mine);
      if (home) {
        plane = home.plane;
        if (plane >= planes) plane = 0;
        setFirstTurnZoom();
        centreAt(home.x, home.y);
      }
    }
    const seen = seenPlanes();
    bothSeen = seen.size > 1;
    currentPlaneSeen = seen.size === 0 || seen.has(plane);
    await hooks.refreshed?.();
    // A battle on the page replaces the map until its results are closed (T-045). The view is the
    // page's own seat's (hotseat included, ), never a hardcoded seat 0.
    battle.sync(battleView);
    host.hidden = battle.active();
    // The plane on show: its tiles re-indexed from zero (plane 1 follows plane 0 in the view's indices).
    const offset = plane * width * height;
    const onPlane = (index: number): boolean => index >= offset && index < offset + width * height;
    const terrain = new Map([...store.snapshot().terrain].filter(([i]) => onPlane(i)).map(([i, v]) => [i - offset, v] as [number, number]));
    minimap = { ...minimapOf(terrain, width, height, plane), viewport: viewportOf(), heading: headingOf() };
    const marks = marksOf(pieces.marks ?? [], plane, width, height);
    for (const c of pieces.cities) {
      if (c.plane !== plane) continue;
      const i = c.y * width + c.x;
      marks.ways.set(i, (marks.ways.get(i) ?? 0) | WAY_TOWN);
    }
    let walkPaths: Map<number, TileRef[]> | undefined;
    if (pendingWalks.size > 0) {
      walkPaths = new Map();
      for (const [id, route] of pendingWalks) {
        const u = pieces.units.find((p) => p.id === id && p.plane === plane);
        if (!u) continue;
        const onPlane = route.filter((s) => s.plane === plane);
        if (onPlane.length < 2) continue;
        const stopIdx = onPlane.findIndex((s, i) => i > 0 && s.x === u.x && s.y === u.y);
        walkPaths.set(id, stopIdx > 0 ? onPlane.slice(0, stopIdx + 1) : onPlane);
      }
      pendingWalks.clear();
    }
    renderer.update({
      width,
      height,
      terrain,
      visible: pieces.visible.filter(onPlane).map((i) => i - offset),
      units: pieces.units.filter((u) => u.plane === plane).map((u) => withBanner(u, ownBanner)),
      cities: pieces.cities.filter((c) => c.plane === plane).map((c) => ({ ...withBanner(c, ownBanner), ...cityLooks.get(c.id), label: cityNameOf(c.id) })),
      ways: marks.ways,
      features: [...marks.features, ...featuresOf(pieces.sites, plane, ownBanner)],
      showNodeOwners: hooks.toggles?.()?.show_node_owners ?? true,
      planeName: PLANE_NAME_TOKENS[plane === 1 ? 1 : 0],
      turn,
      ...(walkPaths && walkPaths.size > 0 ? { walkPaths } : {}),
    });
    syncValidTargets();
    if (nextAfterBattle && !battle.active()) {
      nextAfterBattle = false;
      void inTurn(() => stepOn()).catch((err: unknown) => say(String(err)));
    }
    // A selected unit on another plane: its highlight and path would draw on the shown plane's
    // tiles, so a plane switch without the unit clears the selection instead ().
    if (selected && selected.plane !== plane) clear();
    // A selected unit that is gone is dropped; one still there is drawn again from its new row.
    const current = selected && pieces.units.find((u) => u.id === selected?.id);
    if (selected && !current) return clear();
    if (selected && current) {
      // The unit walked (its Go To at turn start): a path previewed from its old tile is void.
      if (current.x !== selected.x || current.y !== selected.y) {
        target = undefined;
        path = null;
      }
      selected = current;
      const here = new Set(stackOf(current).map((u) => u.id));
      // A new turn gives everyone moves again: who was left out for having none belongs to the group again.
      active = newTurn ? defaultActive(current) : new Set([...active].filter((id) => here.has(id)));
      if (newTurn) {
        target = undefined;
        path = null;
      }
      dropHover();
      renderer.select(current);
      showPath();
    }
    if (hooks.cityOpen?.() && shown && pieces.cities.some((c) => c.id === shown.id && c.mine)) {
      const onTown = (p: { plane: number; x: number; y: number }): boolean => p.plane === shown.plane && p.x === shown.x && p.y === shown.y;
      if (!selected || !onTown(selected)) {
        const inside = pieces.units.filter((u) => u.mine && onTown(u));
        const unit = inside.find(free) ?? inside[0];
        if (unit) select(unit, false);
        else if (selected) return clear();
      }
    }
    notify();
  };

  // The planes on which the seat has explored a tile or has a unit or city.
  const seenPlanes = (): Set<number> => {
    const seen = new Set([...pieces.units, ...pieces.cities].filter((p) => p.mine).map((p) => p.plane));
    for (const index of store.snapshot().terrain.keys()) {
      if (seen.size >= planes) break;
      seen.add(Math.floor(index / (width * height)));
    }
    return seen;
  };

  const say = (text: string, rejected = true): void => hooks.say?.(text, rejected);

  // The path on the map: the previewed one, else the route of the selected unit's standing Go To,
  // so the player sees where the unit will walk by itself at the next turn start.
  const showPath = (): void => {
    const order = summary?.units.find((r) => r.id === selected?.id)?.standing_order;
    const shown = path ?? hoverRoute;
    if (shown) return renderer.setPath(shown.path, { turns: shown.turns, hostile: shown.hostile, faint: !path });
    if (order?.t !== "GoTo") return renderer.setPath(undefined);
    if (standing?.path !== order.path || standing.who !== active) {
      const next = { path: order.path, who: active, turns: [] as number[] };
      standing = next;
      // A failed question leaves the bare way on show.
      void turnsOf(order.path, () => standing !== next)
        .then((turns) => {
          if (standing !== next || !selected) return;
          next.turns = turns;
          showPath();
        })
        .catch(() => undefined);
    }
    renderer.setPath(standing.path, { turns: standing.turns });
  };
  // The Go To on show, for whom its turns were counted, and those turns: it looks like the way of a move being given.
  let standing: { path: TileRef[]; who: ReadonlySet<number>; turns: number[] } | undefined;
  const dropHover = (): void => {
    hoverRoute = null;
    hoverAt = undefined;
  };

  /** Someone or something on a tile the stack would have to fight. */
  const hostileAt = (x: number, y: number): boolean => {
    const on = (p: { plane: number; x: number; y: number }): boolean => p.plane === plane && p.x === x && p.y === y;
    return pieces.units.some((u) => !u.mine && on(u)) || pieces.cities.some((c) => !c.mine && on(c)) || pieces.sites.some((s) => on(s) && !s.cleared && !s.mine);
  };

  const pathOf = (unit: number, x: number, y: number): Promise<PathPreview | null> => {
    const key = `${unit}/${plane}/${x}/${y}`;
    const found = known.get(key) ?? core.pathPreview(activeSeat, unit, x, y);
    known.set(key, found);
    return found;
  };

  // The moves a unit has each turn.
  const speedOf = (id: number): number => cards.get(id)?.moves ?? summary?.units.find((r) => r.id === id)?.moves_left ?? 0;

  /** In which turn the chosen units reach each tile of a way they already have; empty when the core knows no way there now. */
  const turnsOf = async (way: readonly TileRef[], stale: () => boolean): Promise<number[]> => {
    const units = [...active].sort((a, b) => speedOf(a) - speedOf(b) || a - b);
    const end = way[way.length - 1];
    const slowest = units[0];
    if (slowest === undefined || !end) return [];
    const costTo = async (t: TileRef): Promise<number | undefined> => (t.plane === plane && !stale() ? (await pathOf(slowest, t.x, t.y))?.cost : undefined);
    const left = Math.min(...units.map((u) => summary?.units.find((r) => r.id === u)?.moves_left ?? 0));
    const total = await costTo(end);
    return total === undefined ? [] : turnsAlong(await stepCosts(way, total, costTo), left, speedOf(slowest));
  };

  /**
   * The route of the chosen units to a tile, or null when none leads there. `early` gets the bare path before its turns
   * are counted; once `stale` says so, nothing more is asked.
   */
  const routeTo = async (x: number, y: number, early?: (route: Route) => void, stale?: () => boolean): Promise<Route | null> => {
    const rowOf = (id: number) => summary?.units.find((r) => r.id === id);
    const units = [...active].sort((a, b) => speedOf(a) - speedOf(b) || a - b);
    for (const id of units) {
      const found = await pathOf(id, x, y);
      if (!found || found.path.length === 0) continue;
      const hostile = hostileAt(x, y);
      early?.({ ...found, turns: [], hostile });
      const costs = await stepCosts(found.path, found.cost, async (t) => (t.plane === plane && !stale?.() ? (await pathOf(id, t.x, t.y))?.cost : undefined));
      const left = Math.min(...units.map((u) => rowOf(u)?.moves_left ?? 0));
      return { ...found, turns: turnsAlong(costs, left, Math.min(...units.map(speedOf))), hostile };
    }
    return null;
  };

  // The route follows the mouse while a stack is selected: one question at a time, always for the newest tile.
  let asking = false;
  const previewHover = async (): Promise<void> => {
    if (asking) return;
    asking = true;
    try {
      while (hoverAt && selected) {
        const [at, who] = [hoverAt, active];
        const own = selected.x === at.x && selected.y === at.y;
        const stale = (): boolean => hoverAt !== at || active !== who;
        const draw = (route: Route | null): void => {
          if (stale()) return;
          hoverRoute = target ? null : route;
          showPath();
        };
        const route = own ? null : await routeTo(at.x, at.y, draw, stale);
        if (stale()) continue;
        draw(route);
        break;
      }
    } finally {
      asking = false;
    }
  };

  // Picks and commands run one after the other: a quick second click waits for the first one's path
  // preview and then commits it, instead of finding no path yet and only previewing again; and an
  // order or Next turn does not overtake a move that is still on its way.
  let queue: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(act: () => Promise<T>): Promise<T> => {
    const run = queue.then(act);
    queue = run.catch(() => undefined);
    return run;
  };
  const pick = (x: number, y: number): Promise<void> => inTurn(() => pickNow(x, y));

  // Select one of the seat's units, preview its path to a second tile, and move by picking that tile again.
  const pickNow = async (x: number, y: number): Promise<void> => {
    if (inspector) return inspector(plane, x, y);
    if (prompt) {
      // The cast waits for its target: this click is the answer (MAG-10).
      if (!isTileValidTarget(x, y)) return say(english.t("ui/cast/not-target"));
      const answerTarget = async (decision: number, option: string | undefined): Promise<void> => {
        if (option === undefined) return say(english.t("ui/cast/not-target"));
        const reply = await command(builders.Decide({ decision, option }));
        if (reply.t !== "Ok") throw new Error(english.t("map/refused", { reply: JSON.stringify(reply) }));
      };
      if (isUnitTargetRule(prompt.rule)) {
        const atTile = pieces.units.filter((u) => u.plane === plane && u.x === x && u.y === y && (!validTargets || validTargets.has(`unit:${u.id}`)));
        const candidates = matchingTargetUnits(prompt.rule, atTile);
        if (candidates.length === 0) return say(english.t("ui/cast/not-target"));
        if (candidates.length === 1) {
          return answerTarget(prompt.decision, targetOption(prompt.rule, { unit: candidates[0]!.id, plane, x, y }));
        }
        const activePrompt = prompt;
        const views = await Promise.all(candidates.map((u) => core.unitView(activeSeat, u.id)));
        const units: SpellUnitCandidate[] = candidates.map((u, i) => {
          const view = views[i];
          const enchantments = view?.enchantments ?? [];
          const alreadyEnchanted = Boolean(activePrompt.spell && enchantments.some((e) => e.record === activePrompt.spell));
          return {
            id: u.id,
            record: view?.record ?? u.record ?? null,
            mine: u.mine,
            card: view?.card ?? cards.get(u.id),
            hits: view?.hits ?? 0,
            figures: view?.figures ?? 1,
            xp: view?.xp ?? 0,
            level: view?.level ?? 0,
            levelLabel: view?.level_label ?? null,
            enchantments: enchantments.map((e) => e.record),
            eligible: !alreadyEnchanted,
          };
        });
        const eligible = units.filter((u) => u.eligible);
        if (eligible.length === 1) {
          return answerTarget(activePrompt.decision, targetOption(activePrompt.rule, { unit: eligible[0]!.id, plane, x, y }));
        }
        if (hooks.pickSpellUnit) {
          hooks.pickSpellUnit({
            decision: activePrompt.decision,
            rule: activePrompt.rule,
            spell: activePrompt.spell,
            units,
          });
          return;
        }
      }
      const hit = {
        unit: pieces.units.find((u) => u.plane === plane && u.x === x && u.y === y)?.id,
        city: pieces.cities.find((c) => c.plane === plane && c.x === x && c.y === y)?.id,
        plane,
        x,
        y,
      };
      return answerTarget(prompt.decision, targetOption(prompt.rule, hit));
    }
    // The click that answers "Go to" gives the target. Any other one closes an open town (except clicking the open town
    // itself, which keeps it open with its units), and on another town or a unit it goes on to that.
    const on = (p: Piece): boolean => p.plane === plane && p.x === x && p.y === y;
    const town = pieces.cities.find((c) => c.id === (viewed ?? cityId));
    if (!aiming && !(town && on(town)) && hooks.dismissCity?.()) {
      if (!(pieces.cities.some(on) || pieces.units.some(on))) {
        if (selected) clear();
        return;
      }
      if (!mouse && selected) clear();
    }
    stay();
    if (aiming && selected && selected.plane === plane) {
      aiming = false;
      updateCursor(x, y);
      // Its own square takes the order back.
      return selected.x === x && selected.y === y ? notify() : commitOrPreviewMove(x, y, true);
    }
    const city = pieces.cities.find((c) => c.plane === plane && c.x === x && c.y === y);
    const onStack = Boolean(selected && selected.plane === plane && selected.x === x && selected.y === y);
    // A left click looks, it never orders: another side's town or unit opens at once, and whoever was chosen stays
    // chosen. With a stack chosen on a touch screen the tap is the target instead.
    if (mouse || !selected || selected.plane !== plane) {
      if (city && !city.mine) {
        viewed = city.id;
        openCityModal = true;
        return refresh();
      }
      if (pieces.units.some((u) => !u.mine && u.plane === plane && u.x === x && u.y === y)) return lookAt(x, y);
    }
    if (mouse && selected && selected.plane === plane && !(onStack && city?.mine)) {
      // With a mouse the right button moves, so a left click is a fresh choice: whoever was chosen is let go, and what
      // was clicked counts as with nothing selected. A touch screen has only taps, which go on showing and walking the way.
      if (onStack) {
        target = undefined;
        path = null;
        showPath();
        return notify();
      }
      clear();
    }
    const here = (u: Piece): boolean => u.mine && u.plane === plane && u.x === x && u.y === y;
    const own = pieces.units.find(here);
    if (city?.mine && (!selected || selected.plane !== plane || onStack)) {
      return openTown(city);
    }
    if (!selected || selected.plane !== plane) {
      if (selected) clear();
      if (own) {
        select(own);
        if (viewed !== undefined && viewed !== cityId) void refresh();
      } else if (city) {
        viewed = city.id;
        openCityModal = true;
        return refresh();
      }
      return;
    }
    await commitOrPreviewMove(x, y);
  };

  const isNoMoves = (reply: SessionReply): boolean => {
    const error = reply.t === "Rejected" && typeof reply.error === "object" && reply.error !== null && "core" in reply.error ? reply.error.core : undefined;
    return error === "NoMovePoints" || (typeof error === "object" && error !== null && "NoMovePoints" in error);
  };

  // Sends the chosen units along the pinned route. They go together or not at all: when one of them has no moves,
  // the whole group sets off next turn, and an attack is never made without it.
  const commitMove = async (route: Route, x: number, y: number): Promise<void> => {
    hooks.dismissCity?.();
    const units = [...active].sort((a, b) => a - b);
    const movePath = route.path;
    // The unit's own tile picked again: there is nowhere to go, so the selection is let go.
    if (movePath.length < 2) return clear();
    const goTo = (rest: TileRef[]): Promise<SessionReply> => core.submit(activeSeat, builders.UnitOrder({ units, order: { t: "GoTo", path: rest } }) as Command);
    let walked = movePath;
    // An attack that could not be made at once: the stack only walks up to the target.
    let attackLater = false;
    let reply = await core.submit(activeSeat, builders.UnitMove({ units, path: movePath }) as Command);
    if (isNoMoves(reply)) {
      const tired = units.filter((id) => summary?.units.find((u) => u.id === id)?.moves_left === 0).length;
      if (route.hostile) {
        // A Go To never attacks, so the core would drop one that ends on an enemy: the stack walks up to it instead.
        if (movePath.length < 3) {
          // Even with no moves to attack this turn, the player gave up any old Go To by attacking.
          if (units.some((id) => summary?.units.find((u) => u.id === id)?.standing_order)) {
            await core.submit(activeSeat, builders.UnitOrder({ units, order: { t: "Clear" } }) as Command);
            target = undefined;
            path = null;
            await refresh();
          }
          say(english.t("map/attack-no-moves"));
          return;
        }
        walked = movePath.slice(0, -1);
        attackLater = true;
        if (tired === 0) reply = await core.submit(activeSeat, builders.UnitMove({ units, path: walked }) as Command);
      }
      // Out of moves: the pick becomes the stack's Go To for the next turns. It replaces an older one, which would
      // otherwise still walk the stack to the target the player gave up.
      if (isNoMoves(reply)) {
        const queued = await goTo(walked);
        if (queued.t === "Ok") {
          recentMove = { plane, x, y, at: Date.now() };
          clear();
          await refresh();
          if (attackLater) say(english.t("map/attack-later"), false);
          return stepOn();
        }
        reply = queued;
      }
    }
    if (reply.t !== "Ok") {
      say(replyText(reply));
      target = undefined;
      path = null;
      showPath();
      notify();
      return;
    }
    const interrupted = reply.events.some((e) => e.kind.t === "BattleStarted" || e.kind.t === "DecisionRequired");
    let keep = false;
    let trail = walked;
    if (!interrupted) {
      // An enemy nobody had seen can stand in the way: the stack looks for another way from where it stopped and walks on
      // with what it has left. The rest of the way becomes its Go To, which the core works out again every turn.
      const goal = walked[walked.length - 1]!;
      const onGoal = (t: TileRef): boolean => t.plane === goal.plane && t.x === goal.x && t.y === goal.y;
      for (let tries = 0; ; tries++) {
        const latest = await core.seatSummary(activeSeat);
        const moved = units.map((id) => latest.units.find((u) => u.id === id));
        const head = moved[0];
        if (!head || !moved.every((u) => u && u.plane === head.plane && u.x === head.x && u.y === head.y)) break;
        const at = { plane: head.plane, x: head.x, y: head.y };
        const fresh = moved.every((u) => u && u.moves_left > 0);
        if (onGoal(at)) {
          keep = fresh;
          break;
        }
        const stood = trail.findIndex((t) => t.plane === at.plane && t.x === at.x && t.y === at.y);
        const planned = stood >= 0 ? trail.slice(stood) : [];
        // Whoever holds the target is not on a Go To's way: that one ends before it.
        const found = goal.plane === at.plane ? (await core.pathPreview(activeSeat, units[0]!, goal.x, goal.y))?.path : undefined;
        let rest = found && found.length > 1 && onGoal(found[found.length - 1]!) ? found : fresh ? [] : planned;
        if (route.hostile && walked === movePath) rest = rest.slice(0, -1);
        if (rest.length < 2) {
          if (!route.hostile) say(english.t("map/way-blocked"));
          keep = fresh;
          break;
        }
        trail = [...trail.slice(0, Math.max(0, stood)), ...rest];
        if (fresh && tries < 3) {
          const on = await core.submit(activeSeat, builders.UnitMove({ units, path: rest }) as Command);
          if (on.t === "Ok") {
            if (on.events.some((e) => e.kind.t === "BattleStarted" || e.kind.t === "DecisionRequired")) break;
            continue;
          }
        }
        await goTo(rest);
        break;
      }
    }
    if (attackLater && !interrupted) say(english.t("map/attack-later"), false);
    for (const id of units) pendingWalks.set(id, trail);
    emitSfx(CUE.march);
    recentMove = { plane, x, y, at: Date.now() };
    clear();
    await refresh();
    const there = pieces.units.find((u) => u.id === units[0] && u.plane === plane);
    if (there) lastPlace = { plane: there.plane, x: there.x, y: there.y };
    if (interrupted) {
      // A battle or a question comes first; the next unit follows once it is settled.
      if (battle.active()) nextAfterBattle = true;
      else await stepOn();
      return;
    }
    // A stack arriving in an own town opens the town so both the town and its units are shown together.
    const arrivedInTown = there ? pieces.cities.find((c) => c.mine && c.plane === there.plane && c.x === there.x && c.y === there.y) : undefined;
    // A stack with moves left stays in hand, with the same units chosen. A spent one stays until it has arrived.
    const left = renderer.walkLeft?.() ?? 0;
    if (there && (keep || left > 0 || arrivedInTown)) {
      select(there);
      active = new Set(units);
      notify();
      if (arrivedInTown) await refresh();
    }
    if (!keep && !arrivedInTown) await stepOn(left);
  };

  /** Drops the step to the next unit: the player did something else meanwhile. */
  const stay = (): void => {
    clearTimeout(nextStep);
    nextStep = undefined;
  };

  /** Whoever has done its part makes room for the next unit that waits for orders; with none left nothing is chosen. */
  const stepOn = async (after = 0): Promise<void> => {
    stay();
    const go = async (): Promise<void> => {
      // Nothing is taken out of the player's hands: not while something else is open, nor from a stack that can still act.
      if (battle.active() || prompt || inspector || hooks.busy?.()) return;
      if (selected && [...active].some((id) => idleUnits(summary?.units ?? []).includes(id))) return;
      if (!(await showNext()) && selected) clear();
    };
    if (after <= 0) return go();
    // A button held down is aiming for the stack still chosen: the step waits for its release.
    const due = (): void => {
      if (held) nextStep = setTimeout(due, 100);
      else void inTurn(go).catch((err: unknown) => say(String(err)));
    };
    nextStep = setTimeout(due, after);
  };

  /** A treaty an attack might break. Whose units they are is not known from outside, so any pact or alliance counts. */
  const treatyAtRisk = (x: number, y: number): boolean =>
    (books.magic?.rivals.some((r) => r.treaty === 1 || r.treaty === 2) ?? false) &&
    [...pieces.units, ...pieces.cities].some((p) => !p.mine && p.plane === plane && p.x === x && p.y === y);

  const commitOrPreviewMove = async (x: number, y: number, atOnce = false): Promise<void> => {
    if (!selected || selected.plane !== plane) return;
    if (active.size === 0) return say(english.t("ui/stack/note/none"));
    // A second pick on a previewed target commits (before the self-tile branch, so a zero-length
    // preview of the unit's own tile can also be committed with a second click on it, T-882).
    if (target?.x === x && target?.y === y && path) return commitMove(path, x, y);
    dropHover();
    // Picking the selected unit's own tile previews a zero-length path to it, so "Go to" is offered and
    // the core's refusal surfaces as a rejection toast (T-882). A second pick on that same target commits.
    const own = selected.x === x && selected.y === y;
    path = own ? { path: [{ plane, x, y }], cost: 0, turns: [0], hostile: false } : await routeTo(x, y);
    target = path ? { x, y } : undefined;
    if (!path) say(english.t("map/no-path"));
    else if (atOnce) {
      if (!path.hostile || !treatyAtRisk(x, y)) return commitMove(path, x, y);
      say(english.t("map/attack-treaty"));
    }
    showPath();
    notify();
  };

  // Other units were chosen: a pinned target gets the new group's route.
  const chosenChanged = async (): Promise<void> => {
    const at = target;
    dropHover();
    path = null;
    if (at && active.size > 0) path = await routeTo(at.x, at.y);
    if (!path) target = undefined;
    showPath();
    notify();
  };

  function updateCursor(x?: number, y?: number): void {
    if (inspector) {
      renderer.setCursor?.("crosshair");
      return;
    }
    if (prompt) {
      if (x !== undefined && y !== undefined && validTargets) {
        renderer.setCursor?.(isTileValidTarget(x, y) ? "pointer" : "not-allowed");
      } else {
        renderer.setCursor?.("crosshair");
      }
      return;
    }
    if (x !== undefined && y !== undefined) {
      const hasUnit = pieces.units.some((u) => u.plane === plane && u.x === x && u.y === y);
      const hasCity = pieces.cities.some((c) => c.plane === plane && c.x === x && c.y === y);
      if (hasUnit || hasCity) {
        renderer.setCursor?.("pointer");
        return;
      }
    }
    if (selected) renderer.setCursor?.("crosshair");
    else renderer.setCursor?.("grab");
  }

  /** Opens an own town and chooses the units in it: the side scroll shows both. Who is chosen there already stays so. */
  const openTown = (city: Piece): Promise<void> => {
    const on = (p: Piece): boolean => p.plane === city.plane && p.x === city.x && p.y === city.y;
    viewed = city.id;
    openCityModal = true;
    if (!selected || !on(selected)) {
      const inside = pieces.units.filter((u) => u.mine && on(u));
      const unit = inside.find(free) ?? inside[0];
      // The refresh draws both at once.
      if (unit) select(unit, false);
      else if (selected) clear();
    }
    return refresh();
  };

  const select = (piece: Piece, draw = true): void => {
    // Selecting a unit in an own town shows that town too; selecting elsewhere closes an open town.
    const ownTown = pieces.cities.find((c) => c.mine && c.plane === piece.plane && c.x === piece.x && c.y === piece.y);
    if (ownTown) {
      viewed = ownTown.id;
      openCityModal = true;
    } else {
      const town = pieces.cities.find((c) => c.id === (viewed ?? cityId));
      if (!town || town.plane !== piece.plane || town.x !== piece.x || town.y !== piece.y) hooks.dismissCity?.();
    }
    stay();
    aiming = false;
    selected = piece;
    renderer.setRightOrders?.(true);
    crossing = false;
    active = defaultActive(piece);
    target = undefined;
    path = null;
    dropHover();
    lastPlace = { plane: piece.plane, x: piece.x, y: piece.y };
    renderer.select(piece);
    updateCursor();
    showPath();
    if (draw) {
      notify();
      if (ownTown && (!hooks.cityOpen?.() || viewed !== cityId)) void refresh();
    }
    void lookAcross(piece);
  };

  // Whether the selected stack stands where it may cross planes (a tower, Planar Travel, an Astral Gate).
  const lookAcross = async (piece: Piece): Promise<void> => {
    if (planes <= 1) return;
    const tower = pieces.sites.some((s) => s.kind === SITE_TOKENS.tower && s.plane === piece.plane && s.x === piece.x && s.y === piece.y);
    const city = pieces.cities.find((c) => c.mine && c.plane === piece.plane && c.x === piece.x && c.y === piece.y);
    const leads = (record: string): boolean => ACROSS_SUFFIX.some((name) => record.endsWith(name));
    let way = tower || (city !== undefined && ((await core.cityView(activeSeat, city.id))?.enchantments.some((e) => leads(e.record)) ?? false));
    for (const u of way ? [] : stackOf(piece)) {
      const view = await core.unitView(activeSeat, u.id);
      way ||= view !== null && (view.enchantments.some((e) => leads(e.record)) || view.abilities.some(leads));
    }
    if (way === crossing || selected !== piece) return;
    crossing = way;
    notify();
  };

  const clear = (): void => {
    stay();
    aiming = false;
    selected = undefined;
    renderer.setRightOrders?.(false);
    crossing = false;
    active = new Set();
    target = undefined;
    path = null;
    dropHover();
    renderer.select(undefined);
    renderer.setPath(undefined);
    updateCursor();
    notify();
  };

  // The keyboard's view actions: scroll the window, centre on the selected unit (and its plane), switch plane.
  // The scroll steps read the renderer's live origin (drag and zoom change it directly), never the
  // stale copy in this file, so a keyboard scroll after a drag no longer snaps back ().
  const currentOrigin = (): { x: number; y: number } => {
    const view = renderer.viewOrigin?.();
    return view ? { x: view.x, y: view.y } : origin;
  };
  const to = (x: number, y: number): void => {
    const { tilesY } = tileWindow();
    origin = { x, y: Math.min(Math.max(0, y), Math.max(0, height - tilesY)) };
    renderer.scrollTo(origin.x, origin.y);
    if (minimap) minimap = { ...minimap, viewport: viewportOf(), heading: headingOf() };
  };
  // The player zoomed or dragged on the canvas: scroll keys and the minimap's window go on from there.
  renderer.onView?.(() => {
    const view = renderer.viewOrigin?.();
    if (!view) return;
    origin = { x: view.x, y: view.y };
    if (!minimap) return;
    minimap = { ...minimap, viewport: viewportOf(), heading: headingOf() };
    notify();
  });
  const centreAt = (x: number, y: number): void => {
    const { tilesX, tilesY } = tileWindow();
    to(x - Math.floor(tilesX / 2), y - Math.floor(tilesY / 2));
  };
  // The first-turn zoom (, T-880): focus the starting town at full zoom in (`MAX_ZOOM`).
  const setFirstTurnZoom = (): void => {
    renderer.setZoom?.(MAX_ZOOM);
  };
  const view = async (action: ViewAction): Promise<void> => {
    switch (action) {
      case "scrollLeft": {
        const cur = currentOrigin();
        return to(cur.x - 1, cur.y);
      }
      case "scrollRight": {
        const cur = currentOrigin();
        return to(cur.x + 1, cur.y);
      }
      case "scrollUp": {
        const cur = currentOrigin();
        return to(cur.x, cur.y - 1);
      }
      case "scrollDown": {
        const cur = currentOrigin();
        return to(cur.x, cur.y + 1);
      }
      case "scrollHome": {
        const cur = currentOrigin();
        return to(0, cur.y);
      }
      case "scrollEnd": {
        const cur = currentOrigin();
        return to(Math.max(0, width - tileWindow().tilesX), cur.y);
      }
      case "scrollPageUp": {
        const cur = currentOrigin();
        return to(cur.x, cur.y - tileWindow().tilesY);
      }
      case "scrollPageDown": {
        const cur = currentOrigin();
        return to(cur.x, cur.y + tileWindow().tilesY);
      }
      case "centre": {
        const focusPiece = selected ?? pieces.cities.find((c) => c.mine) ?? pieces.units.find((u) => u.mine);
        if (!focusPiece) return;
        const changed = plane !== focusPiece.plane;
        plane = focusPiece.plane;
        centreAt(focusPiece.x, focusPiece.y);
        if (changed) await refresh();
        else notify();
        return;
      }
      case "plane": {
        // One plane has nothing to switch to; the screen says so.
        if (planes <= 1) return refresh();
        plane = (plane + 1) % planes;
        return refresh();
      }
    }
  };

  renderer.onPick((x, y) => void pick(x, y).catch((err: unknown) => say(String(err))));

  // Double-click opens the City Screen on an own city (even with a garrisoned unit) or the Unit
  // Detail Window on an own unit. Another side's unit opens with the first click already.
  const doublePick = (x: number, y: number): Promise<void> =>
    inTurn(async () => {
      if (inspector || prompt) return;
      if (recentMove && recentMove.plane === plane && recentMove.x === x && recentMove.y === y && Date.now() - recentMove.at < 1000) return;
      const city = pieces.cities.find((c) => c.mine && c.plane === plane && c.x === x && c.y === y);
      if (city) {
        return openTown(city);
      }
      // Double-clicking a tile to move/merge a unit onto it must not open the Unit Info Dialog ().
      if (selected && (selected.plane !== plane || selected.x !== x || selected.y !== y)) return;
      const unit = pieces.units.find((u) => u.mine && u.plane === plane && u.x === x && u.y === y);
      if (unit) {
        watched = unit.id;
        const view = await core.unitView(activeSeat, unit.id);
        if (!view) watched = undefined;
        hooks.unit?.(view);
      }
    });
  renderer.onDoublePick?.((x, y) => void doublePick(x, y).catch((err: unknown) => say(String(err))));

  // The Surveyor's map mode (T-891) and passive tile/entity hover readout (no right-click needed):
  const handleHover = (x: number, y: number): void => {
    updateCursor(x, y);
    if (hoverListener) {
      hoverListener(x, y);
      return;
    }
    hooks.hover?.({ plane, x, y });
    if (!mouse || !selected || inspector || prompt || (hoverAt?.x === x && hoverAt.y === y)) return;
    hoverAt = { x, y };
    showSite();
    void previewHover().catch((err: unknown) => say(String(err)));
  };
  const leaveHover = (): void => {
    hooks.hover?.(undefined);
    const drawn = hoverRoute !== null;
    dropHover();
    showSite();
    if (drawn) showPath();
  };
  // Only a mouse hovers and right-clicks; a long press on a touch screen shows the route first.
  let mouse = false;
  const notePointer = (e: PointerEvent): void => {
    mouse = e.pointerType === "mouse";
    held = e.buttons > 0;
  };
  host.addEventListener("pointermove", notePointer, true);
  host.addEventListener("pointerdown", notePointer, true);
  host.addEventListener("pointerup", notePointer, true);
  host.addEventListener("pointercancel", notePointer, true);
  (renderer as unknown as { onHover?: (handler: (x: number, y: number) => void, leave: () => void) => void }).onHover?.(handleHover, leaveHover);
  host.addEventListener("pointerleave", leaveHover);

  // The window of another side's unit on a tile.
  const lookAt = async (x: number, y: number): Promise<void> => {
    const unit = pieces.units.find((u) => u.plane === plane && u.x === x && u.y === y && !u.mine);
    if (!unit) return;
    watched = unit.id;
    const view = await core.unitView(activeSeat, unit.id);
    if (!view) watched = undefined;
    return hooks.unit?.(view);
  };
  // The right button only gives orders: with nobody chosen, or on the stack's own square, it does nothing.
  renderer.onHelp((x, y) => {
    if (inspector || prompt || !selected || selected.plane !== plane || (selected.x === x && selected.y === y)) return;
    stay();
    const atOnce = mouse || aiming;
    aiming = false;
    void inTurn(() => commitOrPreviewMove(x, y, atOnce)).catch((err: unknown) => say(String(err)));
  });
  await refresh(live);

  const command = async (cmd: Command): Promise<SessionReply> => {
    // Next turn ends the turn of every local seat; when the controller owns EndTurn (Hotseat handover),
    // it hides the outgoing seat's map and refreshes only when the next human confirms.
    const reply = await submitForSeats(core, controller, summary ?? (await core.seatSummary(activeSeat)), cmd);
    if (!(cmd.t === "EndTurn" && controller.endTurn)) await refresh();
    // A new turn starts with the first unit that waits for orders.
    if (cmd.t === "EndTurn" && !controller.endTurn && reply.t === "Ok") {
      if (battle.active()) nextAfterBattle = true;
      else await stepOn();
    }
    return reply;
  };

  const explain = async (stat: number): Promise<Explanation> => {
    if (cityId === undefined) throw new Error(english.t("map/error/no-city"));
    const reply = await core.explain(activeSeat, { stat, subject: { kind: "City", id: cityId } });
    if (reply.t !== "Ok") throw new Error(english.t("map/refused", { reply: JSON.stringify(reply) }));
    return reply.explanation;
  };


  const debug: MapDebug = {
    ready: true,
    stats: () => renderer.stats(),
    fogAt: (x, y) => renderer.fogAt(x, y),
    pick,
    unit: () => {
      const mine = pieces.units.find((u) => u.mine);
      return mine && { x: mine.x, y: mine.y };
    },
    preview: () => path?.path.map(({ x, y }) => ({ x, y })) ?? null,
    origin: () => origin,
    point: (x, y) => renderer.pointOf?.(x, y) ?? null,
    zoom: () => renderer.zoomLevel?.() ?? 1,
    plane: () => plane,
    size: () => ({ width, height, seats: summary ? controller.seats(summary) : [] }),
    help: lookAt,
    wizard: () => summary?.wizard,
    rival: async () => (await core.seatSummary(activeSeat === 0 ? 1 : 0)).wizard ?? undefined,
    pieces: () => ({ units: pieces.units, cities: pieces.cities.map((c) => ({ ...c, race: cityRaces.get(c.id) })) }),
    selected: () => selected,
  };
  (window as unknown as { mystMap: MapDebug }).mystMap = debug;
  const world: MapHandle["world"] = (which) => {
    const offset = which * width * height;
    const terrain = new Map([...store.snapshot().terrain].filter(([i]) => i >= offset && i < offset + width * height).map(([i, v]) => [i - offset, v] as [number, number]));
    return { minimap: minimapOf(terrain, width, height, which), cities: pieces.cities.filter((c) => c.plane === which).map((c) => ({ x: c.x, y: c.y, mine: c.mine })) };
  };

  // The Surveyor's map mode (T-891) and passive tile hover readout in Node too.
  (debug as unknown as { hover?: (x: number, y: number) => void }).hover = handleHover;

  const focus: MapHandle["focus"] = async ({ city, unit, open }) => {
    const piece = city !== undefined ? pieces.cities.find((c) => c.id === city) : pieces.units.find((u) => u.id === unit);
    if (!piece) return false;
    plane = piece.plane;
    centreAt(piece.x, piece.y);
    if (city !== undefined) viewed = city;
    if (city !== undefined && open) {
      const own = pieces.cities.find((c) => c.id === city && c.mine);
      if (own) await openTown(own);
      else {
        openCityModal = true;
        await refresh();
      }
    } else await refresh();
    return true;
  };

  /** Chooses the next stack that waits for orders and shows it; false when there is none. */
  const showNext = async (unitId?: number): Promise<boolean> => {
    const idle = new Set(idleUnits(summary?.units ?? []));
    const movable = pieces.units.filter((u) => u.mine && idle.has(u.id)).sort((a, b) => a.id - b.id);
    if (movable.length === 0) return false;
    const picked = unitId !== undefined ? movable.find((u) => u.id === unitId) : undefined;
    // One stop per stack, not per unit. Units left behind on the stack's own tile come first, then the tiles in turn;
    // with nothing selected the walk goes on at the nearest stack.
    const spot = (u: { plane: number; x: number; y: number }): string => `${u.plane}/${u.x}/${u.y}`;
    const stops = movable.filter((u, i) => movable.findIndex((v) => spot(v) === spot(u)) === i);
    const at = selected ? stops.findIndex((u) => spot(u) === spot(selected!)) : -1;
    const behind = at >= 0 && ![...active].some((id) => idle.has(id));
    const far = (u: Piece): number => {
      if (!lastPlace) return 0;
      const dx = Math.abs(u.x - lastPlace.x);
      return (u.plane === lastPlace.plane ? 0 : width + height) + Math.max(Math.min(dx, width - dx), Math.abs(u.y - lastPlace.y));
    };
    const nearest = stops.reduce((best, u) => (far(u) < far(best) ? u : best));
    const target = picked ?? (at < 0 ? nearest : behind ? stops[at]! : stops[(at + 1) % stops.length]!);
    const planeChanged = plane !== target.plane;
    plane = target.plane;
    centreAt(target.x, target.y);
    if (planeChanged) await refresh();
    select(target);
    return true;
  };

  const resetView = async (): Promise<void> => {
    stay();
    aiming = false;
    nextAfterBattle = false;
    renderer.setRightOrders?.(false);
    selected = undefined;
    crossing = false;
    active = new Set();
    target = undefined;
    path = null;
    viewed = undefined;
    openCityModal = false;
    prompt = undefined;
    validTargets = undefined;
    inspector = undefined;
    hoverListener = undefined;
    watched = undefined;
    memory = undefined;
    plane = 0;
    shownPlane = undefined;
    origin = { x: 0, y: 0 };
    renderer.select(undefined);
    renderer.setPath(undefined);
    hooks.unit?.(null);
    await refresh(true);
  };

  return {
    command: (cmd) => {
      stay();
      return inTurn(() => command(cmd));
    },
    explain,
    refresh: () => refresh(),
    view,
    closeUnit: () => void (watched = undefined),
    setTarget: (next) => {
      prompt = next;
      validTargets = next?.valid_targets ? new Set(next.valid_targets) : undefined;
      syncValidTargets();
      updateCursor();
    },
    wizard: () => summary?.wizard,
    owns: () => ({ cities: new Set(pieces.cities.filter((c) => c.mine).map((c) => c.id)), units: new Set(pieces.units.filter((u) => u.mine).map((u) => u.id)) }),
    pieces: () => ({ units: pieces.units, cities: pieces.cities.map((c) => ({ ...c, race: cityRaces.get(c.id) })), sites: pieces.sites }),
    books: () => books,
    idle: () => idleUnits(summary?.units ?? []),
    width: () => width,
    planes: () => ({ plane, other: otherPlane() }),
    world,
    focus,
    cycleCity: async (delta) => {
      const own = pieces.cities.filter((c) => c.mine).sort((a, b) => a.id - b.id);
      if (own.length === 0) return false;
      const curId = viewed ?? cityId;
      const idx = curId === undefined ? 0 : Math.max(0, own.findIndex((c) => c.id === curId));
      const target = own[(idx + delta + own.length) % own.length]!;
      plane = target.plane;
      centreAt(target.x, target.y);
      await openTown(target);
      return true;
    },
    setInspector: (next) => {
      inspector = next;
      updateCursor();
    },
    setHoverListener: (next) => void (hoverListener = next),
    selectUnit: (unit) => {
      const piece = pieces.units.find((u) => u.id === unit && u.mine);
      if (piece) select(piece);
    },
    letGo: clear,
    go: () =>
      inTurn(async () => {
        if (path && target && path.path.length > 1) return commitMove(path, target.x, target.y);
        if (!selected || active.size === 0) return;
        stay();
        target = undefined;
        path = null;
        showPath();
        aiming = !aiming;
        if (aiming) say(english.t("map/aim"), false);
        notify();
      }),
    crossPlane: () =>
      inTurn(async () => {
        if (planes <= 1 || !selected || active.size === 0) return;
        const from = selected.plane;
        const other = (from + 1) % planes;
        const { x, y } = selected;
        const units = [...active].sort((a, b) => a - b);
        const reply = await core.submit(activeSeat, builders.UnitMove({ units, path: [{ plane: from, x, y }, { plane: other, x, y }] }) as Command);
        if (reply.t === "Ok") {
          plane = other;
          return refresh();
        }
        say(replyText(reply));
      }),
    release: () => {
      if (aiming) {
        aiming = false;
        return notify();
      }
      if (!target) return clear();
      target = undefined;
      path = null;
      showPath();
      notify();
    },
    nextUnit: (unitId) => {
      stay();
      return showNext(unitId);
    },
    openUnit: async (unit) => {
      watched = unit;
      const view = await core.unitView(activeSeat, unit);
      if (!view) watched = undefined;
      hooks.unit?.(view);
    },
    toggleUnit: (unit) => {
      const piece = pieces.units.find((u) => u.id === unit && u.mine);
      if (!piece) return;
      stay();
      if (!selected || stackOf(selected).every((u) => u.id !== unit)) return select(piece);
      active = new Set(active.has(unit) ? [...active].filter((id) => id !== unit) : [...active, unit]);
      notify();
      void inTurn(chosenChanged).catch((err: unknown) => say(String(err)));
    },
    pointOf: (x, y) => renderer.pointOf?.(x, y),
    centre: async (x, y, on) => {
      const changed = on !== undefined && on < planes && on !== plane;
      if (changed) plane = on;
      centreAt(x, y);
      if (changed) await refresh();
      else notify();
    },
    glideTo: (x, y) => {
      if (renderer.glideTo) {
        renderer.glideTo(x, y);
        // From far away the view is there at once and no frame reports it.
        const view = renderer.viewOrigin?.();
        if (view) origin = { x: view.x, y: view.y };
        if (minimap) minimap = { ...minimap, viewport: viewportOf(), heading: headingOf() };
      } else centreAt(Math.floor(x), Math.floor(y));
      notify();
    },
    steer: (dx, dy) => {
      if (!renderer.steer) return false;
      renderer.steer(dx, dy);
      return true;
    },
    reset: resetView,
    setSeat: async (nextSeat) => {
      activeSeat = nextSeat;
      await resetView();
    },
    setController: (next) => {
      controller = next;
    },
    dispose: () => {
      stay();
      renderer.destroy?.();
    },
  };
}

type Accepted = Extract<SessionReply, { t: "Ok" }>;

async function submitOk(core: CoreClient, cmd: Command): Promise<Accepted> {
  const reply = await core.submit(SEAT, cmd);
  if (reply.t !== "Ok") throw new Error(english.t("map/refused", { reply: JSON.stringify(reply) }));
  return reply;
}

/** The wizard a `CreateWizard` reply made. */
function wizardOf(reply: Accepted): number {
  const found = reply.events.find((e: Event) => e.kind.t === "WizardCreated");
  if (found?.kind.t !== "WizardCreated") throw new Error(english.t("map/error/no-wizard"));
  return found.kind.wizard;
}

/** The unit a `Spawn` reply made. */
function unitOf(reply: Accepted): number {
  const found = reply.events.find((e: Event) => e.kind.t === "Spawned");
  if (found?.kind.t !== "Spawned") throw new Error(english.t("map/error/no-unit"));
  return found.kind.unit;
}
