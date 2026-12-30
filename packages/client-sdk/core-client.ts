// CoreClient: the main thread's only way to the core. Each call is one postMessage round trip with
// one coarse crossing: a command in, a reply out, a seat view, an explain query or the hash
// (architecture §1, §11).
import type { SavedWizard } from "./save-format";
import { decode, encode } from "@msgpack/msgpack";
import type { Command } from "./generated/Command";
import type { ControllerKind } from "./generated/ControllerKind";
import type { ExplainQuery } from "./generated/ExplainQuery";
import type { ExplainReply } from "./generated/ExplainReply";
import type { MapPieces } from "./generated/MapPieces";
import type { BattleView } from "./generated/BattleView";
import type { CityBuildInfo } from "./generated/CityBuildInfo";
import type { CityView } from "./generated/CityView";
import type { UnitCard } from "./generated/UnitCard";
import type { UnitView } from "./generated/UnitView";
import type { ArmiesView, AstroRow, BattleInfoView, CitiesOverviewView, DecisionRow, DesignerView, HistoryView, MagicView, QuoteView, RangedPreviewView, ScoreBreakdownView, SpellsView, TaxView, TileInfoView, TreasureRow } from "./generated/UiViews";
import type { ItemDesign } from "./generated/ItemDesign";
import type { WireInstalledMod } from "./generated/LoadMods";
import type { PathPreview } from "./generated/PathPreview";
import type { SeatSummary } from "./generated/SeatSummary";
import type { SeatBatch } from "./generated/SeatBatch";
import type { SessionError } from "./generated/SessionError";
import type { SeatViewWire } from "./generated/SeatView";
import type { SessionReply } from "./generated/SessionReply";
import type { CoreBody, CoreRequest, CoreResponse } from "./protocol";

/**
 * What `startGame` sends (T-302, design): the new-game options and the setup numbers read from
 * the Core content rows (the core does not link the content loader, design). It mirrors `mysteries_wasm::start::StartRequest`.
 */
export interface StartGameRequest {
  /** A u64 as a decimal string. */
  seed: string;
  difficulty: string;
  /** AI wizards; the human is one more. */
  opponents: number;
  land: "small" | "medium" | "large";
  magic: "weak" | "normal" | "powerful";
  width: number;
  height: number;
  /** The human's banner; empty takes the first of the palette. */
  banner: string;
  /** False turns random events off for the whole game (SYS-02, T-854); absent leaves them on. */
  random_events?: boolean;
  /** Difficulty IDs with their starting gold, easiest first. */
  difficulties: [string, number][];
  /** Banner IDs in palette order. */
  banners: string[];
  /** The named integers of every `ruleConstants` record. */
  constants: Record<string, number>;
  /**
   * The starting spells of the human wizard (SET-11), checked by the core against `books`, `spells` and
   * `spell_ranks` (T-390). With `books` and `picks` empty the human's start is unchanged.
   */
  picks?: string[];
  /** The human wizard's books, realm ID to count (T-390). */
  books?: Record<string, number>;
  /** The human wizard's wizardTraits (SET-07, T-828): they decide the Lunarias start on Lunarius and the races it may take (WLD-31, T-805). */
  wizardTraits?: string[];
  /** The human wizard's name and portrait index (SET-07, T-828), as the player chose or typed them. */
  name?: string;
  portrait?: number;
  /**
   * Per-seat wizard starts of a hotseat game (T-861, LP-09): each human seat's banner, picks, books and
   * wizardTraits. A seat without an entry, and the legacy fields above for seat 0, behave as before.
   */
  seats?: { seat: number; banner?: string; picks?: string[]; books?: Record<string, number>; wizardTraits?: string[] }[];
  /** The spell rows the picks are checked against (T-390); `rarity` is `common`, `uncommon`, `rare` or `veryRare`. */
  spells?: { id: string; realm: string; rarity: string }[];
  /** The `spellRanks` rows: `counts` and `starts` per rarity, most common first (`starts` has no very rare). */
  spell_ranks?: { books: number; counts: [number, number, number, number]; starts: [number, number, number] }[];
  /** The terrain code that is not land, and the land codes (a code is the position in the sorted terrain IDs). */
  ocean: number;
  terrains: number[];
  /** The capital from the `startingCity` record; absent takes the core's default. */
  capital?: { population: number; farmers: number; fortress: boolean; buildings: string[]; units: string[]; units_by_race?: Record<string, string[]> };
  /** The race ID of each seat in seat order, the human's first (SET-13, T-350). */
  races?: string[];
  /** The AI profile ID of every AI seat, from the `aiProfile` record (T-350, design). */
  ai_profile?: string;
  /** A hotseat start with no human seat: every wizard is an AI and the page watches (AI vs AI). */
  spectate?: boolean;
  /** The `aiProfile` content row `ai_profile` names: the personalities and objectives the AI seats roll (T-097). */
  ai_profile_spec?: unknown;
  /** The `aiStart` block of each difficulty record that has one, by difficulty ID (T-097b1). */
  ai_start?: Record<string, unknown>;
  /** The Core unit tables by record ID (T-310); the core drops abilities its registry lacks. */
  unit_profiles?: Record<string, Record<string, number>>;
  unit_movement?: Record<string, { movement: string; transport: number }>;
  unit_abilities?: Record<string, string[]>;
  unit_ability_values?: Record<string, Record<string, number>>;
  /** The `combat:modifier` and `combat:ability` effects of the spell records by ID (T-720); the core drops abilities its registry lacks. */
  enchant_effects?: Record<string, string[]>;
  /** Every content row after the mod load (T-803): with them the game is a Core game (ruleset, phases, two planes, turn pipeline). */
  content?: unknown[];
  /** The schema version the `content` rows are written in; absent means the current one (rows from the mod loader). */
  content_schema?: number;
}

export interface CoreSetup {
  /** A u64 as a decimal string: JS numbers cannot hold every seed. */
  seed: string;
  width: number;
  height: number;
  debug: boolean;
  /** `[seat, kind]` pairs for the host's controllers. */
  controllers: [number, ControllerKind][];
  /** The map demo game with fog and sight (T-043, design) instead of the replay game. */
  demo?: boolean;
}

/** One accepted hotseat input as one local seat receives it (T-048b, `mysteries_wasm::hotseat`). */
/** The numbers of a hotseat seat's top bar (T-851). */
export interface HotseatSeatHud {
  seat: number;
  turn: number;
  gold: number;
  mana: number;
  food: number;
}

export type HotseatBatch = SeatBatch & { seat: number };

/** A hotseat reply: `Ok` carries one batch per local seat the input reached. `t` names the variant. */
export type HotseatReply = { t: "Ok"; batches: HotseatBatch[] } | { t: "Rejected"; error: SessionError } | { t: "BadInput"; message: string };

// 64-bit integers in replies (seq, hash) decode as BigInt, as the boundary types declare.
const decodeReply = <T>(bytes: Uint8Array): T => decode(bytes, { useBigInt64: true }) as T;

/** The screens' views `ui_view` answers (`mysteries_wasm::game::GameHandle::ui_view`). */
const UiKind = {
  Magic: 0,
  Spells: 1,
  Armies: 2,
  Designer: 3,
  Quote: 4,
  Decisions: 5,
  Tile: 6,
  History: 7,
  Astrologer: 8,
  Tax: 9,
  Treasure: 10,
  BattleInfo: 11,
  RangedPreview: 12,
  BattleAutoStep: 13,
  ScoreBreakdown: 14,
  CitiesOverview: 15,
  MeleePreview: 16,
  CityBuilds: 17,
  UnitCards: 18,
} as const;

export class CoreClient {
  private next = 1;
  private readonly pending = new Map<number, (res: CoreResponse) => void>();
  private readonly replyListeners = new Set<(reply: SessionReply) => void>();
  private readonly hotseatListeners = new Set<(reply: HotseatReply) => void>();

  constructor(private readonly worker: Worker) {
    worker.addEventListener("message", (e: MessageEvent<CoreResponse>) => {
      const settle = this.pending.get(e.data.id);
      this.pending.delete(e.data.id);
      settle?.(e.data);
    });
  }

  init(setup: CoreSetup): Promise<void> {
    const controllers = new Uint8Array(encode(setup.controllers));
    return this.call({
      op: "init",
      seed: setup.seed,
      width: setup.width,
      height: setup.height,
      debug: setup.debug,
      controllers,
      demo: setup.demo ?? false,
    }).then(() => undefined);
  }

  /** The seat is the caller's; the host checks it. */
  submit(seat: number, cmd: Command): Promise<SessionReply> {
    return this.call({ op: "submit", seat, cmd: new Uint8Array(encode(cmd, { useBigInt64: true })) }).then((b) => {
      const reply = decodeReply<SessionReply>(b as Uint8Array);
      for (const listener of this.replyListeners) listener(reply);
      return reply;
    });
  }

  /** Calls `listener` with every reply to `submit`, whichever screen sent the command (T-115a: game end). */
  onReply(listener: (reply: SessionReply) => void): () => void {
    this.replyListeners.add(listener);
    return () => void this.replyListeners.delete(listener);
  }

  /** Calls `listener` with every reply of the hotseat session: one batch of events per human seat. */
  onHotseatReply(listener: (reply: HotseatReply) => void): () => void {
    this.hotseatListeners.add(listener);
    return () => void this.hotseatListeners.delete(listener);
  }

  private hotseatReply(bytes: unknown): HotseatReply {
    const reply = decodeReply<HotseatReply>(bytes as Uint8Array);
    for (const listener of this.hotseatListeners) listener(reply);
    return reply;
  }

  seatView(seat: number): Promise<SeatViewWire> {
    return this.call({ op: "seatView", seat }).then((b) => decodeReply<SeatViewWire>(b as Uint8Array));
  }

  /** The seat's summary: its wizard (the lowest ID of its wizards) and its own state in brief (T-500). */
  seatSummary(seat: number): Promise<SeatSummary> {
    return this.call({ op: "seatSummary", seat }).then((b) => decodeReply<SeatSummary>(b as Uint8Array));
  }

  /** One query for one stat of one subject, as the seat sees it. */
  explain(seat: number, query: ExplainQuery): Promise<ExplainReply> {
    const bytes = new Uint8Array(encode(query));
    return this.call({ op: "explain", seat, query: bytes }).then((b) => decodeReply<ExplainReply>(b as Uint8Array));
  }

  /** The seat's units, cities and visible tiles (T-043). One crossing per refresh. */
  mapPieces(seat: number): Promise<MapPieces> {
    return this.call({ op: "mapPieces", seat }).then((b) => decodeReply<MapPieces>(b as Uint8Array));
  }

  /** The cheapest path of one of the seat's units to a tile and its cost, or null (T-043, design). */
  pathPreview(seat: number, unit: number, x: number, y: number): Promise<PathPreview | null> {
    return this.call({ op: "pathPreview", seat, unit, x, y }).then((b) => decodeReply<PathPreview | null>(b as Uint8Array));
  }

  /** The battle the seat leads a side of, or null when there is none (T-045, design). */
  battleView(seat: number): Promise<BattleView | null> {
    return this.call({ op: "battleView", seat }).then((b) => decodeReply<BattleView | null>(b as Uint8Array));
  }

  /** The city the seat sees, for its panel, or null when it sees none (T-044a, design). */
  /** The unit window's view of one unit the seat sees, or null (T-107a). */
  unitView(seat: number, unit: number): Promise<UnitView | null> {
    return this.call({ op: "unitView", seat, unit }).then((b) => decodeReply<UnitView | null>(b as Uint8Array));
  }

  /** The Magic screen's view of the seat's wizard, or null without one (T-109). */
  magicView(seat: number): Promise<MagicView | null> {
    return this.ui(seat, UiKind.Magic);
  }

  /** The research screen's and the spellbook's view (T-109a). */
  spellsView(seat: number): Promise<SpellsView | null> {
    return this.ui(seat, UiKind.Spells);
  }

  /** The Armies, hero and vault screens' view (T-110). */
  armiesView(seat: number): Promise<ArmiesView | null> {
    return this.ui(seat, UiKind.Armies);
  }

  /** The item designer's choices (T-110a). */
  designerView(seat: number): Promise<DesignerView | null> {
    return this.ui(seat, UiKind.Designer);
  }

  /** The core's price for one design, line by line, or its refusal (T-110a). */
  itemQuote(seat: number, design: ItemDesign): Promise<QuoteView | null> {
    return this.ui(seat, UiKind.Quote, new Uint8Array(encode(design)));
  }

  /** The seat's open decisions with their components as text (T-111). */
  decisions(seat: number): Promise<DecisionRow[] | null> {
    return this.ui(seat, UiKind.Decisions);
  }

  /** The Surveyor's reading of one tile (T-112). */
  tileInfo(seat: number, plane: number, x: number, y: number): Promise<TileInfoView | null> {
    return this.ui(seat, UiKind.Tile, new Uint8Array(encode([plane, x, y])));
  }

  /** The Historian's series: every wizard's power per recorded turn (T-112a). */
  history(seat: number): Promise<HistoryView | null> {
    return this.ui(seat, UiKind.History);
  }

  /** The Astrologer's bars for every wizard (T-112a). */
  astrologer(seat: number): Promise<AstroRow[] | null> {
    return this.ui(seat, UiKind.Astrologer);
  }

  /** The Tax Collector's and Grand Vizier's view (T-112a). */
  taxView(seat: number): Promise<TaxView | null> {
    return this.ui(seat, UiKind.Tax);
  }

  /** The final score broken into its terms (WIN-05, T-829). */
  scoreBreakdown(seat: number): Promise<ScoreBreakdownView | null> {
    return this.ui(seat, UiKind.ScoreBreakdown);
  }

  /** The Cities overview ledger (UI-02, T-829). */
  citiesOverview(seat: number): Promise<CitiesOverviewView | null> {
    return this.ui(seat, UiKind.CitiesOverview);
  }

  /** The treasure of the cleared sites on a tile (T-111a). */
  treasure(seat: number, plane: number, x: number, y: number): Promise<TreasureRow[] | null> {
    return this.ui(seat, UiKind.Treasure, new Uint8Array(encode([plane, x, y])));
  }

  /** Extra battle UI state: city structures, Auto flags, ranged ammo and castable combat spells (T-113, T-113a). */
  battleInfo(seat: number): Promise<BattleInfoView | null> {
    return this.ui(seat, UiKind.BattleInfo);
  }

  /** Ranged hit-chance preview with full rule explanation (T-113). */
  rangedPreview(seat: number, attacker: number, target: number): Promise<RangedPreviewView | null> {
    return this.ui(seat, UiKind.RangedPreview, new Uint8Array(encode([attacker, target])));
  }

  /** Melee hit-chance preview with full rule explanation (T-890). */
  meleePreview(seat: number, attacker: number, target: number): Promise<RangedPreviewView | null> {
    return this.ui(seat, UiKind.MeleePreview, new Uint8Array(encode([attacker, target])));
  }

  /** What each item of an own city's build list does, costs and unlocks (UX-08), or null for another city. */
  cityBuilds(seat: number, city: number): Promise<CityBuildInfo[] | null> {
    return this.ui(seat, UiKind.CityBuilds, new Uint8Array(encode(city)));
  }

  /** All numbers of the units the seat sees, as a battle would read them (UX-05). */
  unitCards(seat: number, units: number[]): Promise<UnitCard[] | null> {
    return this.ui(seat, UiKind.UnitCards, new Uint8Array(encode(units)));
  }

  /** Next deterministic legal command for an Auto-controlled battle side, or null (T-113a). */
  battleAutoStep(seat: number): Promise<Command | null> {
    return this.ui(seat, UiKind.BattleAutoStep);
  }

  private ui<T>(seat: number, kind: number, arg: Uint8Array = new Uint8Array()): Promise<T | null> {
    return this.call({ op: "uiView", seat, kind, arg }).then((b) => decodeReply<T | null>(b as Uint8Array));
  }

  cityView(seat: number, city: number): Promise<CityView | null> {
    return this.call({ op: "cityView", seat, city }).then((b) => decodeReply<CityView | null>(b as Uint8Array));
  }

  hash(): Promise<string> {
    return this.call({ op: "hash" }).then((s) => s as string);
  }

  /**
   * The save bytes (`.myst`), byte-identical to the native `mysteries-persist` save. `wizards` puts
   * the names the page knows into the save's header, so they travel with the file (B-20).
   */
  save(title: string, savedAt: string, wizards: readonly SavedWizard[] = []): Promise<Uint8Array> {
    const names = wizards.length > 0 ? { wizards: new Uint8Array(encode(wizards)) } : {};
    return this.call({ op: "save", title, savedAt, ...names }).then((b) => b as Uint8Array);
  }

  /**
   * Compact save bytes (`.myst`) with a turn-start snapshot when available, avoiding full log
   * replay on Continue / Load. Falls back to a full save when no snapshot point exists yet.
   */
  saveCompact(title: string, savedAt: string, wizards: readonly SavedWizard[] = []): Promise<Uint8Array> {
    const names = wizards.length > 0 ? { wizards: new Uint8Array(encode(wizards)) } : {};
    return this.call({ op: "saveCompact", title, savedAt, ...names }).then((b) => b as Uint8Array);
  }

  /** Replaces the Worker's game with the one in `bytes`. Rejects, and keeps the game, on bad bytes. */
  load(bytes: Uint8Array, content?: { rows: unknown[]; schema?: number }): Promise<void> {
    // A Core save needs the content rows its ruleset is assembled from (T-803); other saves ignore them.
    const extra = content ? { content: new Uint8Array(encode(content.rows)), contentSchema: content.schema } : {};
    return this.call({ op: "load", bytes, ...extra }).then(() => undefined);
  }

  /**
   * Loads a save against the installed mods and returns the missing-mod warnings (T-832a, design).
   * Pass `content` for Core saves so the ruleset, phase rules and pipeline are rebuilt (T-919).
   * The old game stays in place if the bytes do not load.
   */
  loadWithMods(
    bytes: Uint8Array,
    installed: WireInstalledMod[],
    removals: string[],
    content?: { rows: unknown[]; schema?: number },
  ): Promise<{ id: string; version: string }[]> {
    const extra = content ? { content: new Uint8Array(encode(content.rows)), contentSchema: content.schema } : {};
    return this.call({
      op: "loadWithMods",
      bytes,
      installed: new Uint8Array(encode(installed)),
      removals: new Uint8Array(encode(removals)),
      ...extra,
    }).then((b) => decode(b as Uint8Array) as { id: string; version: string }[]);
  }

  /** Replaces the Worker's game with a new one built from the options. Rejects, and keeps the game, when refused. */
  startGame(request: StartGameRequest): Promise<void> {
    return this.call({ op: "startGame", request: new Uint8Array(encode(request)) }).then(() => undefined);
  }

  /**
   * Starts a hotseat game (T-048c, design): several local seats in one `HotseatHandle`. It keeps
   * the Worker's single-player game, so a page can switch between the two.
   */
  hotseatInit(setup: Omit<CoreSetup, "demo">): Promise<void> {
    const controllers = new Uint8Array(encode(setup.controllers));
    return this.call({ op: "hotseatInit", seed: setup.seed, width: setup.width, height: setup.height, debug: setup.debug, controllers }).then(() => undefined);
  }

  /**
   * Starts a Core hotseat game (T-851): the single-player start request, with the seats in
   * `humans` played by people and the others by AI wizards. The core creates every wizard.
   */
  hotseatStartCore(request: StartGameRequest, humans: number[]): Promise<void> {
    return this.call({ op: "hotseatStartCore", request: new Uint8Array(encode(request)), humans: new Uint8Array(encode(humans)) }).then(() => undefined);
  }

  /** A command from one local seat (the seat is the sender). Every reached seat gets one batch. */
  hotseatSubmit(seat: number, cmd: Command): Promise<HotseatReply> {
    return this.call({ op: "hotseatSubmit", seat, cmd: new Uint8Array(encode(cmd, { useBigInt64: true })) }).then((b) => this.hotseatReply(b));
  }

  /** The seat has ended its turn. When that closes the turn, the end of turn runs at once. */
  hotseatTurnReady(seat: number): Promise<HotseatReply> {
    return this.call({ op: "hotseatTurnReady", seat }).then((b) => this.hotseatReply(b));
  }

  /** Sets or clears a seat's auto setting: its decisions take their defaults. */
  hotseatSetAuto(seat: number, on: boolean): Promise<HotseatReply> {
    return this.call({ op: "hotseatSetAuto", seat, on }).then((b) => decodeReply<HotseatReply>(b as Uint8Array));
  }

  /** The hotseat seat's own view, fog filtered: the view a handover swaps to (T-048c). */
  /** The top bar numbers of a hotseat seat (T-851). */
  hotseatSeatHud(seat: number): Promise<HotseatSeatHud> {
    return this.call({ op: "hotseatSeatHud", seat }).then((b) => decodeReply<HotseatSeatHud>(b as Uint8Array));
  }

  hotseatSeatView(seat: number): Promise<SeatViewWire | null> {
    return this.call({ op: "hotseatSeatView", seat }).then((b) => decodeReply<SeatViewWire | null>(b as Uint8Array));
  }

  /** Routes `CoreClient` queries/submits to the active hotseat handle (`true`) or back to `GameHandle` (`false`) (T-828a). */
  setHotseatActive(active: boolean): Promise<void> {
    return this.call({ op: "hotseatActive", active }).then(() => undefined);
  }

  private call(body: CoreBody): Promise<Uint8Array | string | null> {
    const id = this.next++;
    const req = { ...body, id } as CoreRequest;
    const transfer = Object.values(body)
      .filter((v): v is Uint8Array => v instanceof Uint8Array)
      .map((v) => v.buffer as ArrayBuffer);
    return new Promise((resolve, reject) => {
      this.pending.set(id, (res) => (res.ok ? resolve(res.value) : reject(new Error(res.error))));
      this.worker.postMessage(req, transfer);
    });
  }
}
