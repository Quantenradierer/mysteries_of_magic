// The map in 3D with three.js. It takes the place of `MapRenderer`: the same model comes in and the same methods
// and events go out, so the page does not know which of the two it drives. One tile is one unit; x runs east, z south.
// Everything is drawn once, at the copy nearest to the middle of the view, because the map wraps east-west.
import type { TileRef } from "client-sdk";
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  type CanvasTexture,
  CircleGeometry,
  DirectionalLight,
  DynamicDrawUsage,
  Group,
  HemisphereLight,
  InstancedBufferAttribute,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  type MeshDepthMaterial,
  type Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Quaternion,
  Raycaster,
  RingGeometry,
  Scene,
  Sprite,
  SpriteMaterial,
  type Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { ChunkCache } from "../chunk-cache";
import { CHUNK, chunkGrid, chunksInView, contentBox, DEFAULT_ZOOM, TILE_PX, wrapX, type ChunkPlacement, type View } from "../geometry";
import { watchLongPress } from "../long-press";
import type { MapModel, MapOptions, RenderStats } from "../map-types";
import { MapTiles, type MapStats } from "../map-tiles";
import type { FOG_NAMES } from "../palette";
import { PATH_COLOURS, type PathLook } from "../path-look";
import { cityTiles, hexColour, stackBadge, stacks, tileKey, visibleFeatures, type MapPiece } from "../sprites";
import { idAt, type PlaneName } from "../terrain-art";
import { fogLevel } from "../tile-state";
import { clampZoom, DragTracker, Glide, MAX_ZOOM, MIN_ZOOM, pinchZoom, screenToMap, STEER_SPEED, wheelZoom } from "../view-control";
import { isSoftware } from "../start3d/probe";
import { badgeAspect, badgeTexture, labelTexture, turnTexture } from "./badge";
import { createChartTextures, PARCHMENT_BG, type ChartTextureSet } from "./chart-fog";
import { isGhost, type ModelGeometry } from "./kit";
import { categoryLook, lift, lookOf } from "./looks";
import { figureMaterials, groundMaterial, modelMaterials, moteMaterial, atmosphereMaterial, planeUniforms, riverMaterial, setPlane, UNEXPLORED_COLOUR, waterMaterial } from "./materials";
import { WAY_RIVER } from "../way-art";
import { poseOf } from "./motion";
import { PLANE_LOOKS } from "./plane-look";
import type { HighSpec } from "./high-set";
import { changedTiles, type LandCorners, patchLand, terrainAround } from "./land-patch";
import { ModelStore } from "./model-store";
import { unitModel } from "./models";
import { cityModel, corruptionModel, featureModel, isLode, isSite, propModel, PROPS, type PropKind, treeModel, TREES } from "./places";
import { CELLS, chunkGround, chunkProps, chunkThorns, chunkTrees, groundHeight, LODE_AT, LODE_PAD, Relief, SITE_PAD, type ChunkGround, type Pad, type ReliefMap, type Tree, riverWater } from "./relief";
import { PoseTable, type Rig } from "./rig";
import { sunStateAt } from "./sun-cycle";
import { downstream, riverCapProfile, riverSteps, wayLines, type WayLine } from "./ways3d";

const FOV = 35;
const MIN_PITCH = 0.55;
const MAX_PITCH = 1.45;
/** Duration bounds and longest automatic walk distance for overland unit movement. */
const WALK_BASE_MS = 180;
const WALK_STEP_MS = 240;
const WALK_MAX_MS = 2000;
const WALK_TILES = 12;
/** The size of the disc with the number of turns on a path. */
const TURN_DISC = 0.3;
const NO_BANNER = 0x8a8f98;
/**
 * Where the owner's badge is: on the ground before the left foot of what it belongs to. There it covers neither a tall
 * creature nor the head of a unit one tile nearer. A city fills its tile, so its badge is further out.
 */
const BADGE = { left: 0.2, unit: 0.24, city: 0.43, size: 0.4 };
/** A city's name: under the city and its badge, equally large at every zoom, and gone when the map is too small for it. */
const LABEL = { front: 0.62, size: 0.42, minZoom: 0.45 };
/** Models on remembered ground are drawn in this shade. */
const DIM = 0x5e6268;
const WAY_COLOURS: Record<WayLine["kind"], { edge: number; top: number; half: number }> = {
  river: { ...PLANE_LOOKS.solarius.river, half: 0.19 },
  road: { edge: 0x7f6538, top: 0xc4a269, half: 0.085 },
  "road-enchanted": { edge: 0x4a5fa8, top: 0xb4d0ff, half: 0.085 },
};

interface Chunk {
  group: Group;
  ground: ChunkGround;
  x0: number;
  y0: number;
  /** The land it shows, and whether that is the high-detail one. */
  land: string;
  fine: boolean;
  corners: LandCorners;
  terrain: Int32Array;
  /** The attributes of the land and the sea that `patchLand` writes to. */
  live: BufferAttribute[];
  /** Index buffers of a fine chunk's land and sea, so changed tiles can be hidden until the worker rebuilds the chunk. */
  indices?: BufferAttribute[];
  /** Tiles currently shown as a temporary ordinary-land patch on top of a fine chunk. */
  patched?: Uint8Array;
  /** Temporary patch meshes and their geometries, replaced on the next patch or dropped with the chunk. */
  patch?: { objects: Object3D[]; owned: { dispose(): void }[] };
  /** What to free with the chunk: its own geometry, not the shared models. */
  owned: { dispose(): void }[];
}

/** A thing on the map that is placed again when the view goes round the world. */
interface Standing {
  object: Object3D;
  x: number;
  y: number;
  /** Added to the ground height. */
  up: number;
  /** How far around it the ground is felt for: a unit's base rests on the highest point under it, so no peak cuts through it. */
  base?: number;
  /** For a badge: how far it is towards the player from the middle of its tile. It hangs to the left of that line. */
  front?: number;
  /** How far to the left a badge hangs, when not as far as usual. */
  left?: number;
  /** Cached ground height under this standing piece, invalidated when terrain chunks rebuild. */
  floor?: number;
}

const BASE_OFFSETS = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)] as const);

export interface WalkPoint {
  x: number;
  y: number;
}

export interface WalkPlan {
  /** Unwrapped waypoints in tile coordinates, ending at (toX, toY). */
  points: readonly WalkPoint[];
  /** Cumulative Euclidean distance at each waypoint; total length is `cells`. */
  cumDist: readonly number[];
  cells: number;
  duration: number;
}

/** Builds an unwrapped tile-by-tile walk plan ending at `(toX, toY)`. */
export function planWalk(
  toX: number,
  toY: number,
  width: number,
  fromX?: number,
  fromY?: number,
  route?: readonly TileRef[],
): WalkPlan | undefined {
  let raw: WalkPoint[];
  if (route && route.length >= 2) {
    raw = route.map((t) => ({ x: t.x + 0.5, y: t.y + 0.5 }));
    raw[raw.length - 1] = { x: toX, y: toY };
    if (fromX !== undefined && fromY !== undefined) {
      let dx = fromX - raw[0]!.x;
      if (Math.abs(dx) > width / 2) dx -= Math.sign(dx) * width;
      if (Math.hypot(dx, fromY - raw[0]!.y) <= 1.2) raw[0] = { x: fromX, y: fromY };
    }
  } else if (fromX !== undefined && fromY !== undefined) {
    raw = [{ x: fromX, y: fromY }, { x: toX, y: toY }];
  } else {
    return undefined;
  }

  const points: WalkPoint[] = new Array(raw.length);
  points[raw.length - 1] = { x: toX, y: toY };
  for (let i = raw.length - 2; i >= 0; i--) {
    const next = points[i + 1]!;
    let dx = raw[i]!.x - next.x;
    if (Math.abs(dx) > width / 2) dx -= Math.sign(dx) * width;
    points[i] = { x: next.x + dx, y: raw[i]!.y };
  }

  const cumDist: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    cumDist.push(cumDist[i - 1]! + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const cells = cumDist[cumDist.length - 1]!;
  if (cells <= 0.01) return undefined;
  const duration = Math.min(WALK_MAX_MS, Math.round(WALK_BASE_MS + cells * WALK_STEP_MS));
  return { points, cumDist, cells, duration };
}

/** Samples position and facing along a `WalkPlan` at normalized progress `p` (0..1). */
export function sampleWalk(plan: WalkPlan, p: number): { x: number; y: number; facing: number } {
  const clamped = Math.min(1, Math.max(0, p));
  const target = clamped * plan.cells;
  const { points, cumDist } = plan;
  let seg = 0;
  while (seg < cumDist.length - 2 && target > cumDist[seg + 1]!) seg++;
  const segLen = cumDist[seg + 1]! - cumDist[seg]!;
  const localT = segLen > 1e-6 ? (target - cumDist[seg]!) / segLen : 1;
  const a = points[seg]!;
  const b = points[seg + 1]!;
  return {
    x: a.x + (b.x - a.x) * localT,
    y: a.y + (b.y - a.y) * localT,
    facing: Math.atan2(b.x - a.x, b.y - a.y),
  };
}

interface ActiveWalk {
  plan: WalkPlan;
  start: number;
  standing?: Standing;
  mark?: Standing;
  group?: Group;
  row?: number;
  rig?: Rig;
}

/** The radius of a unit's base at full size. */
const UNIT_BASE = 0.3;

const tint = (hex: number): [number, number, number] => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];

interface LandMesh {
  position: Float32Array;
  normal: Float32Array;
  colour: Float32Array;
  fog: Float32Array;
  index: Uint32Array;
}

/** The mesh of ordinary land: two triangles for each cell. Positions are in map tiles, so the noise in the shaders runs on from chunk to chunk. */
function gridMesh(g: ChunkGround, x0: number, y0: number, tiles?: Uint8Array, w?: number): LandMesh {
  const n = g.cols * g.rows;
  const position = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) {
    const p = k * 3;
    position[p] = x0 + (k % g.cols) / CELLS;
    position[p + 1] = g.heights[k]!;
    position[p + 2] = y0 + Math.floor(k / g.cols) / CELLS;
  }
  const index = new Uint32Array((g.rows - 1) * (g.cols - 1) * 6);
  let at = 0;
  for (let j = 0; j < g.rows - 1; j++) {
    const ty = Math.floor(j / CELLS);
    for (let i = 0; i < g.cols - 1; i++) {
      if (tiles && !tiles[ty * w! + Math.floor(i / CELLS)]) continue;
      const a = j * g.cols + i;
      const b = a + g.cols;
      index[at++] = a;
      index[at++] = b;
      index[at++] = a + 1;
      index[at++] = a + 1;
      index[at++] = b;
      index[at++] = b + 1;
    }
  }
  return { position, normal: g.normals, colour: g.colours, fog: g.fog, index: tiles ? index.slice(0, at) : index };
}

/**
 * Computes the ground-plane (`y = 0`) bounding `View` of a perspective camera frustum, with a
 * safety margin for terrain relief. Falls back to a conservative square around `(lookX, lookZ)` if
 * any corner ray does not intersect `y = 0`.
 */
export function frustumView(
  camera: PerspectiveCamera,
  lookX: number,
  lookZ: number,
  fallbackReach: number,
  margin = 3,
): View {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  const pos = camera.position;
  const corner = new Vector3();
  for (const nx of [-1, 1]) {
    for (const ny of [-1, 1]) {
      corner.set(nx, ny, 0.5).unproject(camera).sub(pos);
      if (corner.y >= -0.02) {
        return {
          originX: lookX - fallbackReach,
          originY: lookZ - fallbackReach,
          tilesX: fallbackReach * 2,
          tilesY: fallbackReach * 2,
        };
      }
      const t = -pos.y / corner.y;
      const gx = pos.x + corner.x * t;
      const gz = pos.z + corner.z * t;
      if (gx < minX) minX = gx;
      if (gx > maxX) maxX = gx;
      if (gz < minZ) minZ = gz;
      if (gz > maxZ) maxZ = gz;
    }
  }
  return {
    originX: minX - margin,
    originY: minZ - margin,
    tilesX: maxX - minX + margin * 2,
    tilesY: maxZ - minZ + margin * 2,
  };
}

export class Map3DRenderer {
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.1, 400);
  private readonly sun = new DirectionalLight();
  private readonly sky = new HemisphereLight();
  private readonly tiles = new MapTiles();
  private readonly cache = new ChunkCache();
  private readonly chunks = new Map<string, Chunk>();
  private readonly extraChunks = new Group();
  private lastPlaced: ChunkPlacement[] = [];
  private viewBounds: View | undefined;
  private readonly pieces = new Group();
  private readonly marks = new Group();
  private readonly hoverMark: Mesh;
  private standing: Standing[] = [];
  private activeWalks = new Map<number, ActiveWalk>();
  private activeRows: number[] = [];
  /** Where each unit's figure stood, and the way it faces. */
  private lastSeen = new Map<number, { x: number; y: number; facing: number }>();
  private readonly models: ModelStore;
  /** Land on its way from the worker, by chunk; true if the chunk changed again since. */
  private readonly landJobs = new Map<string, boolean>();
  private readonly badges = new Map<string, { texture: CanvasTexture; material: SpriteMaterial }>();
  private readonly labels = new Map<string, { texture: CanvasTexture; material: SpriteMaterial; aspect: number }>();
  private readonly time = { value: 0 };
  private readonly poses = new PoseTable();
  private readonly colours = planeUniforms();
  private readonly chartSet: ChartTextureSet;
  private readonly groundLook = groundMaterial(false, this.colours, this.time);
  private readonly wayLook = groundMaterial(true, this.colours, this.time);
  private readonly riverLook = riverMaterial(this.time, this.colours);
  private readonly water = waterMaterial(this.time, this.colours);
  private readonly moteLook = moteMaterial(this.time);
  private readonly atmoLook = atmosphereMaterial(this.time);
  private readonly looks = modelMaterials();
  private readonly figures = figureMaterials(this.poses.uniform);
  private readonly figuresDim = figureMaterials(this.poses.uniform);
  private readonly ghosts = figureMaterials(this.poses.uniform, true);
  private readonly selectLook = new MeshBasicMaterial({ color: 0xffd166, transparent: true, depthTest: false });
  private readonly validTargetLook = new MeshBasicMaterial({ color: 0x4ee88a, transparent: true, opacity: 0.35, depthTest: false });
  private readonly pathLooks = {
    today: new MeshBasicMaterial({ color: PATH_COLOURS.today, transparent: true, depthTest: false }),
    later: new MeshBasicMaterial({ color: PATH_COLOURS.later, transparent: true, depthTest: false }),
    hostile: new MeshBasicMaterial({ color: PATH_COLOURS.hostile, transparent: true, depthTest: false }),
  };
  private readonly turnDiscs = new Map<string, SpriteMaterial>();
  private pathShown: PathLook | undefined;
  private readonly hoverLook = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthTest: false });
  private relief: Relief | undefined;
  private flat: ReadonlySet<number> = new Set();
  private pads: ReadonlyMap<number, Pad> = new Map();
  private blight: ReadonlySet<number> = new Set();
  private model: MapModel | undefined;
  private selected: MapPiece | undefined;
  private path: readonly TileRef[] | undefined;
  private validTargets: readonly TileRef[] | undefined;
  /** The point in the middle of the view, in unwrapped tiles. */
  private look = new Vector3();
  private readonly glide = new Glide();
  /** When the glide last moved the view; undefined while it rests. */
  private glideFrame: number | undefined;
  private zoom = DEFAULT_ZOOM;
  private azimuth = 0;
  private tilt = 0;
  private cssWidth: number;
  private cssHeight: number;
  private baseTilesX: number;
  private baseTilesY: number;
  private drawn = 0;
  private lastDrawn = 0;
  private inView = 0;
  private dirty = true;
  private frame = 0;
  private lastFrame = 0;
  private readonly idleMotion: boolean;
  private readonly isSoftwareRenderer: boolean;
  private lastShadowX = NaN;
  private lastShadowZ = NaN;
  private lastShadowReach = NaN;
  private lastExtraKey = "";
  private destroyed = false;
  private pickHandler: ((x: number, y: number) => void) | undefined;
  private doublePickHandler: ((x: number, y: number) => void) | undefined;
  private helpHandler: ((x: number, y: number) => void) | undefined;
  private hoverHandler: ((x: number, y: number) => void) | undefined;
  private leaveHandler: (() => void) | undefined;
  private viewHandler: (() => void) | undefined;
  private baseCursor = "grab";
  private syncCursor(): void {
    this.gl.domElement.style.cursor = this.drag.dragging || this.turnDrag.dragging ? "grabbing" : this.baseCursor;
  }
  private readonly drag = new DragTracker();
  private readonly turnDrag = new DragTracker();
  /** While units are chosen the right button sends them: dragging it aims, and Alt with a drag turns the view. */
  private rightOrders = false;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private pinching = false;
  private pinchStart: { zoom: number; distance: number } | undefined;
  private resizeObserver: ResizeObserver | undefined;
  private stopLongPress: (() => void) | undefined;
  private readonly ray = new Raycaster();
  private readonly pointerNdc = new Vector2();
  private readonly rayAt = new Vector3();

  private constructor(
    private readonly gl: WebGLRenderer,
    private readonly options: MapOptions,
  ) {
    this.baseTilesX = options.tilesX;
    this.baseTilesY = options.tilesY;
    this.cssWidth = Math.round(options.tilesX * TILE_PX * DEFAULT_ZOOM);
    this.cssHeight = Math.round(options.tilesY * TILE_PX * DEFAULT_ZOOM);
    this.look.set(options.tilesX / 2, 0, options.tilesY / 2);
    const pairs = [this.looks, { lit: this.looks.litDim, glow: this.looks.glowDim }, this.figures, this.figuresDim, this.ghosts];
    this.models = new ModelStore(gl.getContext(), this.scene, (lit) => pairs.find((p) => p.lit === lit)?.glow, (land) => this.detailed(land));
    gl.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = PCFShadowMap;
    // Shadows change with the scene, not with the moving water.
    gl.shadowMap.autoUpdate = false;
    this.scene.background = new Color(PARCHMENT_BG.solarius);
    this.chartSet = createChartTextures(() => {
      this.dirty = true;
    });
    for (const m of [this.figuresDim.lit, this.figuresDim.glow]) m.color.set(DIM);
    this.scene.add(this.sky, this.sun, this.sun.target, this.extraChunks, this.pieces, this.marks);
    this.lightPlane("solarius");
    this.sun.castShadow = true;
    // The sea moves on its own only where that is cheap and wanted: not on a software renderer, not with reduced motion.
    const info = gl.getContext().getExtension("WEBGL_debug_renderer_info");
    const name = info ? String(gl.getContext().getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    this.isSoftwareRenderer = isSoftware(name);
    const shadowSize = this.isSoftwareRenderer ? 1024 : 2048;
    this.sun.shadow.mapSize.set(shadowSize, shadowSize);
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.02;
    this.hoverMark = new Mesh(new PlaneGeometry(0.94, 0.94).rotateX(-Math.PI / 2), this.hoverLook);
    this.hoverMark.visible = false;
    this.hoverMark.renderOrder = 5;
    this.scene.add(this.hoverMark);
    this.idleMotion = !this.isSoftwareRenderer && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  /** Starts the canvas in `host`. Throws when the browser has no WebGL 2; the page then uses `MapRenderer`. */
  static async create(host: HTMLElement, options: MapOptions): Promise<Map3DRenderer> {
    const map = new Map3DRenderer(new WebGLRenderer({ antialias: true, powerPreference: "high-performance" }), options);
    const canvas = map.gl.domElement;
    host.appendChild(canvas);
    map.resize();
    canvas.style.touchAction = "none";
    canvas.style.cursor = map.baseCursor;
    canvas.addEventListener("pointerdown", map.onPointerDown);
    canvas.addEventListener("pointermove", map.onPointerMove);
    canvas.addEventListener("pointerup", map.onPointerUp);
    canvas.addEventListener("pointercancel", map.onPointerCancel);
    canvas.addEventListener("pointerleave", map.onPointerLeave);
    canvas.addEventListener("dblclick", map.onDoubleClick);
    canvas.addEventListener("wheel", map.onWheel, { passive: false });
    canvas.addEventListener("contextmenu", map.onContextMenu);
    map.stopLongPress = watchLongPress(canvas);
    if (options.fitHost && typeof ResizeObserver !== "undefined") {
      map.fitToHost(host);
      map.resizeObserver = new ResizeObserver(() => map.fitToHost(host));
      map.resizeObserver.observe(host);
    }
    map.frame = requestAnimationFrame(map.tick);
    return map;
  }

  // ---- What the page calls ----

  /** Brings the map up to date with `model`, rebuilding only the chunks that changed. */
  update(model: MapModel): void {
    const before = this.model;
    const changed = this.tiles.update(model);
    this.colours.uWorld.value.set(model.width, model.height);
    const plane = model.planeName ?? "solarius";
    const turn = model.turn ?? 1;
    if (!before || (before.planeName ?? "solarius") !== plane || (before.turn ?? 1) !== turn) {
      this.lightPlane(plane, turn);
    }
    this.model = model;
    const flat = new Set<number>();
    for (const [i, bits] of model.ways ?? []) if (bits !== 0) flat.add(i);
    const pads = new Map<number, Pad>();
    const blight = new Set<number>();
    for (const at of [...(model.features ?? []), ...model.cities]) {
      const i = at.y * model.width + at.x;
      const kind = "kind" in at ? at.kind : undefined;
      // Corruption lies on the land as it is; everything else gets level ground.
      if (kind === "corruption") blight.add(i);
      else flat.add(i);
      if (kind === undefined || isSite(kind)) pads.set(i, SITE_PAD);
      else if (isLode(kind) && !pads.has(i)) pads.set(i, LODE_PAD);
    }
    const stale = new Set(changed);
    const { chunksX } = chunkGrid(model.width, model.height);
    // A site or city that came or went flattens or raises its tile, and corruption darkens it: both show up to one tile further.
    for (const i of new Set([...flat, ...this.flat, ...blight, ...this.blight])) {
      if (flat.has(i) === this.flat.has(i) && pads.get(i) === this.pads.get(i) && blight.has(i) === this.blight.has(i)) continue;
      const x = i % model.width;
      const y = Math.floor(i / model.width);
      for (const dy of [-1, 1]) for (const dx of [-1, 1]) stale.add(`${Math.min(chunksX - 1, Math.floor(wrapX(x + dx, model.width) / CHUNK))},${Math.max(0, Math.floor((y + dy) / CHUNK))}`);
    }
    this.flat = flat;
    this.pads = pads;
    this.blight = blight;
    if (before && (before.planeName !== model.planeName || before.width !== model.width || before.height !== model.height)) {
      for (const key of this.chunks.keys()) stale.add(key);
      this.lastSeen.clear();
      this.activeWalks.clear();
    }
    this.relief = new Relief(this.reliefMap(model));
    this.cache.markDirty([...stale]);
    this.buildChunks();
    this.placePieces();
    this.refreshView();
  }

  /** Light, sea, beach, snow and time-of-day sun state of a plane. */
  private lightPlane(plane: PlaneName, turn = 1): void {
    const sun = sunStateAt(plane, turn);
    this.sky.color.set(sun.skyColor);
    this.sky.groundColor.set(sun.bounceColor);
    this.sky.intensity = sun.ambient;
    this.sun.color.set(sun.sunColor);
    this.sun.intensity = sun.sunPower;
    this.scene.background = new Color(PARCHMENT_BG[plane]);
    this.colours.uChart.value = this.chartSet.charts[plane];
    this.colours.uStamps.value = this.chartSet.stamps[plane];
    setPlane(this.colours, plane);
  }

  /** The first tile column and row of the view, with fractions: the view need not start at a whole tile. */
  viewOrigin(): { x: number; y: number; tilesX: number; tilesY: number } {
    const { tilesX, tilesY } = this.window();
    return { x: this.look.x - tilesX / 2, y: Math.max(0, this.look.z - tilesY / 2), tilesX, tilesY };
  }

  /** Scrolls the view at once; the origin may be any number, and east-west it wraps. */
  scrollTo(originX: number, originY: number): void {
    this.setView(originX, originY, this.zoom);
  }

  /** Moves the view on and on in a direction of the screen (held scroll keys), each part -1, 0 or 1; both 0 to let it come to rest. */
  steer(dx: number, dy: number): void {
    this.glide.steer(dx, dy, this.azimuth);
  }

  /** Brings a point of the map, in tiles with fractions, smoothly to the middle of the view; from further than a view away at once. */
  glideTo(x: number, y: number): void {
    const { tilesX, tilesY } = this.window();
    const dx = this.nearest(x) - this.look.x;
    const dy = y - this.look.z;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still || Math.abs(dx) > tilesX || Math.abs(dy) > tilesY) this.setView(x - tilesX / 2, y - tilesY / 2, this.zoom);
    else this.glide.go(dx, dy);
  }

  setZoom(level: number): void {
    const { x, y } = this.viewOrigin();
    this.setView(x, y, level);
  }

  setView(originX: number, originY: number, zoom: number): void {
    this.glide.stop();
    const prevZoom = this.zoom;
    const prevX = this.look.x;
    const prevZ = this.look.z;
    this.zoom = clampZoom(zoom);
    const { tilesX, tilesY } = this.window();
    this.look.set(originX + tilesX / 2, 0, Math.max(0, originY) + tilesY / 2);
    this.clampLook();
    if (this.zoom === prevZoom && this.look.x === prevX && this.look.z === prevZ && this.chunks.size > 0) return;
    this.moved();
  }

  zoomLevel(): number {
    return this.zoom;
  }

  renderStats(): RenderStats {
    return { textures: this.cache.kept(), textureBudget: this.cache.budget, chunksInView: this.inView, lastDrawn: this.lastDrawn, drawn: this.drawn, sprites: this.standing.length };
  }

  select(piece: MapPiece | undefined): void {
    if (this.selected?.id === piece?.id && this.selected?.x === piece?.x && this.selected?.y === piece?.y && this.selected?.tier === piece?.tier) return;
    this.selected = piece;
    this.placePieces();
  }

  setPath(path: readonly TileRef[] | undefined, look?: PathLook): void {
    if (!path && !this.path) return;
    this.path = path;
    this.pathShown = look;
    this.placeMarks();
  }

  setValidTargets(tiles: readonly TileRef[] | undefined): void {
    if (!tiles && !this.validTargets) return;
    this.validTargets = tiles;
    this.placeMarks();
  }

  onPick(handler: (x: number, y: number) => void): void {
    this.pickHandler = handler;
  }

  onDoublePick(handler: (x: number, y: number) => void): void {
    this.doublePickHandler = handler;
  }

  setCursor(cursor: string): void {
    this.baseCursor = cursor;
    this.syncCursor();
  }

  onHelp(handler: (x: number, y: number) => void): void {
    this.helpHandler = handler;
  }

  /** Whether the right button gives the chosen units their target, instead of turning the view when dragged. */
  setRightOrders(on: boolean): void {
    this.rightOrders = on;
  }

  /** How long the units on their way still walk, in milliseconds. */
  walkLeft(): number {
    const now = performance.now();
    let left = 0;
    for (const w of this.activeWalks.values()) left = Math.max(left, w.start + w.plan.duration - now);
    return left;
  }

  onHover(handler: (x: number, y: number) => void, leave?: () => void): void {
    this.leaveHandler = leave;
    this.hoverHandler = handler;
  }

  onView(handler: () => void): void {
    this.viewHandler = handler;
  }

  /** The map tile under a client point: that of the figure seen there, else where the line of sight meets the ground. Undefined off the map. */
  tileAt(clientX: number, clientY: number): { x: number; y: number } | undefined {
    const model = this.model;
    if (!model) return undefined;
    const { left, top, scale } = this.content();
    const px = (clientX - left) * scale;
    const py = (clientY - top) * scale;
    if (px < 0 || py < 0 || px >= this.cssWidth || py >= this.cssHeight) return undefined;
    this.pointerNdc.set((px / this.cssWidth) * 2 - 1, 1 - (py / this.cssHeight) * 2);
    this.ray.setFromCamera(this.pointerNdc, this.camera);
    const { origin, direction } = this.ray.ray;
    if (direction.y > -0.01) return undefined;
    // No peak is higher than 2.5: from there down to the sea in steps of a sixteenth of a tile.
    const stride = 0.06;
    let t = Math.max(0, (2.5 - origin.y) / direction.y);
    const end = -origin.y / direction.y;
    const at = this.rayAt;
    for (; t < end; t += stride) {
      at.copy(origin).addScaledVector(direction, t);
      if (at.y <= this.heightAt(at.x, at.z)) break;
    }
    if (t >= end) at.copy(origin).addScaledVector(direction, end);
    const nearbyFigures: Object3D[] = [];
    for (const s of this.standing) {
      if (s.object.userData.tile === undefined) continue;
      const dx = s.object.position.x - at.x;
      const dz = s.object.position.z - at.z;
      if (dx * dx + dz * dz <= 9) nearbyFigures.push(s.object);
    }
    if (nearbyFigures.length > 0) {
      const hit = this.ray.intersectObjects(nearbyFigures, true)[0];
      if (hit && hit.distance < origin.distanceTo(at)) {
        const tile = hit.object.parent?.userData.tile as { x: number; y: number } | undefined;
        if (tile) return { x: tile.x, y: tile.y };
      }
    }
    const y = Math.floor(at.z);
    if (y < 0 || y >= model.height || Math.abs(at.x - this.look.x) > model.width / 2) return undefined;
    return { x: wrapX(Math.floor(at.x), model.width), y };
  }

  /** The client point at the centre of a map tile, or undefined when it is not on the canvas. */
  pointOf(x: number, y: number): { x: number; y: number } | undefined {
    if (!this.model) return undefined;
    const column = this.nearest(x + 0.5);
    const p = this.rayAt.set(column, this.heightAt(column, y + 0.5), y + 0.5).project(this.camera);
    if (Math.abs(p.x) >= 1 || Math.abs(p.y) >= 1 || p.z >= 1) return undefined;
    const { left, top, scale } = this.content();
    return { x: left + (((p.x + 1) / 2) * this.cssWidth) / scale, y: top + (((1 - p.y) / 2) * this.cssHeight) / scale };
  }

  centreOn(x: number, y: number): void {
    const { tilesX, tilesY } = this.window();
    this.scrollTo(x - Math.floor(tilesX / 2), y - Math.floor(tilesY / 2));
  }

  /** The turn of the camera about the vertical axis; 0 looks north. */
  heading(): number {
    return this.azimuth;
  }

  fogAt(x: number, y: number): (typeof FOG_NAMES)[number] {
    return this.tiles.fogAt(x, y);
  }

  terrainAt(x: number, y: number): number | undefined {
    return this.tiles.terrainAt(x, y);
  }

  stats(): MapStats {
    return this.tiles.stats();
  }

  destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frame);
    this.resizeObserver?.disconnect();
    this.stopLongPress?.();
    this.clearExtraChunks();
    for (const key of [...this.chunks.keys()]) this.dropChunk(key);
    this.models.dispose();
    for (const m of this.turnDiscs.values()) {
      m.map?.dispose();
      m.dispose();
    }
    for (const b of [...this.badges.values(), ...this.labels.values()]) {
      b.texture.dispose();
      b.material.dispose();
    }
    this.clearPieces();
    this.activeWalks.clear();
    this.clearMarks();
    this.hoverMark.geometry.dispose();
    for (const m of [this.groundLook, this.wayLook, this.riverLook, this.water, this.moteLook, this.atmoLook, this.selectLook, ...Object.values(this.pathLooks), this.hoverLook, ...Object.values(this.looks), ...Object.values(this.figures), ...Object.values(this.figuresDim), ...Object.values(this.ghosts)]) m.dispose();
    for (const t of [...Object.values(this.chartSet.charts), ...Object.values(this.chartSet.stamps)]) t.dispose();
    this.poses.dispose();
    this.sun.shadow.dispose();
    this.gl.dispose();
    this.gl.forceContextLoss();
    // Its listeners go with the canvas.
    this.gl.domElement.remove();
  }

  // ---- Pointer and buttons ----

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      this.gl.domElement.setPointerCapture(e.pointerId);
    } catch {
      // A synthetic pointer cannot be captured; the drag then ends at the canvas edge.
    }
    if (this.pointers.size === 2) {
      this.drag.up();
      this.turnDrag.up();
      this.syncCursor();
      this.pinching = true;
      this.pinchStart = { zoom: this.zoom, distance: this.pointerDistance() };
      return;
    }
    if (e.button === 2 || (e.button === 0 && e.altKey)) {
      this.turnDrag.down(e.clientX, e.clientY);
    } else if (e.button === 0 || e.button === 1) {
      if (e.button === 1) e.preventDefault();
      this.drag.down(e.clientX, e.clientY);
    }
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinching && this.pinchStart && this.pointers.size >= 2) {
      this.zoomTo(pinchZoom(this.pinchStart.zoom, this.pinchStart.distance, this.pointerDistance()));
      return;
    }
    const turn = this.turnDrag.move(e.clientX, e.clientY);
    if (turn.dx !== 0 || turn.dy !== 0) {
      this.syncCursor();
      this.turn(-turn.dx * 0.006, turn.dy * 0.005);
      return;
    }
    const { dx, dy } = this.drag.move(e.clientX, e.clientY);
    if (dx === 0 && dy === 0) {
      this.hover(this.tileAt(e.clientX, e.clientY));
      return;
    }
    this.syncCursor();
    this.glide.stop();
    // The ground follows the pointer: sideways one to one, up and down along the slanted view.
    const { scale } = this.content();
    const unit = scale / (TILE_PX * this.zoom);
    const right = dx * unit;
    const down = (dy * unit) / Math.sin(this.pitch());
    const way = screenToMap(right, down, this.azimuth);
    this.look.x -= way.x;
    this.look.z -= way.y;
    this.clampLook();
    this.hover(undefined);
    this.moved();
    this.viewHandler?.();
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId);
    if (e.button === 2) {
      // The right button turns the view when dragged and gives the order when clicked.
      const wasTurn = this.turnDrag.up();
      this.syncCursor();
      if (!wasTurn) this.askHelp(e.clientX, e.clientY);
      return;
    }
    if (e.button !== 0 && e.button !== 1) return;
    if (this.turnDrag.up()) return this.syncCursor();
    const wasDrag = this.drag.up();
    this.syncCursor();
    if (wasDrag || this.pinching) {
      if (this.pointers.size === 0) this.pinching = false;
      return;
    }
    if (e.button !== 0) return;
    const tile = this.tileAt(e.clientX, e.clientY);
    if (tile) this.pickHandler?.(tile.x, tile.y);
  };

  private readonly onDoubleClick = (e: MouseEvent): void => {
    if (e.button !== 0 || this.drag.dragging) return;
    const tile = this.tileAt(e.clientX, e.clientY);
    if (tile) this.doublePickHandler?.(tile.x, tile.y);
  };

  private readonly onPointerCancel = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId);
    this.drag.up();
    this.turnDrag.up();
    this.syncCursor();
    if (this.pointers.size === 0) this.pinching = false;
  };

  private readonly onPointerLeave = (): void => {
    this.hover(undefined);
    this.syncCursor();
  };

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.zoomAt(wheelZoom(this.zoom, e.deltaY, e.ctrlKey), e.clientX, e.clientY);
  };

  private readonly onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
    // A real right click is answered on its release, once it is known not to be a drag. A long press sends its own event.
    if (!e.isTrusted) this.askHelp(e.clientX, e.clientY);
  };

  private askHelp(clientX: number, clientY: number): void {
    const tile = this.tileAt(clientX, clientY);
    if (tile) this.helpHandler?.(tile.x, tile.y);
  }

  private hover(tile: { x: number; y: number } | undefined): void {
    const was = this.hoverMark.visible ? this.hoverMark.userData : undefined;
    if (was?.x === tile?.x && was?.y === tile?.y) return;
    this.hoverMark.visible = tile !== undefined;
    if (tile) {
      this.hoverMark.userData = { x: tile.x, y: tile.y };
      const x = this.nearest(tile.x + 0.5);
      this.hoverMark.position.set(x, this.heightAt(x, tile.y + 0.5) + 0.04, tile.y + 0.5);
      this.hoverHandler?.(tile.x, tile.y);
    } else {
      this.leaveHandler?.();
    }
    this.dirty = true;
  }

  private pointerDistance(): number {
    const [a, b] = [...this.pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  // ---- The camera ----

  private window(): { tilesX: number; tilesY: number } {
    return { tilesX: Math.ceil((this.baseTilesX * DEFAULT_ZOOM) / this.zoom), tilesY: Math.ceil((this.baseTilesY * DEFAULT_ZOOM) / this.zoom) };
  }

  /** Steeper from far away, for an overview; flatter close up, to see the figures. */
  private pitch(): number {
    const near = (Math.log(this.zoom) - Math.log(MIN_ZOOM)) / (Math.log(MAX_ZOOM) - Math.log(MIN_ZOOM));
    return Math.min(MAX_PITCH, Math.max(MIN_PITCH, 1.12 - near * 0.38 + this.tilt));
  }

  private zoomTo(level: number): void {
    const next = clampZoom(level);
    if (next === this.zoom) return;
    this.zoom = next;
    this.clampLook();
    this.moved();
    this.viewHandler?.();
  }

  private groundPointAt(clientX: number, clientY: number): { x: number; z: number } | undefined {
    const { left, top, scale } = this.content();
    const px = (clientX - left) * scale;
    const py = (clientY - top) * scale;
    if (px < 0 || py < 0 || px >= this.cssWidth || py >= this.cssHeight) return undefined;
    this.pointerNdc.set((px / this.cssWidth) * 2 - 1, 1 - (py / this.cssHeight) * 2);
    this.ray.setFromCamera(this.pointerNdc, this.camera);
    const { origin, direction } = this.ray.ray;
    if (direction.y >= -0.01) return undefined;
    const t = -origin.y / direction.y;
    return { x: origin.x + direction.x * t, z: origin.z + direction.z * t };
  }

  private zoomAt(level: number, clientX: number, clientY: number): void {
    const next = clampZoom(level);
    if (next === this.zoom) return;
    const before = this.groundPointAt(clientX, clientY);
    this.zoom = next;
    this.refreshView();
    const after = before ? this.groundPointAt(clientX, clientY) : undefined;
    if (before && after) {
      this.look.x += before.x - after.x;
      this.look.z += before.z - after.z;
    }
    this.clampLook();
    this.moved();
    this.viewHandler?.();
  }

  private turn(by: number, tilt: number): void {
    this.azimuth = Math.atan2(Math.sin(this.azimuth + by), Math.cos(this.azimuth + by));
    this.tilt = Math.min(0.5, Math.max(-0.45, this.tilt + tilt));
    this.moved();
    this.viewHandler?.();
  }

  private clampLook(): void {
    const height = this.model?.height;
    if (height === undefined) return;
    const half = Math.min(this.window().tilesY, height) / 2;
    this.look.z = Math.min(height - half, Math.max(half, this.look.z));
  }

  /** The view changed: the camera, the chunks it needs and the copies things stand at. */
  private moved(): void {
    this.refreshView();
    if (this.model) this.buildChunks();
    this.settle();
    this.dirty = true;
  }

  private refreshView(): void {
    const pitch = this.pitch();
    // At the middle of the view a tile is as wide as in the flat map at this zoom.
    const distance = this.cssHeight / (2 * Math.tan((FOV * Math.PI) / 360) * TILE_PX * this.zoom);
    const flat = Math.cos(pitch) * distance;
    this.camera.position.set(this.look.x + Math.sin(this.azimuth) * flat, Math.sin(pitch) * distance, this.look.z + Math.cos(this.azimuth) * flat);
    this.camera.near = Math.max(0.1, distance * 0.1);
    this.camera.far = distance * 8 + 40;
    this.camera.aspect = this.cssWidth / this.cssHeight;
    this.camera.lookAt(this.look.x, 0, this.look.z);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    // The shadow map covers what is in view; its box moves in whole tiles, so shadows do not crawl.
    const { tilesX, tilesY } = this.window();
    const reach = Math.min(40, Math.max(tilesX, tilesY * 1.5) * 0.65 + 2);
    const [lx, lz] = [Math.round(this.look.x), Math.round(this.look.z)];
    const [dx, dy, dz] = sunStateAt(this.model?.planeName ?? "solarius", this.model?.turn ?? 1).position;
    this.sun.target.position.set(lx, 0, lz);
    this.sun.position.set(lx + dx, dy, lz + dz);
    Object.assign(this.sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 36 + reach * 1.5 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.gl.shadowMap.needsUpdate = true;
    this.dirty = true;
  }

  private fitToHost(host: HTMLElement): void {
    const unit = TILE_PX * DEFAULT_ZOOM;
    let [w, h] = [Math.round(this.options.tilesX * unit), Math.round(this.options.tilesY * unit)];
    let [tilesX, tilesY] = [this.options.tilesX, this.options.tilesY];
    if (getComputedStyle(host).getPropertyValue("--map-fit").trim() === "1") {
      w = Math.floor(host.clientWidth);
      h = Math.floor(host.clientHeight);
      if (w < unit || h < unit) return;
      tilesX = Math.max(4, Math.ceil(w / unit));
      tilesY = Math.max(4, Math.ceil(h / unit));
    }
    // The page may stretch the canvas (desktop): draw as many pixels as it really shows.
    const shown = this.gl.domElement.getBoundingClientRect();
    const stretch = shown.width > 0 && w === this.cssWidth ? shown.width / w : 1;
    const ratio = Math.min(3, Math.max(0.5, stretch * Math.min(2, window.devicePixelRatio || 1)));
    if (Math.abs(ratio - this.gl.getPixelRatio()) > 0.01) {
      this.gl.setPixelRatio(ratio);
      this.dirty = true;
    }
    if (w === this.cssWidth && h === this.cssHeight) return;
    [this.cssWidth, this.cssHeight, this.baseTilesX, this.baseTilesY] = [w, h, tilesX, tilesY];
    this.resize();
    this.clampLook();
    this.moved();
    this.viewHandler?.();
  }

  private resize(): void {
    this.gl.setSize(this.cssWidth, this.cssHeight, false);
    this.refreshView();
  }

  private content(): { left: number; top: number; scale: number } {
    return contentBox(this.gl.domElement.getBoundingClientRect(), this.cssWidth, this.cssHeight);
  }

  // ---- The ground ----

  private reliefMap(model: MapModel): ReliefMap {
    return { width: model.width, height: model.height, states: this.tiles.states()!, plane: model.planeName ?? "solarius", flat: this.flat, pads: this.pads, blight: this.blight, ways: model.ways };
  }

  /** An unwrapped column of the copy nearest to the middle of the view. */
  private nearest(x: number): number {
    const width = this.model?.width ?? 1;
    return x + Math.round((this.look.x - x) / width) * width;
  }

  /** The height of the ground or the sea at a point in unwrapped tiles. */
  private heightAt(x: number, y: number): number {
    const model = this.model;
    if (!model || y < 0 || y >= model.height) return 0;
    const col = wrapX(x, model.width);
    const chunk = this.chunks.get(`${Math.floor(col / CHUNK)},${Math.floor(y / CHUNK)}`);
    return chunk ? Math.max(0, groundHeight(chunk.ground, col - chunk.x0, y - chunk.y0)) : 0;
  }

  private buildChunks(): void {
    const model = this.model!;
    const { tilesX, tilesY } = this.window();
    const fallbackReach = Math.max(tilesX, tilesY * 1.7) * 1.5 + 4;
    const view = frustumView(this.camera, this.look.x, this.look.z, fallbackReach);
    this.viewBounds = view;
    const placed = chunksInView(view, model.width, model.height);
    this.lastPlaced = placed;
    const wanted = [...new Set(placed.map((c) => `${c.cx},${c.cy}`))];
    const plan = this.cache.plan(wanted);
    for (const key of plan.evict) this.dropChunk(key);
    for (const key of plan.draw) this.buildChunk(key, model);
    if (plan.draw.length > 0) {
      for (const s of this.standing) s.floor = undefined;
      this.gl.shadowMap.needsUpdate = true;
    }
    this.cache.commit(plan, wanted);
    this.lastDrawn = plan.draw.length;
    this.drawn += plan.draw.length;
    this.inView = wanted.length;
    this.placeChunkCopies(model, wanted, placed);
  }

  private clearExtraChunks(): void {
    this.extraChunks.traverse((o) => {
      if (o instanceof InstancedMesh) o.dispose();
    });
    this.extraChunks.clear();
    this.lastExtraKey = "";
  }

  private placeChunkCopies(model: MapModel, wanted: readonly string[], placed: readonly ChunkPlacement[]): void {
    const shown = new Set(wanted);
    const primaryX = new Map<string, number>();
    for (const [key, chunk] of this.chunks) {
      chunk.group.visible = shown.has(key);
      const middle = chunk.x0 + CHUNK / 2;
      const offset = this.nearest(middle) - middle;
      chunk.group.position.x = offset;
      if (chunk.group.visible) primaryX.set(key, offset);
    }
    const extras: { chunk: Chunk; key: string; offset: number }[] = [];
    let extraKey = "";
    for (const c of placed) {
      const key = `${c.cx},${c.cy}`;
      const chunk = this.chunks.get(key);
      if (!chunk) continue;
      const offset = c.copy * model.width;
      if (offset === primaryX.get(key)) continue;
      extras.push({ chunk, key, offset });
      extraKey += `${key}@${offset};`;
    }
    if (extraKey === this.lastExtraKey) return;
    this.clearExtraChunks();
    this.lastExtraKey = extraKey;
    for (const { chunk, offset } of extras) {
      const copyGroup = chunk.group.clone(true);
      copyGroup.visible = true;
      copyGroup.position.x = offset;
      this.extraChunks.add(copyGroup);
    }
  }

  private dropChunk(key: string): void {
    const chunk = this.chunks.get(key);
    if (!chunk) return;
    this.lastExtraKey = "";
    this.scene.remove(chunk.group);
    if (chunk.patch) for (const part of chunk.patch.owned) part.dispose();
    for (const part of chunk.owned) part.dispose();
    this.chunks.delete(key);
  }

  /**
   * Builds a chunk anew. With high detail its land comes from the worker a moment later: until then a new chunk shows the ordinary
   * land, while a fine chunk of the same world keeps its high-detail terrain and only patches fog and any newly uncovered tiles
   * in place so existing terrain never flashes to low poly.
   */
  private buildChunk(key: string, model: MapModel): void {
    const [cx, cy] = key.split(",").map(Number) as [number, number];
    const [x0, y0] = [cx * CHUNK, cy * CHUNK];
    const [w, h] = [Math.min(CHUNK, model.width - x0), Math.min(CHUNK, model.height - y0)];
    const world = `${model.planeName ?? "solarius"}/${model.width}x${model.height}`;
    const before = this.chunks.get(key);
    if (this.models.fine) {
      this.askLand(key, world, x0, y0, w, h);
    }
    const ground = chunkGround(this.relief!, x0, y0, w, h);
    if (this.models.fine && before?.fine && before.land === world) {
      const terrain = terrainAround(this.tiles.states()!, model.width, model.height, x0, y0, w, h);
      const changed = changedTiles(before.terrain, terrain, w, h);
      patchLand(before.corners, before.ground, ground, changed, x0, y0, w, h);
      before.terrain = terrain;
      for (const a of before.live) a.needsUpdate = true;
      if (before.patched || changed.some((v) => v !== 0)) this.patchFineChunk(before, model, ground, changed, x0, y0, w, h);
      return;
    }
    this.layChunk(key, model, { x0, y0, w, h, land: world, fine: false, ground, mesh: gridMesh(ground, x0, y0) });
  }

  /** Hides changed tiles in a fine chunk's index buffers and covers them with an ordinary-land patch until the worker replies. */
  private patchFineChunk(chunk: Chunk, model: MapModel, ground: ChunkGround, changed: Uint8Array, x0: number, y0: number, w: number, h: number): void {
    const pos = chunk.corners.position;
    for (const idxAttr of chunk.indices ?? []) {
      const arr = idxAttr.array as Uint32Array;
      let hid = false;
      for (let t = 0; t < arr.length; t += 3) {
        const a = arr[t]!;
        const b = arr[t + 1]!;
        const c = arr[t + 2]!;
        if (a === b && b === c) continue;
        const tx = Math.min(w - 1, Math.max(0, Math.floor((pos[a * 3]! + pos[b * 3]! + pos[c * 3]!) / 3 - x0)));
        const ty = Math.min(h - 1, Math.max(0, Math.floor((pos[a * 3 + 2]! + pos[b * 3 + 2]! + pos[c * 3 + 2]!) / 3 - y0)));
        if (!changed[ty * w + tx]) continue;
        arr[t] = arr[t + 1] = arr[t + 2] = 0;
        hid = true;
      }
      if (hid) idxAttr.needsUpdate = true;
    }
    if (chunk.patch) {
      for (const obj of chunk.patch.objects) chunk.group.remove(obj);
      for (const part of chunk.patch.owned) part.dispose();
      chunk.patch = undefined;
    }
    if (!chunk.patched) chunk.patched = new Uint8Array(w * h);
    for (let i = 0; i < changed.length; i++) if (changed[i]) chunk.patched[i] = 1;
    const objects: Object3D[] = [];
    const owned: { dispose(): void }[] = [];
    this.addLandMeshes(model.height, gridMesh(ground, x0, y0, chunk.patched, w), objects, owned);
    for (const obj of objects) chunk.group.add(obj);
    chunk.patch = { objects, owned };
  }

  private askLand(key: string, land: string, x0: number, y0: number, w: number, h: number): void {
    if (this.landJobs.has(key)) {
      this.landJobs.set(key, true);
      return;
    }
    this.landJobs.set(key, false);
    this.models.land({ map: this.reliefMap(this.model!), x0, y0, w, h }, (fine) => {
      const again = this.landJobs.get(key) === true;
      this.landJobs.delete(key);
      const model = this.model;
      // The chunk may have left the view, the player may look at the other plane or have chosen the low set.
      const chunk = this.chunks.get(key);
      if (!model || !chunk || !this.models.fine) return;
      if (fine && chunk.land === land) {
        const { position, normal, colour, fog, index } = fine.mesh;
        const { visible } = chunk.group;
        const at = chunk.group.position.x;
        this.layChunk(key, model, { x0, y0, w, h, land, fine: true, ground: fine.ground, mesh: { position, normal, colour, fog, index } });
        const { group } = this.chunks.get(key)!;
        group.visible = visible;
        group.position.x = at;
        this.placeChunkCopies(
          model,
          [...this.chunks.entries()].filter(([, c]) => c.group.visible).map(([k]) => k),
          this.lastPlaced,
        );
        for (const s of this.standing) s.floor = undefined;
        this.settle();
        this.placeMarks();
        this.gl.shadowMap.needsUpdate = true;
        this.dirty = true;
      }
      if (again) this.askLand(key, chunk.land, x0, y0, w, h);
    });
  }

  private addLandMeshes(
    mapHeight: number,
    mesh: LandMesh,
    objects: Object3D[],
    owned: { dispose(): void }[],
    live?: BufferAttribute[],
    indices?: BufferAttribute[],
  ): { depth: Float32Array; fog: BufferAttribute } {
    const { position, index } = mesh;
    const n = position.length / 3;
    for (let k = 0; k < position.length; k++) if (!Number.isFinite(position[k])) position[k] = 0;
    for (let k = 0; k < mesh.normal.length; k++) if (!Number.isFinite(mesh.normal[k])) mesh.normal[k] = k % 3 === 1 ? 1 : 0;
    for (let k = 0; k < mesh.colour.length; k++) if (!Number.isFinite(mesh.colour[k])) mesh.colour[k] = 0;
    for (let k = 0; k < mesh.fog.length; k++) if (!Number.isFinite(mesh.fog[k])) mesh.fog[k] = 0;
    let wet = new Uint32Array(index.length);
    let used = 0;
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t]!;
      const b = index[t + 1]!;
      const c = index[t + 2]!;
      if (position[a * 3 + 1]! >= 0.03 && position[b * 3 + 1]! >= 0.03 && position[c * 3 + 1]! >= 0.03) continue;
      wet[used++] = a;
      wet[used++] = b;
      wet[used++] = c;
    }
    wet = wet.slice(0, used);
    const depth = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      depth[k] = -position[k * 3 + 1]!;
      // The map ends in the north and south: its rim comes up to the sea, so nobody looks in under the water.
      const row = position[k * 3 + 2]!;
      if (row === 0 || row === mapHeight) position[k * 3 + 1] = Math.max(-0.01, position[k * 3 + 1]!);
    }
    const fog = new BufferAttribute(mesh.fog, 1);
    const land = new BufferGeometry();
    land.setAttribute("position", new BufferAttribute(position, 3));
    land.setAttribute("normal", new BufferAttribute(mesh.normal, 3));
    land.setAttribute("aTint", new BufferAttribute(mesh.colour, 3));
    land.setAttribute("aFog", fog);
    const landIndex = new BufferAttribute(index, 1);
    land.setIndex(landIndex);
    live?.push(...(Object.values(land.attributes) as BufferAttribute[]));
    indices?.push(landIndex);
    const ground = new Mesh(land, this.groundLook);
    ground.castShadow = ground.receiveShadow = true;
    objects.push(ground);
    owned.push(land);
    if (wet.length > 0) {
      const sea = new BufferGeometry();
      const level = position.slice();
      for (let k = 0; k < n; k++) level[k * 3 + 1] = 0;
      sea.setAttribute("position", new BufferAttribute(level, 3));
      sea.setAttribute("aDepth", new BufferAttribute(depth, 1));
      live?.push(sea.getAttribute("aDepth") as BufferAttribute);
      sea.setAttribute("aFog", fog);
      const seaIndex = new BufferAttribute(wet, 1);
      sea.setIndex(seaIndex);
      indices?.push(seaIndex);
      const water = new Mesh(sea, this.water);
      water.renderOrder = 1;
      objects.push(water);
      owned.push(sea);
    }
    return { depth, fog };
  }

  private layChunk(key: string, model: MapModel, { x0, y0, w, h, land: world, fine, ground: g, mesh }: { x0: number; y0: number; w: number; h: number; land: string; fine: boolean; ground: ChunkGround; mesh: LandMesh }): void {
    this.dropChunk(key);
    const objects: Object3D[] = [];
    const owned: { dispose(): void }[] = [];
    const live: BufferAttribute[] = [];
    const indices: BufferAttribute[] = [];
    const { depth } = this.addLandMeshes(model.height, mesh, objects, owned, live, indices);
    const chunk: Chunk = {
      group: new Group(), ground: g, x0, y0, land: world, fine, owned,
      corners: { position: mesh.position, normal: mesh.normal, colour: mesh.colour, fog: mesh.fog, depth },
      terrain: terrainAround(this.tiles.states()!, model.width, model.height, x0, y0, w, h),
      live, indices,
    };
    for (const obj of objects) chunk.group.add(obj);
    this.chunks.set(key, chunk);
    this.addWays(chunk, model, w, h);
    this.addTrees(chunk, model, w, h);
    this.addProps(chunk, model, w, h);
    this.addMotes(chunk, model, w, h);
    this.scene.add(chunk.group);
  }

  /** Roads as strips laid on the ground and rivers as recessed, flowing water channels. */
  private addWays(chunk: Chunk, model: MapModel, w: number, h: number): void {
    if (!model.ways || model.ways.size === 0) return;
    const states = this.tiles.states()!;
    const isSea = (x: number, y: number): boolean => ["ocean", "shore"].includes(idAt(states, model.width, model.height, x, y) ?? "");
    const lines: WayLine[] = [];
    for (let y = chunk.y0; y < chunk.y0 + h; y++) for (let x = chunk.x0; x < chunk.x0 + w; x++) if (this.tiles.fogAt(x, y) !== "unexplored") lines.push(...wayLines(model.ways, model.width, model.height, x, y, isSea));
    if (lines.length === 0) return;

    const g = chunk.ground;
    const fogAt = (px: number, py: number): number => {
      const cell = Math.min(g.rows - 1, Math.max(0, Math.round((py - chunk.y0) * (g.cells ?? CELLS)))) * g.cols + Math.min(g.cols - 1, Math.max(0, Math.round((px - chunk.x0) * (g.cells ?? CELLS))));
      return g.fog[cell]!;
    };

    const riverLines = lines.filter((l) => l.kind === "river");
    if (riverLines.length > 0) {
      const at: number[] = [];
      const tints: number[] = [];
      const fog: number[] = [];
      const flow: number[] = [];
      const bank: number[] = [];
      const cap: number[] = [];
      const index: number[] = [];
      const look = { ...WAY_COLOURS.river, ...PLANE_LOOKS[model.planeName ?? "solarius"].river };
      const sides = [-1, -0.68, 0, 0.68, 1];
      const steps = riverSteps(model.ways, model.width, model.height, isSea);
      riverLines.forEach((line, armIdx) => {
        const points = downstream(line.points, steps, model.width);
        const reversed = points !== line.points;
        const startCap = reversed ? line.endCap : line.startCap;
        const endCap = reversed ? line.startCap : line.endCap;
        const arc = [0];
        for (let i = 1; i < points.length; i++) {
          const [ax, ay] = points[i - 1]!;
          const [bx, by] = points[i]!;
          arc.push(arc[i - 1]! + Math.hypot(bx - ax, by - ay));
        }
        const totalLen = arc[arc.length - 1]!;
        // Tiny deterministic offset per arm prevents z-fighting where multi-way river forks meet.
        const forkBias = (armIdx % 4) * 0.0002;
        points.forEach(([x, y], i) => {
          const [ax, ay] = points[Math.max(0, i - 1)]!;
          const [bx, by] = points[Math.min(points.length - 1, i + 1)]!;
          const len = Math.hypot(bx - ax, by - ay) || 1;
          const [tx, ty] = [(bx - ax) / len, (by - ay) / len];
          const [nx, ny] = [-ty, tx];
          const { widthScale, capAlpha, tipSink } = riverCapProfile(startCap, endCap, arc[i]!, totalLen);

          const bed = groundHeight(g, x - chunk.x0, y - chunk.y0);
          const waterY = riverWater(bed) - tipSink + forkBias;
          // Tuck outer water edge into the carved bank on land; at the coast keep it flat above y=0 while fading out.
          const edgeTuck = 0.014 * Math.min(1, Math.max(0, (waterY - 0.008) / 0.025)) * widthScale;
          const first = at.length / 3;
          for (const side of sides) {
            const px = x + nx * side * look.half * widthScale;
            const py = y + ny * side * look.half * widthScale;
            const absSide = Math.abs(side);
            at.push(px, waterY - (absSide === 1 ? edgeTuck : 0), py);
            tints.push(...tint(absSide === 1 ? look.edge : look.top));
            fog.push(fogAt(px, py));
            flow.push(tx, ty);
            bank.push(absSide);
            cap.push(capAlpha);
          }
          if (i === 0) return;
          for (let s = 0; s < sides.length - 1; s++) index.push(first - sides.length + s, first - sides.length + 1 + s, first + s, first - sides.length + 1 + s, first + 1 + s, first + s);
        });
      });
      if (index.length > 0) {
        const strip = new BufferGeometry();
        const normals = new Float32Array(at.length);
        for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
        strip.setAttribute("position", new BufferAttribute(new Float32Array(at), 3));
        strip.setAttribute("normal", new BufferAttribute(normals, 3));
        strip.setAttribute("aTint", new BufferAttribute(new Float32Array(tints), 3));
        strip.setAttribute("aFog", new BufferAttribute(new Float32Array(fog), 1));
        strip.setAttribute("aFlow", new BufferAttribute(new Float32Array(flow), 2));
        strip.setAttribute("aBank", new BufferAttribute(new Float32Array(bank), 1));
        strip.setAttribute("aCap", new BufferAttribute(new Float32Array(cap), 1));
        strip.setIndex(index);
        const mesh = new Mesh(strip, this.riverLook);
        mesh.renderOrder = 2;
        mesh.receiveShadow = true;
        chunk.group.add(mesh);
        chunk.owned.push(strip);
      }
    }

    const roadLines = lines.filter((l) => l.kind !== "river");
    if (roadLines.length > 0) {
      const nearRiver = (px: number, py: number): boolean => {
        for (const r of riverLines)
          for (let i = 0; i < r.points.length - 1; i++) {
            const [ax, ay] = r.points[i]!;
            const [bx, by] = r.points[i + 1]!;
            const vx = bx - ax;
            const vy = by - ay;
            const lenSq = vx * vx + vy * vy;
            const t = lenSq > 0 ? Math.min(1, Math.max(0, ((px - ax) * vx + (py - ay) * vy) / lenSq)) : 0;
            if (Math.hypot(px - (ax + vx * t), py - (ay + vy * t)) < 0.22) return true;
          }
        return false;
      };
      const at: number[] = [];
      const tints: number[] = [];
      const fog: number[] = [];
      const index: number[] = [];
      for (const line of roadLines) {
        const look = WAY_COLOURS[line.kind];
        line.points.forEach(([x, y], i) => {
          const [ax, ay] = line.points[Math.max(0, i - 1)]!;
          const [bx, by] = line.points[Math.min(line.points.length - 1, i + 1)]!;
          const len = Math.hypot(bx - ax, by - ay) || 1;
          const [nx, ny] = [-(by - ay) / len, (bx - ax) / len];
          const first = at.length / 3;
          for (const side of [-1, -0.62, 0.62, 1]) {
            const px = x + nx * side * look.half;
            const py = y + ny * side * look.half;
            const groundY = Math.max(0.01, groundHeight(g, px - chunk.x0, py - chunk.y0));
            const yPos = nearRiver(px, py) ? Math.max(groundY + 0.026, riverWater(groundY) + 0.014) : groundY + 0.026;
            at.push(px, yPos, py);
            tints.push(...tint(Math.abs(side) === 1 ? look.edge : look.top));
            fog.push(fogAt(px, py));
          }
          if (i === 0) return;
          for (let s = 0; s < 3; s++) index.push(first - 4 + s, first - 3 + s, first + s, first - 3 + s, first + 1 + s, first + s);
        });
      }
      if (index.length > 0) {
        const strip = new BufferGeometry();
        const normals = new Float32Array(at.length);
        for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
        strip.setAttribute("position", new BufferAttribute(new Float32Array(at), 3));
        strip.setAttribute("normal", new BufferAttribute(normals, 3));
        strip.setAttribute("aTint", new BufferAttribute(new Float32Array(tints), 3));
        strip.setAttribute("aFog", new BufferAttribute(new Float32Array(fog), 1));
        strip.setIndex(index);
        const mesh = new Mesh(strip, this.wayLook);
        mesh.receiveShadow = true;
        chunk.group.add(mesh);
        chunk.owned.push(strip);
      }
    }
  }

  private addTrees(chunk: Chunk, model: MapModel, w: number, h: number): void {
    const map = this.reliefMap(model);
    const trees = chunkTrees(map, chunk.x0, chunk.y0, w, h);
    const plain = new Color().setRGB(...PLANE_LOOKS[model.planeName ?? "solarius"].leaves);
    const white = new Color(0xffffff);
    for (const kind of TREES) this.addGrowth(chunk, this.geometry(`tree/${kind}`, () => treeModel(kind), { is: "thing", name: `tree-${kind}` })!, trees.filter((t) => t.kind === kind), kind === "dead" ? white : plain);
    this.addGrowth(chunk, this.geometry("corruption", corruptionModel, { is: "thing", name: "tree-corruption" })!, chunkThorns(map, chunk.x0, chunk.y0, w, h), white);
  }

  private addProps(chunk: Chunk, model: MapModel, w: number, h: number): void {
    const map = this.reliefMap(model);
    const props = chunkProps(map, chunk.x0, chunk.y0, w, h);
    if (props.length === 0) return;
    const plane = model.planeName ?? "solarius";
    const leaves = new Color().setRGB(...PLANE_LOOKS[plane].leaves);
    const stone = plane === "lunarius" ? new Color(0.86, 0.82, 0.96) : new Color(0xffffff);
    const volcanic = plane === "lunarius" ? new Color(0.95, 0.82, 0.94) : new Color(0xffffff);
    const tint: Record<PropKind | "grass-tuft" | "wildflower-tuft" | "sea-stack", Color> = {
      boulder: stone,
      crag: stone,
      shrub: leaves,
      reeds: leaves,
      cactus: leaves,
      basalt: volcanic,
      "standing-stone": stone,
      signpost: new Color(0xffffff),
      ruin: stone,
      "grass-tuft": leaves,
      "wildflower-tuft": leaves,
      "sea-stack": stone,
    };
    const noShadow = new Set<string>(["grass-tuft", "wildflower-tuft"]);
    for (const kind of PROPS) {
      const some = props.filter((p) => p.kind === kind);
      if (some.length === 0) continue;
      this.addGrowth(chunk, this.models.get(`prop/${kind}`, () => propModel(kind)), some, tint[kind], !noShadow.has(kind));
    }
  }

  /** Lightweight drifting fireflies, arcane motes, valley mist, volcano/hearth smoke, and sea-birds. */
  private addMotes(chunk: Chunk, model: MapModel, w: number, h: number): void {
    const states = this.tiles.states()!;
    const pos: number[] = [];
    const col: number[] = [];
    const phase: number[] = [];
    const atmoPos: number[] = [];
    const atmoCol: number[] = [];
    const atmoPhase: number[] = [];
    const atmoStyle: number[] = [];
    const hash = (n: number): number => {
      const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return s - Math.floor(s);
    };
    const pushMote = (lx: number, ly: number, liftY: number, rgb: readonly [number, number, number], seed: number, radius: number, speed: number, fogAlpha: number): void => {
      const gy = groundHeight(chunk.ground, lx, ly);
      if (gy < 0.02) return;
      pos.push(chunk.x0 + lx, gy + liftY, chunk.y0 + ly);
      col.push(rgb[0], rgb[1], rgb[2]);
      phase.push(hash(seed) * 6.283, radius, speed, fogAlpha);
    };
    const pushAtmo = (lx: number, ly: number, baseY: number, rgb: readonly [number, number, number], seed: number, radius: number, speed: number, alpha: number, sizeScale: number, riseHeight: number, sharpness: number): void => {
      atmoPos.push(chunk.x0 + lx, baseY, chunk.y0 + ly);
      atmoCol.push(rgb[0], rgb[1], rgb[2]);
      atmoPhase.push(hash(seed) * 6.283, radius, speed, alpha);
      atmoStyle.push(sizeScale, riseHeight, sharpness);
    };

    const lunarius = model.planeName === "lunarius";
    for (let y = chunk.y0; y < chunk.y0 + h; y++) {
      for (let x = chunk.x0; x < chunk.x0 + w; x++) {
        const fog = this.tiles.fogAt(x, y);
        if (fog === "unexplored") continue;
        const id = idAt(states, model.width, model.height, x, y);
        const hasRiver = ((model.ways?.get(y * model.width + wrapX(x, model.width)) ?? 0) & WAY_RIVER) !== 0;
        const baseSeed = y * 4099 + x * 131;

        if (id === "forest" || id === "swamp") {
          const fogAlpha = fog === "visible" ? 1 : 0.25;
          for (let k = 0; k < 2; k++) {
            const s = baseSeed + k * 53;
            const lx = x - chunk.x0 + 0.16 + hash(s + 1) * 0.68;
            const ly = y - chunk.y0 + 0.16 + hash(s + 2) * 0.68;
            const liftY = 0.14 + hash(s + 3) * 0.26;
            const rgb: readonly [number, number, number] =
              id === "swamp"
                ? lunarius
                  ? [0.62, 0.88, 1.0]
                  : [0.48, 0.95, 0.72]
                : k === 0
                  ? [0.98, 0.88, 0.45]
                  : lunarius
                    ? [0.65, 0.85, 1.0]
                    : [0.68, 0.96, 0.48];
            pushMote(lx, ly, liftY, rgb, s + 4, 0.08 + hash(s + 5) * 0.08, 0.45 + hash(s + 6) * 0.35, fogAlpha);
          }
        }

        // Soft slow-drifting valley mist over swamp and river tiles.
        if (id === "swamp" || hasRiver) {
          const mistAlpha = fog === "visible" ? 0.18 : 0.06;
          const mistRgb: readonly [number, number, number] = lunarius ? [0.76, 0.8, 0.94] : [0.84, 0.9, 0.93];
          for (let k = 0; k < 2; k++) {
            const s = baseSeed + 901 + k * 67;
            const lx = x - chunk.x0 + 0.18 + hash(s + 1) * 0.64;
            const ly = y - chunk.y0 + 0.18 + hash(s + 2) * 0.64;
            const gy = Math.max(0.02, groundHeight(chunk.ground, lx, ly));
            pushAtmo(lx, ly, gy + 0.07 + hash(s + 3) * 0.1, mistRgb, s + 4, 0.14 + hash(s + 5) * 0.12, 0.22 + hash(s + 6) * 0.16, mistAlpha, 3.2 + hash(s + 7) * 1.1, 0, 0);
          }
        }

        // Slow-rising ash/smoke wisps over volcano tiles.
        if (id === "volcano") {
          const ashAlpha = fog === "visible" ? 0.42 : 0.14;
          for (let k = 0; k < 3; k++) {
            const s = baseSeed + 1409 + k * 79;
            const lx = x - chunk.x0 + 0.36 + hash(s + 1) * 0.28;
            const ly = y - chunk.y0 + 0.36 + hash(s + 2) * 0.28;
            const gy = groundHeight(chunk.ground, lx, ly);
            if (gy < 0.02) continue;
            const ashRgb: readonly [number, number, number] = k === 0 ? [0.46, 0.27, 0.2] : [0.24, 0.22, 0.24];
            pushAtmo(lx, ly, gy + 0.06 + hash(s + 3) * 0.1, ashRgb, s + 4, 0.06 + hash(s + 5) * 0.06, 0.35 + hash(s + 6) * 0.25, ashAlpha, 2.0 + hash(s + 7) * 0.9, 0.48 + hash(s + 8) * 0.28, 0);
          }
        }

        // Occasional high-gliding sea-bird points over ocean/shore tiles.
        if ((id === "ocean" || id === "shore") && hash(baseSeed + 2027) < 0.15) {
          const birdAlpha = fog === "visible" ? 0.85 : 0.22;
          const count = hash(baseSeed + 2039) < 0.45 ? 2 : 1;
          for (let k = 0; k < count; k++) {
            const s = baseSeed + 2053 + k * 89;
            const lx = x - chunk.x0 + 0.2 + hash(s + 1) * 0.6;
            const ly = y - chunk.y0 + 0.2 + hash(s + 2) * 0.6;
            const gy = Math.max(0, groundHeight(chunk.ground, lx, ly));
            const birdRgb: readonly [number, number, number] = k === 0 ? [0.95, 0.96, 0.98] : [0.35, 0.38, 0.44];
            pushAtmo(lx, ly, gy + 0.58 + hash(s + 3) * 0.26, birdRgb, s + 4, 0.28 + hash(s + 5) * 0.16, 0.32 + hash(s + 6) * 0.18, birdAlpha, 0.75 + hash(s + 7) * 0.25, 0, 1);
          }
        }
      }
    }

    // Tiny hearth-smoke wisps over cities.
    for (const city of model.cities) {
      if (city.x < chunk.x0 || city.x >= chunk.x0 + w || city.y < chunk.y0 || city.y >= chunk.y0 + h) continue;
      const fog = this.tiles.fogAt(city.x, city.y);
      if (fog === "unexplored") continue;
      const hearthAlpha = fog === "visible" ? 0.36 : 0.12;
      const baseSeed = city.y * 6133 + city.x * 197;
      for (let k = 0; k < 2; k++) {
        const s = baseSeed + k * 61;
        const lx = city.x - chunk.x0 + 0.38 + hash(s + 1) * 0.24;
        const ly = city.y - chunk.y0 + 0.38 + hash(s + 2) * 0.24;
        const gy = groundHeight(chunk.ground, lx, ly);
        if (gy < 0.02) continue;
        pushAtmo(lx, ly, gy + 0.16 + hash(s + 3) * 0.08, [0.76, 0.74, 0.72], s + 4, 0.035 + hash(s + 5) * 0.03, 0.42 + hash(s + 6) * 0.22, hearthAlpha, 1.05 + hash(s + 7) * 0.35, 0.26 + hash(s + 8) * 0.14, 0);
      }
    }

    for (const f of visibleFeatures(model.features ?? [], model.showNodeOwners ?? true)) {
      if (f.kind === "corruption" || (!isLode(f.kind) && !isSite(f.kind))) continue;
      if (f.x < chunk.x0 || f.x >= chunk.x0 + w || f.y < chunk.y0 || f.y >= chunk.y0 + h) continue;
      const fog = this.tiles.fogAt(f.x, f.y);
      if (fog === "unexplored") continue;
      const fogAlpha = fog === "visible" ? 1 : 0.3;
      const baseSeed = f.y * 8191 + f.x * 257;
      for (let k = 0; k < 5; k++) {
        const s = baseSeed + k * 71;
        const ang = (k / 5) * Math.PI * 2 + hash(s + 1) * 0.8;
        const r = 0.18 + hash(s + 2) * 0.2;
        const lx = f.x - chunk.x0 + 0.5 + Math.cos(ang) * r;
        const ly = f.y - chunk.y0 + 0.5 + Math.sin(ang) * r;
        const liftY = 0.18 + hash(s + 3) * 0.32;
        const rgb: readonly [number, number, number] = k % 3 === 0 ? [0.58, 0.86, 1.0] : k % 3 === 1 ? [0.84, 0.65, 1.0] : [1.0, 0.88, 0.5];
        pushMote(lx, ly, liftY, rgb, s + 4, 0.09 + hash(s + 5) * 0.08, 0.6 + hash(s + 6) * 0.4, fogAlpha);
      }
    }

    if (pos.length > 0) {
      const geo = new BufferGeometry();
      geo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
      geo.setAttribute("aColor", new BufferAttribute(new Float32Array(col), 3));
      geo.setAttribute("aPhase", new BufferAttribute(new Float32Array(phase), 4));
      const points = new Points(geo, this.moteLook);
      points.renderOrder = 6;
      chunk.group.add(points);
      chunk.owned.push(geo);
    }

    if (atmoPos.length > 0) {
      const geo = new BufferGeometry();
      geo.setAttribute("position", new BufferAttribute(new Float32Array(atmoPos), 3));
      geo.setAttribute("aColor", new BufferAttribute(new Float32Array(atmoCol), 3));
      geo.setAttribute("aPhase", new BufferAttribute(new Float32Array(atmoPhase), 4));
      geo.setAttribute("aStyle", new BufferAttribute(new Float32Array(atmoStyle), 3));
      const points = new Points(geo, this.atmoLook);
      points.renderOrder = 6;
      chunk.group.add(points);
      chunk.owned.push(geo);
    }
  }

  /** One instanced model for everything of one kind that grows in a chunk. */
  private addGrowth(chunk: Chunk, low: ModelGeometry, some: readonly Omit<Tree, "kind">[], plain: Color, shadow = true): void {
    if (some.length === 0) return;
    const geometry = this.models.shown(low);
    const dim = new Color(0x4c5056);
    const colour = new Color();
    const place = new Matrix4();
    const turn = new Quaternion();
    const upright = new Vector3(0, 1, 0);
    const lit = new InstancedMesh(geometry.lit, this.looks.lit, some.length);
    some.forEach((t, i) => {
      const y = groundHeight(chunk.ground, t.x, t.y);
      // A tree that would stand in the sea is not drawn.
      const size = y < 0.04 ? 0 : t.size;
      lit.setMatrixAt(i, place.compose(new Vector3(chunk.x0 + t.x, y - 0.01, chunk.y0 + t.y), turn.setFromAxisAngle(upright, i * 2.4), new Vector3(size, size, size)));
      // No two trees or props have quite the same tone or warmth.
      const tone = 0.84 + ((i * 7) % 11) * 0.025;
      const warm = 0.94 + ((i * 5) % 7) * 0.03;
      const cool = 0.96 + ((i * 3) % 5) * 0.025;
      lit.setColorAt(i, t.dim ? dim : colour.setRGB(plain.r * tone * warm, plain.g * tone, plain.b * tone * cool));
    });
    lit.castShadow = shadow;
    lit.receiveShadow = true;
    chunk.group.add(lit);
    chunk.owned.push(lit);
    if (!geometry.glow) return;
    const glow = new InstancedMesh(geometry.glow, this.looks.glow, some.length);
    glow.instanceMatrix.copy(lit.instanceMatrix);
    some.forEach((t, i) => glow.setColorAt(i, t.dim ? dim : plain));
    chunk.group.add(glow);
    chunk.owned.push(glow);
  }

  // ---- Units, cities and sites ----

  private geometry(key: string, make: () => ModelGeometry | undefined, high: HighSpec): ModelGeometry | undefined {
    return this.models.get(key, make, high);
  }

  /** How far the high-detail models and land have come, for scripts. */
  modelProgress(): { high: number; waiting: number; land: number } {
    return { ...this.models.progress(), land: this.landJobs.size };
  }

  /** Models were swapped; with `land` the player chose the other set. */
  private detailed(land: boolean): void {
    if (land && this.model) {
      const { fine } = this.models;
      for (const [key, { x0, y0, land: world }] of [...this.chunks])
        if (fine) this.askLand(key, world, x0, y0, Math.min(CHUNK, this.model.width - x0), Math.min(CHUNK, this.model.height - y0));
        else this.buildChunk(key, this.model);
      this.settle();
      this.placeMarks();
    }
    this.gl.shadowMap.needsUpdate = true;
    this.dirty = true;
  }

  private figure(low: ModelGeometry, dim: boolean): { group: Group; row?: number } {
    const geometry = this.models.shown(low);
    const group = new Group();
    // Finished models know how much each part shines; stand-ins do not.
    const made = geometry.lit.hasAttribute("aRig") && geometry.rig !== undefined;
    const ghost = isGhost(geometry);
    if (made) {
      const row = this.poses.take(geometry.rig!);
      this.activeRows.push(row);
      const mats = ghost ? this.ghosts : dim ? this.figuresDim : this.figures;
      const addInstanced = (g: BufferGeometry, material: Material, depth?: MeshDepthMaterial): void => {
        const mesh = new InstancedMesh(g, material, 1);
        mesh.setMatrixAt(0, new Matrix4());
        mesh.instanceColor = new InstancedBufferAttribute(new Float32Array([row, 1, 0]), 3).setUsage(DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.castShadow = mesh.receiveShadow = depth !== undefined;
        if (depth) mesh.customDepthMaterial = depth;
        group.add(mesh);
      };
      addInstanced(geometry.lit, mats.lit, mats.depth ?? this.figures.depth!);
      if (geometry.glow) addInstanced(geometry.glow, mats.glow);
      return { group, row };
    }
    const lit = new Mesh(geometry.lit, (ghost ? this.ghosts : { lit: dim ? this.looks.litDim : this.looks.lit }).lit);
    lit.castShadow = lit.receiveShadow = true;
    if (ghost) lit.customDepthMaterial = this.ghosts.depth!;
    group.add(lit);
    if (geometry.glow) group.add(new Mesh(geometry.glow, dim ? this.looks.glowDim : this.looks.glow));
    return { group };
  }

  private unit(piece: MapPiece): { group: Group; up: number; row?: number; rig?: Rig } {
    const look = lookOf(piece.unit) ?? categoryLook(piece.category);
    const banner = hexColour(piece.banner, NO_BANNER);
    const geometry = this.geometry(`unit/${piece.unit ?? piece.category ?? ""}/${banner}`, () => unitModel(look, banner), { is: "unit", look, banner, base: true })!;
    const { group, row } = this.figure(geometry, false);
    const up = lift(look);
    // A flyer's ring stays on the model; the model rises.
    return { group, up, row, rig: geometry.rig };
  }

  /** The owner's badge of a piece at (x, y); `front` is its distance from there towards the player. */
  private badge(piece: { banner?: string; crest?: number }, count: string | undefined, x: number, y: number, up: number, front: number): Standing {
    const key = `${piece.banner ?? ""}|${piece.crest ?? 0}|${count ?? ""}`;
    let made = this.badges.get(key);
    if (!made) {
      const texture = badgeTexture(piece.banner, piece.crest ?? 0, count);
      made = { texture, material: new SpriteMaterial({ map: texture, depthTest: false }) };
      this.badges.set(key, made);
    }
    const sprite = new Sprite(made.material);
    sprite.renderOrder = 10;
    sprite.center.set(1, 0.6);
    sprite.userData.aspect = badgeAspect(count);
    const s = this.stand(sprite, x, y, up);
    s.front = front;
    return s;
  }

  /** A city's name under it. */
  private label(text: string, x: number, y: number): void {
    let made = this.labels.get(text);
    if (!made) {
      const { texture, aspect } = labelTexture(text);
      made = { texture, aspect, material: new SpriteMaterial({ map: texture, depthTest: false }) };
      this.labels.set(text, made);
    }
    const sprite = new Sprite(made.material);
    sprite.renderOrder = 9;
    sprite.center.set(0.5, 1);
    sprite.userData.aspect = made.aspect;
    sprite.userData.label = true;
    const s = this.stand(sprite, x, y);
    s.front = LABEL.front;
    s.left = 0;
  }

  private stand(object: Object3D, x: number, y: number, up = 0): Standing {
    const s: Standing = { object, x, y, up };
    this.pieces.add(object);
    this.standing.push(s);
    return s;
  }

  private clearPieces(): void {
    this.pieces.traverse((o) => {
      if (o instanceof InstancedMesh) o.dispose();
    });
    this.pieces.clear();
    for (const row of this.activeRows) this.poses.give(row);
    this.activeRows = [];
  }

  /** Puts the features, cities and units of the model on the ground again. The geometry is shared, so this is cheap. */
  private placePieces(): void {
    const model = this.model;
    if (!model) return;
    const now = performance.now();
    this.clearPieces();
    this.standing = [];
    for (const [id, w] of this.activeWalks) {
      if (now - w.start >= w.plan.duration) this.activeWalks.delete(id);
      else {
        w.standing = undefined;
        w.mark = undefined;
        w.group = undefined;
        w.row = undefined;
        w.rig = undefined;
      }
    }
    const states = this.tiles.states()!;
    for (const f of visibleFeatures(model.features ?? [], model.showNodeOwners ?? true)) {
      // Corruption grows with the trees of its chunk.
      if (f.kind === "corruption") continue;
      const geometry = this.geometry(`feature/${f.kind}`, () => featureModel(f.kind), { is: "thing", name: `${isLode(f.kind) ? "lode" : "site"}-${f.kind}` });
      const level = fogLevel(states[f.y * model.width + f.x]!);
      if (!geometry || level === 0) continue;
      const off = isLode(f.kind) ? LODE_AT : 0;
      this.stand(this.figure(geometry, level === 1).group, f.x + 0.5 + off, f.y + 0.5 + off);
      if (f.banner !== undefined) this.badge(f, undefined, f.x + 0.5, f.y + 0.5, 0, BADGE.city);
    }
    const garrisons = new Map(stacks(model.units).map((s) => [tileKey(s.piece), s] as const));
    for (const city of model.cities) {
      const banner = hexColour(city.banner, NO_BANNER);
      const tier = city.tier ?? "town";
      const dim = fogLevel(states[city.y * model.width + city.x]!) === 1;
      const walls = city.walls === true;
      this.stand(this.figure(this.geometry(`city/${tier}/${walls}/${banner}`, () => cityModel(tier, banner, walls), { is: "city", tier, banner, walls })!, dim).group, city.x + 0.5, city.y + 0.5);
      const count = garrisons.get(tileKey(city))?.count;
      this.badge(city, count === undefined ? undefined : stackBadge(count, true), city.x + 0.5, city.y + 0.5, 0, BADGE.city);
      if (city.label) this.label(city.label, city.x + 0.5, city.y + 0.5);
    }
    const cityAt = cityTiles(model.cities);
    const seen = new Map<number, { x: number; y: number; facing: number }>();
    for (const { piece, count } of garrisons.values()) {
      const sel = this.selected;
      const own = sel !== undefined && sel.tier === undefined && tileKey(sel) === tileKey(piece) ? (model.units.find((u) => u.id === sel.id) ?? sel) : undefined;
      const inCity = cityAt.has(tileKey(piece));
      // In a city only the selected unit is drawn, in front of the walls.
      if (inCity && !own) continue;
      const shown = own ?? piece;
      const { group, up, row, rig } = this.unit(shown);
      // A site fills the middle of its tile: a unit on it stands before it, so that both are seen.
      const onSite = !inCity && this.pads.get(shown.y * model.width + shown.x) === SITE_PAD;
      const x = shown.x + (inCity ? 0.78 : 0.5);
      const y = shown.y + (inCity ? 0.86 : onSite ? 0.8 : 0.5);
      group.scale.setScalar(inCity ? 0.6 : onSite ? 0.7 : 0.88);
      const s = this.stand(group, x, y, up);
      s.base = UNIT_BASE * group.scale.x;
      // The selected unit is not a target: a click on its body means the ground behind it.
      if (!own) group.userData.tile = { x: shown.x, y: shown.y };
      const before = this.lastSeen.get(shown.id);
      let facing = before?.facing ?? 0.45;
      const existing = this.activeWalks.get(shown.id);
      let active: ActiveWalk | undefined;
      if (existing && !inCity) {
        const dest = existing.plan.points[existing.plan.points.length - 1]!;
        if (Math.hypot(dest.x - x, dest.y - y) < 0.01) {
          active = existing;
        } else {
          const cur = sampleWalk(existing.plan, (now - existing.start) / existing.plan.duration);
          const route = model.walkPaths?.get(shown.id);
          const plan = planWalk(x, y, model.width, cur.x, cur.y, route);
          if (plan) active = { plan, start: now };
        }
      } else if (before && !inCity) {
        let dx = x - before.x;
        if (Math.abs(dx) > model.width / 2) dx -= Math.sign(dx) * model.width;
        const dy = y - before.y;
        const far = Math.hypot(dx, dy);
        if (far > 0.01) facing = Math.atan2(dx, dy);
        const route = model.walkPaths?.get(shown.id);
        if (far > 0.01 && (route || far < WALK_TILES)) {
          const plan = planWalk(x, y, model.width, before.x, before.y, route);
          if (plan) active = { plan, start: now };
        }
      }
      group.rotation.y = facing;
      seen.set(shown.id, { x, y, facing });
      const mark = inCity ? undefined : this.badge(shown, stackBadge(count), x, y, up, BADGE.unit);
      if (mark) mark.base = s.base;
      if (active) {
        active.standing = s;
        active.mark = mark;
        active.group = group;
        active.row = row;
        active.rig = rig;
        this.activeWalks.set(shown.id, active);
      } else {
        this.activeWalks.delete(shown.id);
      }
    }
    for (const [id, w] of this.activeWalks) if (!w.standing) this.activeWalks.delete(id);
    // Units not shown now (in a stack, in a city) keep their last place only while they exist.
    for (const u of model.units) if (!seen.has(u.id)) seen.set(u.id, { x: u.x + 0.5, y: u.y + 0.5, facing: this.lastSeen.get(u.id)?.facing ?? 0.45 });
    this.lastSeen = seen;
    this.placeMarks();
    this.settle();
    if (this.activeWalks.size > 0) this.walk(now);
    this.gl.shadowMap.needsUpdate = true;
    this.dirty = true;
  }

  /** Sets everything that stands on the map to its copy nearest to the view. */
  private settle(): void {
    // Badges keep a readable size when the map is small.
    const grow = Math.max(1, 0.8 / this.zoom);
    const vb = this.viewBounds;
    const minX = vb ? vb.originX - 3 : -Infinity;
    const maxX = vb ? vb.originX + vb.tilesX + 3 : Infinity;
    const minY = vb ? vb.originY - 3 : -Infinity;
    const maxY = vb ? vb.originY + vb.tilesY + 3 : Infinity;
    const showLabels = this.zoom >= LABEL.minZoom;
    for (const s of this.standing) {
      const nx = this.nearest(s.x);
      if (nx < minX || nx > maxX || s.y < minY || s.y > maxY) {
        s.object.visible = false;
        continue;
      }
      const isSprite = s.object instanceof Sprite;
      const isLabel = isSprite && s.object.userData.label === true;
      if (isLabel && !showLabels) {
        s.object.visible = false;
        continue;
      }
      s.object.visible = true;
      this.put(s, nx, s.y);
      if (!isSprite) continue;
      const size = isLabel ? LABEL.size / this.zoom : BADGE.size * grow;
      s.object.scale.set(size * (s.object.userData.aspect as number), size, 1);
    }
    const model = this.model;
    if (model) this.marks.position.x = this.nearest(this.markColumn) - this.markColumn;
    for (const m of this.marks.children) if (m instanceof Sprite) m.scale.setScalar(TURN_DISC * grow);
    if (this.activeWalks.size > 0) this.walk(performance.now());
  }

  /** Puts one thing down at a point in unwrapped tiles. A badge keeps to the player's side of it, however the view is turned. */
  private put(s: Standing, x: number, y: number, recomputeFloor = false): void {
    let floor = recomputeFloor ? undefined : s.floor;
    if (floor === undefined) {
      floor = this.heightAt(x, y);
      if (s.base) for (const [cx, sy] of BASE_OFFSETS) floor = Math.max(floor, this.heightAt(x + cx * s.base, y + sy * s.base));
      if (!recomputeFloor) s.floor = floor;
    }
    s.object.position.set(x, floor + s.up, y);
    if (s.front === undefined) return;
    const [sin, cos] = [Math.sin(this.azimuth), Math.cos(this.azimuth)];
    s.object.position.x += sin * s.front - cos * (s.left ?? BADGE.left);
    s.object.position.z += cos * s.front + sin * (s.left ?? BADGE.left);
  }

  private markColumn = 0;

  private clearMarks(): void {
    for (const m of this.marks.children) if (m instanceof Mesh) (m.geometry as BufferGeometry).dispose();
    this.marks.clear();
  }

  /** The selection ring and the path preview: they lie over everything, so hills never hide the way. */
  private placeMarks(): void {
    this.clearMarks();
    this.dirty = true;
    const model = this.model;
    if (!model) return;
    const over = (geometry: BufferGeometry, look: MeshBasicMaterial): Mesh => {
      const mesh = new Mesh(geometry, look);
      mesh.renderOrder = 6;
      this.marks.add(mesh);
      return mesh;
    };
    const anchor = this.selected?.x ?? this.path?.[0]?.x ?? 0;
    this.markColumn = anchor + 0.5;
    if (this.selected) {
      const { x, y } = this.selected;
      over(new RingGeometry(0.42, 0.49, 40).rotateX(-Math.PI / 2), this.selectLook).position.set(x + 0.5, this.heightAt(x + 0.5, y + 0.5) + 0.05, y + 0.5);
    }
    if (this.validTargets && this.validTargets.length > 0) {
      const at: number[] = [];
      const index: number[] = [];
      const pad = 0.06;
      const pushTile = (tx: number, ty: number): void => {
        const y = this.heightAt(tx + 0.5, ty + 0.5) + 0.03;
        const base = at.length / 3;
        at.push(
          tx + pad, y, ty + pad,
          tx + 1 - pad, y, ty + pad,
          tx + 1 - pad, y, ty + 1 - pad,
          tx + pad, y, ty + 1 - pad,
        );
        index.push(base, base + 2, base + 1, base, base + 3, base + 2);
      };
      const half = model.width / 2;
      for (const tile of this.validTargets) {
        pushTile(tile.x, tile.y);
        if (tile.x >= half) pushTile(tile.x - model.width, tile.y);
        else pushTile(tile.x + model.width, tile.y);
      }
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new BufferAttribute(new Float32Array(at), 3));
      geometry.setIndex(index);
      over(geometry, this.validTargetLook);
    }
    const path = this.path;
    if (path && path.length > 0) {
      // Each step takes the shortest way round, so a path over the seam runs on.
      const points: [number, number][] = [];
      let column = anchor + (((path[0]!.x - anchor + model.width * 1.5) % model.width) - model.width / 2);
      path.forEach((tile, i) => {
        if (i > 0) {
          const dx = tile.x - path[i - 1]!.x;
          column += dx > model.width / 2 ? dx - model.width : dx < -model.width / 2 ? dx + model.width : dx;
        }
        points.push([column + 0.5, tile.y + 0.5]);
      });
      const { turns, hostile, faint } = this.pathShown ?? { turns: [] };
      for (const look of Object.values(this.pathLooks)) look.opacity = faint ? 0.55 : 0.95;
      const lookAt = (i: number): MeshBasicMaterial => ((turns[i] ?? 0) > 0 ? this.pathLooks.later : this.pathLooks.today);
      const last = points.length - 1;
      for (const look of [this.pathLooks.today, this.pathLooks.later]) {
        const at: number[] = [];
        const index: number[] = [];
        for (let i = 1; i <= last; i++) {
          if (lookAt(i) !== look) continue;
          const [a, b] = [points[i - 1]!, points[i]!];
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          const [nx, ny] = [(-(b[1] - a[1]) / len) * 0.05, ((b[0] - a[0]) / len) * 0.05];
          for (let s = 0; s <= 8; s++) {
            const [x, y] = [a[0] + ((b[0] - a[0]) * s) / 8, a[1] + ((b[1] - a[1]) * s) / 8];
            const z = this.heightAt(x, y) + 0.06;
            const k = at.length / 3;
            at.push(x - nx, z, y - ny, x + nx, z, y + ny);
            if (s > 0) index.push(k - 2, k - 1, k, k, k - 1, k + 1);
          }
        }
        if (index.length === 0) continue;
        const strip = new BufferGeometry();
        strip.setAttribute("position", new BufferAttribute(new Float32Array(at), 3));
        strip.setIndex(index);
        over(strip, look);
      }
      points.forEach(([x, y], i) => {
        const turn = turns[i] ?? 0;
        // Where the stack stands at the end of each turn on the way: a dot, and from the next turn on the number of turns.
        const rests = i === last || (turns[i + 1] ?? turn) > turn;
        if (i > 0 && i < last && rests) over(new CircleGeometry(0.13, 24).rotateX(-Math.PI / 2), lookAt(i)).position.set(x, this.heightAt(x, y) + 0.06, y);
        if (i === last) over(new RingGeometry(0.2, 0.32, 28).rotateX(-Math.PI / 2), hostile ? this.pathLooks.hostile : lookAt(i)).position.set(x, this.heightAt(x, y) + 0.06, y);
        if (rests && turn > 0) this.turnDisc(turn, hostile === true && i === last, x, y);
      });
    }
    this.marks.position.x = this.nearest(this.markColumn) - this.markColumn;
  }

  private turnDisc(turn: number, hostile: boolean, x: number, y: number): void {
    const key = `${turn}/${hostile}`;
    let look = this.turnDiscs.get(key);
    if (!look) {
      look = new SpriteMaterial({ map: turnTexture(turn, hostile ? PATH_COLOURS.hostile : PATH_COLOURS.later), depthTest: false });
      this.turnDiscs.set(key, look);
    }
    const disc = new Sprite(look);
    disc.renderOrder = 11;
    disc.position.set(x, this.heightAt(x, y) + 0.1, y);
    disc.scale.setScalar(TURN_DISC * Math.max(1, 0.8 / this.zoom));
    this.marks.add(disc);
  }

  // ---- Frames ----

  private readonly tick = (now: number): void => {
    if (this.destroyed) return;
    this.frame = requestAnimationFrame(this.tick);
    if (this.activeWalks.size > 0) this.walk(now);
    this.glideOn(now);
    // Nothing changed: only the sea moves, at about 30 frames a second, and not while the map is hidden.
    if (!this.dirty && (!this.idleMotion || now - this.lastFrame < 32)) return;
    if (this.gl.domElement.clientWidth === 0) return;
    if (this.idleMotion) this.time.value = (now / 1000) % 3600;
    this.dirty = false;
    this.lastFrame = now;
    this.gl.render(this.scene, this.camera);
  };

  private glideOn(now: number): void {
    if (!this.glide.moving) {
      this.glideFrame = undefined;
      return;
    }
    const { dx, dy } = this.glide.step((now - (this.glideFrame ?? now - 16)) / 1000, this.window().tilesX * STEER_SPEED, this.azimuth);
    this.glideFrame = now;
    const { x, z } = this.look;
    this.look.x += dx;
    this.look.z += dy;
    this.clampLook();
    // Held against the north or south end of the map, the view stays as it is.
    if (this.look.x === x && this.look.z === z) return;
    this.moved();
    this.viewHandler?.();
  }

  private walk(now: number): void {
    for (const [id, w] of this.activeWalks) {
      const p = Math.min(1, (now - w.start) / w.plan.duration);
      const { x, y, facing } = sampleWalk(w.plan, p);
      const end = w.plan.points[w.plan.points.length - 1]!;
      const wx = this.nearest(end.x) + (x - end.x);
      if (w.standing) {
        w.standing.object.visible = true;
        this.put(w.standing, wx, y, true);
      }
      if (w.mark) {
        w.mark.object.visible = true;
        this.put(w.mark, wx, y, true);
      }
      if (w.group) w.group.rotation.y = facing;
      if (w.row !== undefined && w.rig) {
        this.poses.write(w.row, w.rig, p < 1 ? poseOf(w.rig.gait, { walk: { at: p * w.plan.cells, cells: w.plan.cells } }) : {});
      }
      if (p >= 1) this.activeWalks.delete(id);
    }
    this.gl.shadowMap.needsUpdate = true;
    this.dirty = true;
  }
}
