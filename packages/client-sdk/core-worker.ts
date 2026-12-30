// Bootstrap for the core Worker: answers CoreClient requests with one WASM GameHandle. Requests
// are handled in arrival order; the module loads once, on the first `init` (architecture §1).
import type { CoreRequest, CoreResponse } from "./protocol";

/** The part of a `GameHandle` (wasm-bindgen) that the Worker uses. */
export interface CoreGame {
  submit(seat: number, cmd: Uint8Array): Uint8Array;
  seat_view(seat: number): Uint8Array;
  seat_summary(seat: number): Uint8Array;
  explain(seat: number, query: Uint8Array): Uint8Array;
  map_pieces(seat: number): Uint8Array;
  path_preview(seat: number, unit: number, x: number, y: number): Uint8Array;
  battle_view(seat: number): Uint8Array;
  city_view(seat: number, city: number): Uint8Array;
  unit_view(seat: number, unit: number): Uint8Array;
  ui_view(seat: number, kind: number, arg: Uint8Array): Uint8Array;
  hash(): string;
  save(title: string, saved_at: string): Uint8Array;
  /** As `save`, with the wizards' names (MessagePack `SavedWizard`s) in the header (B-20). */
  saveNamed?(title: string, saved_at: string, wizards: Uint8Array): Uint8Array;
  /** Saves a compact `.myst` with a turn-start snapshot when available. */
  saveCompact?(title: string, saved_at: string): Uint8Array;
  /** As `saveCompact`, with the wizards' names (MessagePack `SavedWizard`s) in the header. */
  saveCompactNamed?(title: string, saved_at: string, wizards: Uint8Array): Uint8Array;
}

/** The part of a `HotseatHandle` (wasm-bindgen, T-048b, T-828a) that the Worker uses. Replies are MessagePack. */
export interface CoreHotseat {
  submit(seat: number, cmd: Uint8Array): Uint8Array;
  submit_reply(seat: number, cmd: Uint8Array): Uint8Array;
  turnReady(seat: number): Uint8Array;
  setAuto(seat: number, on: boolean): Uint8Array;
  seatView(seat: number): Uint8Array;
  seatHud(seat: number): Uint8Array;
  seat_summary(seat: number): Uint8Array;
  map_pieces(seat: number): Uint8Array;
  path_preview(seat: number, unit: number, x: number, y: number): Uint8Array;
  battle_view(seat: number): Uint8Array;
  city_view(seat: number, city: number): Uint8Array;
  unit_view(seat: number, unit: number): Uint8Array;
  ui_view(seat: number, kind: number, arg: Uint8Array): Uint8Array;
  explain(seat: number, query: Uint8Array): Uint8Array;
  hash(): string;
}

/** The wasm-bindgen module, as `init()` leaves it. */
export interface CoreModule {
  HotseatHandle: (new (seed: string, width: number, height: number, debug: boolean, controllers: Uint8Array) => CoreHotseat) & {
    /** A Core hotseat game from MessagePack `StartRequest` bytes and the human seats (T-851); throws on refused options. */
    startCore(request: Uint8Array, humans: Uint8Array): CoreHotseat;
  };
  GameHandle: (new (seed: string, width: number, height: number, debug: boolean, controllers: Uint8Array) => CoreGame) & {
    /** Throws on bytes that are not a save; the Worker keeps its game then. */
    load(bytes: Uint8Array): CoreGame;
    /** Loads the save of a Core game from MessagePack content rows and their schema version (T-803). */
    loadCore(bytes: Uint8Array, content: Uint8Array, contentSchema?: number): CoreGame;
    /** Loads a save against the installed mods and returns the missing-mod warnings (T-832a, design). */
    loadWithMods?(bytes: Uint8Array, installed: Uint8Array, removals: Uint8Array): CoreGame & { missingMods(): Uint8Array };
    /** Loads a Core save against the installed mods and rebuilt Core content (T-919). */
    loadCoreWithMods?(
      bytes: Uint8Array,
      installed: Uint8Array,
      removals: Uint8Array,
      content: Uint8Array,
      contentSchema?: number,
    ): CoreGame & { missingMods(): Uint8Array };
    /** Starts a new game from MessagePack `StartRequest` bytes (T-302); throws on refused options. */
    startGame(request: Uint8Array): CoreGame;
    /** A debug game with fog and sight for the map view (T-043, design). */
    newMapDemo(seed: string, width: number, height: number, controllers: Uint8Array): CoreGame;
  };
}

interface Port {
  onmessage: ((e: MessageEvent<CoreRequest>) => void) | null;
  postMessage(message: CoreResponse, transfer: Transferable[]): void;
}

export function serveCore(load: () => Promise<CoreModule>, port: Port = self as unknown as Port): void {
  let module: Promise<CoreModule> | undefined;
  let game: CoreGame | undefined;
  let hotseat: CoreHotseat | undefined;
  let useHotseat = false;
  let queue: Promise<void> = Promise.resolve();

  const wasm = async (): Promise<CoreModule> => {
    module ??= load();
    return module;
  };

  const current = (): CoreGame => {
    if (!game) throw new Error("core is not initialised");
    return game;
  };

  const currentHotseat = (): CoreHotseat => {
    if (!hotseat) throw new Error("hotseat is not initialised");
    return hotseat;
  };

  /** Returns the active query surface: the live hotseat game when `useHotseat` is set, else SP/load `game`. */
  const activeQueries = (): Pick<
    CoreGame,
    "seat_summary" | "explain" | "map_pieces" | "path_preview" | "battle_view" | "city_view" | "unit_view" | "ui_view" | "hash"
  > => (useHotseat && hotseat ? hotseat : current());

  const run = async (req: CoreRequest): Promise<CoreResponse> => {
    switch (req.op) {
      case "init": {
        useHotseat = false;
        const { GameHandle } = await wasm();
        game = req.demo
          ? GameHandle.newMapDemo(req.seed, req.width, req.height, req.controllers)
          : new GameHandle(req.seed, req.width, req.height, req.debug, req.controllers);
        return { id: req.id, ok: true, value: null };
      }
      case "submit":
        return {
          id: req.id,
          ok: true,
          value: useHotseat && hotseat ? hotseat.submit_reply(req.seat, req.cmd) : current().submit(req.seat, req.cmd),
        };
      case "seatView":
        return {
          id: req.id,
          ok: true,
          value: useHotseat && hotseat ? hotseat.seatView(req.seat) : current().seat_view(req.seat),
        };
      case "seatSummary":
        return { id: req.id, ok: true, value: activeQueries().seat_summary(req.seat) };
      case "explain":
        return { id: req.id, ok: true, value: activeQueries().explain(req.seat, req.query) };
      case "mapPieces":
        return { id: req.id, ok: true, value: activeQueries().map_pieces(req.seat) };
      case "pathPreview":
        return { id: req.id, ok: true, value: activeQueries().path_preview(req.seat, req.unit, req.x, req.y) };
      case "battleView":
        return { id: req.id, ok: true, value: activeQueries().battle_view(req.seat) };
      case "cityView":
        return { id: req.id, ok: true, value: activeQueries().city_view(req.seat, req.city) };
      case "unitView":
        return { id: req.id, ok: true, value: activeQueries().unit_view(req.seat, req.unit) };
      case "uiView":
        return { id: req.id, ok: true, value: activeQueries().ui_view(req.seat, req.kind, req.arg) };
      case "hash":
        return { id: req.id, ok: true, value: activeQueries().hash() };
      case "save": {
        const from = current();
        const value = req.wizards && from.saveNamed ? from.saveNamed(req.title, req.savedAt, req.wizards) : from.save(req.title, req.savedAt);
        return { id: req.id, ok: true, value };
      }
      case "saveCompact": {
        const from = current();
        const value = req.wizards
          ? from.saveCompactNamed
            ? from.saveCompactNamed(req.title, req.savedAt, req.wizards)
            : from.saveNamed
              ? from.saveNamed(req.title, req.savedAt, req.wizards)
              : from.save(req.title, req.savedAt)
          : from.saveCompact
            ? from.saveCompact(req.title, req.savedAt)
            : from.save(req.title, req.savedAt);
        return { id: req.id, ok: true, value };
      }
      case "load": {
        useHotseat = false;
        // The old game stays in place if the bytes do not load.
        const { GameHandle } = await wasm();
        game = req.content ? GameHandle.loadCore(req.bytes, req.content, req.contentSchema) : GameHandle.load(req.bytes);
        return { id: req.id, ok: true, value: null };
      }
      case "loadWithMods": {
        useHotseat = false;
        // The old game stays in place if the bytes do not load (T-832a, design).
        const { GameHandle } = await wasm();
        const newGame = req.content && GameHandle.loadCoreWithMods
          ? GameHandle.loadCoreWithMods(req.bytes, req.installed, req.removals, req.content, req.contentSchema)
          : (() => {
              if (!GameHandle.loadWithMods) throw new Error("loadWithMods is not available");
              return GameHandle.loadWithMods(req.bytes, req.installed, req.removals);
            })();
        const missing = newGame.missingMods();
        game = newGame;
        return { id: req.id, ok: true, value: missing };
      }
      case "hotseatInit": {
        // Hotseat (T-048c, design): one `HotseatHandle` runs every local seat; the game slot is kept.
        const { HotseatHandle } = await wasm();
        hotseat = new HotseatHandle(req.seed, req.width, req.height, req.debug, req.controllers);
        return { id: req.id, ok: true, value: null };
      }
      case "hotseatStartCore": {
        // A Core hotseat game (T-851): the single-player start with several human seats.
        const { HotseatHandle } = await wasm();
        hotseat = HotseatHandle.startCore(req.request, req.humans);
        return { id: req.id, ok: true, value: null };
      }
      case "hotseatSubmit":
        return { id: req.id, ok: true, value: currentHotseat().submit(req.seat, req.cmd) };
      case "hotseatTurnReady":
        return { id: req.id, ok: true, value: currentHotseat().turnReady(req.seat) };
      case "hotseatSetAuto":
        return { id: req.id, ok: true, value: currentHotseat().setAuto(req.seat, req.on) };
      case "hotseatSeatHud":
        return { id: req.id, ok: true, value: currentHotseat().seatHud(req.seat) };
      case "hotseatSeatView":
        return { id: req.id, ok: true, value: currentHotseat().seatView(req.seat) };
      case "hotseatActive":
        useHotseat = req.active;
        return { id: req.id, ok: true, value: null };
      case "startGame": {
        useHotseat = false;
        // The old game stays in place if the options or content are refused.
        const { GameHandle } = await wasm();
        game = GameHandle.startGame(req.request);
        return { id: req.id, ok: true, value: null };
      }
    }
  };

  port.onmessage = (e) => {
    const req = e.data;
    queue = queue.then(async () => {
      let res: CoreResponse;
      try {
        res = await run(req);
      } catch (err) {
        res = { id: req.id, ok: false, error: String(err) };
      }
      const transfer = res.ok && res.value instanceof Uint8Array ? [res.value.buffer as ArrayBuffer] : [];
      port.postMessage(res, transfer);
    });
  };
}
