// The online seat's map on the join page (T-046e, design): drawn with `packages/renderer` from the
// server's frames (terrain) and the seat's view core (pieces, visible tiles, path previews). A click
// previews a path with the view core and shows its cost; the same tile again sends the move to the
// server. The page runs no rules (architecture §1).
import { OnlineMap, type Command, type OnlineMapModel, type MapAnswers, type Piece, type SeatBatch, type SeatSnapshot } from "client-sdk";
import { english } from "i18n";
import type { Map3DRenderer } from "renderer";
import { createMapCanvas, type MapCanvas } from "./map-canvas";
import { placeholder } from "skins-placeholder";
import { skinUrls } from "./skin";

/** A unit piece with its record ID as the renderer's `unit`, so the skin can draw the unit's own figure. */
export const withUnit = <T extends Piece>(piece: T): T & { unit?: string } => (piece.record === undefined ? piece : { ...piece, unit: piece.record });

const PLANE_NAME_TOKENS = ["solarius", "lunarius"] as const;

/** The online map's part of the join hook (`window.mystJoin.map`), for `e2e/online.spec.ts`. */
export interface OnlineMapDebug {
  /** Resolves once every frame received so far is drawn. */
  drawn(): Promise<void>;
  stats(): ReturnType<Map3DRenderer["stats"]> | null;
  fogAt(x: number, y: number): string | null;
  /** Scrolls a tile into the middle of the view and returns its client point, for a real click. */
  point(x: number, y: number): { x: number; y: number } | null;
  selected(): number | null;
  preview(): { x: number; y: number }[] | null;
  cost(): number | null;
  /** The seat's map as the page holds it, refreshed from the view core (T-151): plain data for tools. */
  model(): Promise<OnlineMapData | null>;
}

/** The map as plain data: terrain as (tile index, terrain code) pairs, pieces and visible tiles. */
export interface OnlineMapData {
  plane: number;
  planes: number;
  width: number;
  height: number;
  terrain: [number, number][];
  visible: number[];
  units: Piece[];
  cities: Piece[];
}

export interface OnlineMapView {
  snapshot(msg: SeatSnapshot): void;
  batch(msg: SeatBatch): void;
  debug: OnlineMapDebug;
  /** While surveying, a click or the pointer reports its square here; true keeps the click from the map. */
  setInspector(inspector: ((plane: number, x: number, y: number) => boolean) | undefined): void;
  /** Closes an open city dialog on a map click; true keeps the click from the map. */
  setDismissCity(dismiss: (() => boolean) | undefined): void;
  /** Called after each draw with the model drawn and the selected unit (the HUD's sidebar, T-828b). */
  onDrawn(listener: (model: OnlineMapModel, selected: Piece | undefined) => void): void;
  /** Scrolls a tile into the middle of the view. */
  centreOn(x: number, y: number): void;
  /** Brings a point, in tiles with fractions, smoothly to the middle of the view (the minimap). */
  glideTo(x: number, y: number): void;
  /** The held scroll keys move the map without steps; false while there is no canvas. */
  steer(dx: number, dy: number): boolean;
  /** Scrolls the view by a step (the keyboard's scroll actions, T-828b); `page` moves by the visible tiles. */
  scrollBy(dx: number, dy: number, page?: boolean): void;
  /** The plane on show. */
  plane(): number;
  /** The number of planes the world has. */
  planes(): number;
  /** Shows the next plane (the Plane button and the plane key); a one-plane world stays. */
  togglePlane(): void;
  /** One plane's model, whichever is on show (the Cartographer). */
  modelOf(plane: number): OnlineMapModel | undefined;
  /** Scrolls to the west edge (`Home`) or the far east (`End`). */
  scrollToEdge(east: boolean, width: number): void;
  /** Shows a square of any plane in the middle of the view (a news line's "Show"). */
  showPlace(plane: number, x: number, y: number): void;
  /** Selects a unit's stack and centres on it ("Next unit"). */
  selectUnit(unit: number): void;
  /** A click on a stack slot: the unit joins or leaves the active stack (T-842). */
  toggleUnit(unit: number): void;
  /** The active units of the selected stack, in id order (T-842). */
  activeUnits(): number[];
  /** The previewed path of the selection, if any (the HUD's Go To). */
  path(): { plane: number; x: number; y: number }[] | undefined;
  /** Current camera heading in radians; 0 looks north. */
  heading?(): number;
  /** Notifies when the camera view (pan, zoom, heading) changes. */
  onView?(listener: () => void): void;
}

export function mountOnlineMap(
  host: HTMLElement,
  info: HTMLElement,
  answers: MapAnswers,
  send: (cmd: Command) => void,
): OnlineMapView {
  let map = new OnlineMap(answers);
  let renderer: Promise<MapCanvas> | undefined;
  let drawn: MapCanvas | undefined;
  let centred = false;
  let shownPlane: number | undefined;
  let inspector: ((plane: number, x: number, y: number) => boolean) | undefined;
  let dismissCity: (() => boolean) | undefined;
  // Frames are drawn in the order they come; the view core answers in the same order.
  let queue: Promise<void> = Promise.resolve();
  let picks: Promise<void> = Promise.resolve();
  let listener: ((model: OnlineMapModel, selected: Piece | undefined) => void) | undefined;
  let viewListener: (() => void) | undefined;

  const show = (text: string) => (info.textContent = text);
  const fail = (err: unknown): void => void show(String(err));

  const draw = async (): Promise<void> => {
    renderer ??= createMapCanvas(host, { tilesX: 20, tilesY: 14, skin: placeholder, urls: skinUrls, fitHost: true }).then((r) => {
      // A quick second click waits for the first one's path preview, then commits it.
      r.onHover?.((x, y) => void inspector?.(map.plane(), x, y));
      r.onPick((x, y) => dismissCity?.() || inspector?.(map.plane(), x, y) || void (picks = picks.then(() => pick(x, y)).catch(fail)));
      r.onView?.(() => viewListener?.());
      return r;
    });
    const r = await renderer;
    const model = await map.refresh();
    if (!model) return;
    if (shownPlane !== undefined && model.plane !== shownPlane) dismissCity?.();
    shownPlane = model.plane;
    r.update({ ...model, units: model.units.map(withUnit), planeName: PLANE_NAME_TOKENS[model.plane === 1 ? 1 : 0] });
    // The first draw centres the view on the seat's own pieces.
    const home = model.units.find((u) => u.mine) ?? model.cities.find((c) => c.mine);
    if (!centred && home) {
      centred = true;
      r.centreOn(home.x, home.y);
    }
    r.select(map.selection());
    r.setPath(map.route());
    drawn = r;
    const rest = map.followUp();
    if (rest) send(rest);
    listener?.(model, map.selection());
  };
  const schedule = () => {
    queue = queue.then(draw).catch(fail);
  };

  const pick = async (x: number, y: number): Promise<void> => {
    const r = await renderer;
    const result = await map.pick(x, y);
    if (result.t === "select") show(english.t("join/path/selected", { unit: result.unit.id, x, y }));
    else if (result.t === "clear") show(english.t("join/path/none"));
    else if (result.t === "preview") {
      const p = result.preview;
      show(p ? english.t("join/path/cost", { x, y, steps: p.path.length - 1, cost: p.cost }) : english.t("join/path/blocked", { x, y }));
    } else if (result.t === "move") {
      show(english.t("join/path/moving", { unit: result.unit }));
      send(result.command);
    }
    r?.select(map.selection());
    r?.setPath(map.route());
    const model = map.model();
    if (model) listener?.(model, map.selection());
  };

  const view: OnlineMapView = {
    onDrawn: (l) => void (listener = l),
    setInspector: (next) => void (inspector = next),
    plane: () => map.plane(),
    planes: () => map.planes(),
    modelOf: (plane) => map.model(plane),
    togglePlane: () => {
      if (map.planes() <= 1) return;
      map.togglePlane();
      // The shown plane starts from its own origin.
      schedule();
    },
    centreOn: (x, y) => drawn?.centreOn(x, y),
    glideTo: (x, y) => drawn?.glideTo(x, y),
    steer: (dx, dy) => {
      drawn?.steer(dx, dy);
      return drawn !== undefined;
    },
    scrollBy: (dx, dy, page) => {
      if (!drawn) return;
      const v = drawn.viewOrigin();
      drawn.scrollTo(v.x + dx * (page ? v.tilesX : 1), v.y + dy * (page ? v.tilesY : 1));
    },
    scrollToEdge: (east, width) => {
      if (!drawn) return;
      const v = drawn.viewOrigin();
      drawn.scrollTo(east ? Math.max(0, width - v.tilesX) : 0, v.y);
    },
    showPlace: (plane, x, y) => {
      map.setPlane(plane);
      schedule();
      void queue.then(() => drawn?.centreOn(x, y));
    },
    selectUnit: (unit) => {
      const piece = map.select(unit);
      if (!piece) return;
      schedule();
      void queue.then(() => drawn?.centreOn(piece.x, piece.y));
    },
    toggleUnit: (unit) => {
      map.toggle(unit);
      if (drawn) {
        drawn.select(map.selection());
        drawn.setPath(map.route());
      }
      const m = map.model();
      if (m) listener?.(m, map.selection());
    },
    activeUnits: () => map.active(),
    path: () => map.preview()?.path,
    heading: () => drawn?.heading?.() ?? 0,
    onView: (l) => void (viewListener = l),
    setDismissCity: (fn) => void (dismissCity = fn),
    snapshot: (msg) => {
      // A new connection starts the map again; the canvas stays.
      map = new OnlineMap(answers);
      centred = false;
      shownPlane = undefined;
      map.snapshot(msg);
      show(english.t("join/path/none"));
      schedule();
    },
    batch: (msg) => {
      map.batch(msg);
      schedule();
    },
    debug: {
      drawn: () => queue,
      stats: () => drawn?.stats() ?? null,
      fogAt: (x, y) => drawn?.fogAt(x, y) ?? null,
      point: (x, y) => {
        if (!drawn) return null;
        drawn.centreOn(x, y);
        return drawn.pointOf(x, y) ?? null;
      },
      selected: () => map.selection()?.id ?? null,
      preview: () => map.preview()?.path.map(({ x, y }) => ({ x, y })) ?? null,
      cost: () => map.preview()?.cost ?? null,
      model: async () => {
        const m = await map.refresh();
        if (!m) return null;
        return { plane: m.plane, planes: m.planes, width: m.width, height: m.height, terrain: [...m.terrain], visible: [...m.visible], units: [...m.units], cities: [...m.cities] };
      },
    },
  };
  return view;
}
