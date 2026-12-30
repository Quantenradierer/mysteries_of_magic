// The battlefield in 3D with three.js. It takes the place of `BattleRenderer`: the same view and selection come in,
// the same cells go out, and `planChanges` plans the same tweens. It never calls the core and holds no rule. Frames are drawn
// on demand: an idle battlefield costs no GPU time.
import type { BattleView, CombatantView } from "client-sdk";
import {
  BufferAttribute,
  BufferGeometry,
  type Camera,
  CanvasTexture,
  CircleGeometry,
  Color,
  DirectionalLight,
  DynamicDrawUsage,
  Fog,
  Group,
  HemisphereLight,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  type Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  RingGeometry,
  Scene,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { ANIM_MS, AnimKind, AnimationScheduler, type AnimSettings } from "../battle-animation";
import { cityBlockCells, combatantAt, Hover, hoverKind, structurePlacements, wallCells, type Cell } from "../battle-geometry";
import { propKeyFor } from "../battle-props";
import { CURSORS, damageText, planChanges, toneOf, type BattleSelection } from "../battle-types";
import { bannerCrest } from "../battle-sprites";
import { contentBox } from "../geometry";
import { watchLongPress } from "../long-press";
import { isGhost, type ModelGeometry } from "../map3d/kit";
import { categoryLook, lift, lookOf, type Look } from "../map3d/looks";
import { figureMaterials, modelMaterials } from "../map3d/materials";
import { PLANE_LOOKS } from "../map3d/plane-look";
import { fallenAt, fallenOf, LOOSE, type Motion, poseOf, RELEASE } from "../map3d/motion";
import { PoseTable } from "../map3d/rig";
import type { HighSpec } from "../map3d/high-set";
import { ModelStore } from "../map3d/model-store";
import { unitModel } from "../map3d/models";
import { DragTracker } from "../view-control";
import { isSoftware } from "../start3d/probe";
import { BADGE_HEIGHT, BADGE_WIDTH, badgeSize, battleBadge, pickSeat, type Seat, seats } from "./badge3d";
import { brokenModel, cornerWall, coverFor, darknessModel, fireModel, flagModel, pavingModel, propModel, shotModel, TALL, townKind, townModel, wallModel, wallTop } from "./battle-models";
import { APRON, battleGround, figuresDrawn, firstFacing, formation3d, partsOf, type ShotKind, shotOf, strikeShotOf, terrainOfCell, wallMask } from "./field3d";
import { planeNameOf, type PlaneName } from "../terrain-art";
import { mouthsAt, mouthsOf } from "./mouths";

const FOV = 32;
const MIN_DISTANCE = 6;
const MAX_DISTANCE = 60;
const PITCH = 0.78;
/** The props that take the colour of the leaves of their plane. */
const PLANTS: ReadonlySet<string> = new Set(["tree", "pine", "bush", "flowers", "cactus", "reeds"]);
/** Ground vertices per cell side. */
const FINE = 4;
/** Blows and shots of finished models last this many times as long as those of stand-ins, or nobody would see them. */
const BLOW = 2;
const SHOT = 2.2;
const IDLE = 4;
/** With a motion of its own before the blow (`Gait.before`): how long both last, against `BLOW`, and where the blow begins. */
const BEFORE = 2;
const THEN = 0.42;
/** A breath is at least this long, also from a head that hangs over its target. */
const REACH = 0.65;
/** A head that falls takes this many times as long as a man who falls. */
const LIMP = 2;
/** Of a shot's time, how long one waits whose shooter does not draw a bow. */
const AIM = 0.12;
/** How long a walk lasts for each cell, against the scheduler's walk; a long way is not walked slowly. */
const paceOf = (cells: number): number => Math.min(3.4, 0.5 + cells * 0.75);
const UP = new Vector3(0, 1, 0);
const FLAT = -Math.PI / 2;

/** One stack on the field: its figures are instances of one model. */
interface Stack {
  key: string;
  group: Group;
  figures: Group;
  /** The rings under it; they walk with it. */
  rings: Group;
  geometry: ModelGeometry;
  /** The rows of its figures in the pose table; none for a stand-in. */
  rows: number[];
  /** Of a unit that is one model: how far each of its figures (heads) has fallen. */
  fallen?: readonly number[];
  look: Look;
  at: Cell;
  side: number;
  size: number;
  scale: number;
  spots: { x: number; z: number }[];
  badge: Sprite;
  top: number;
  /** Points on its figures before they turn: what its badge and its neighbours' badges should not cover. */
  outline: Vector3[];
}

export class Battle3DRenderer {
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.5, 300);
  private readonly sun = new DirectionalLight();
  private readonly sky = new HemisphereLight();
  private readonly haze = new Fog(0, 20, 60);
  private readonly looks = modelMaterials();
  private readonly poses = new PoseTable();
  private readonly posed = figureMaterials(this.poses.uniform);
  /** For finished models without joints: scenery, walls and shots. */
  private readonly still = figureMaterials();
  private readonly ghosts = figureMaterials(this.poses.uniform, true);
  private readonly models: ModelStore;
  private readonly badges = new Map<string, SpriteMaterial>();
  private readonly icons = new Map<string, SpriteMaterial>();
  private readonly ground = new Group();
  private readonly town = new Group();
  private readonly pieces = new Group();
  private readonly marks = new Group();
  private readonly effects = new Group();
  private readonly hoverMarks = new Group();
  private readonly stacks = new Map<number, Stack>();
  private readonly facing = new Map<number, number>();
  private readonly shifts = new Map<number, { x: number; y: number; z: number }>();
  /** What the figures of a moving stack are doing. */
  private readonly motions = new Map<number, Motion>();
  private readonly quad = new PlaneGeometry(0.92, 0.92).rotateX(FLAT);
  private readonly thinRing = new RingGeometry(0.43, 0.47, 40).rotateX(FLAT);
  private readonly wideRing = new RingGeometry(0.42, 0.5, 40).rotateX(FLAT);
  private readonly outerRing = new RingGeometry(0.49, 0.515, 40).rotateX(FLAT);
  private readonly dot = new CircleGeometry(0.1, 20).rotateX(FLAT);
  private readonly flat = new Map<string, MeshBasicMaterial>();
  private readonly scheduler: AnimationScheduler;
  private view: BattleView | undefined;
  private selection: BattleSelection = {};
  private hover: Cell | undefined;
  private groundKey = "";
  /** The land without the scenery, and what it was made for: it is dear to make and changes with the terrain only. */
  private land: { key: string; mesh: Mesh } | undefined;
  private townKey = "";
  private structures = 0;
  private walls = 0;
  /** Cells whose wall fell in this battle: rubble lies there. */
  private readonly fallen = new Map<string, Cell>();
  /** Where a walking stack comes from: it still needs the room there. */
  private readonly leaving = new Map<number, Cell>();
  /** The health every stack came with: its bar is full at that. */
  private readonly strength = new Map<number, number>();
  /** The highest figure count known for each stack, so losing figures keeps survivors at their original size and spots. */
  private readonly maxFigures = new Map<number, number>();
  /** What the badges were placed for. */
  private badgeKey = "";
  // The camera: the point it looks at, how far away it is, its turn and its slope.
  private readonly look = new Vector3();
  private distance = 20;
  private azimuth = 0;
  private pitch = PITCH;
  private moved = false;
  private glide: { look: Vector3; distance: number; fromLook: Vector3; fromDistance: number; start: number } | undefined;
  private running = false;
  private readonly waiting: (() => void)[] = [];
  private frame = 0;
  private last = 0;
  private width = 0;
  private height = 0;
  private pickHandler: ((cell: Cell, touch?: boolean) => void) | undefined;
  private helpHandler: ((cell: Cell) => void) | undefined;
  private hoverHandler: ((cell: Cell | undefined) => void) | undefined;
  private readonly drag = new DragTracker();
  private readonly turnDrag = new DragTracker();
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private pinch: { distance: number; spread: number } | undefined;
  private readonly ray = new Raycaster();
  private readonly watcher: ResizeObserver;
  private readonly stopLongPress: () => void;

  private constructor(
    private readonly gl: WebGLRenderer,
    private readonly host: HTMLElement,
  ) {
    const canvas = gl.domElement;
    const pairs = [this.looks, this.posed, this.still, this.ghosts];
    this.models = new ModelStore(gl.getContext(), this.scene, (lit) => pairs.find((p) => p.lit === lit)?.glow, () => this.ask());
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = PCFShadowMap;
    this.scene.background = this.haze.color;
    this.scene.fog = this.haze;
    this.lightPlane("solarius");
    this.sun.castShadow = true;
    const info = gl.getContext().getExtension("WEBGL_debug_renderer_info");
    const name = info ? String(gl.getContext().getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    const shadowSize = isSoftware(name) ? 1024 : 2048;
    this.sun.shadow.mapSize.set(shadowSize, shadowSize);
    // Only back faces cast shadows here and the ground casts none, so nothing needs lifting off its shadow: pushing the shadows
    // the other way closes the gap at the feet.
    this.sun.shadow.bias = 0.0002;
    this.sun.shadow.normalBias = 0;
    this.scene.add(this.sky, this.sun, this.sun.target, this.ground, this.town, this.pieces, this.marks, this.effects, this.hoverMarks);
    this.scheduler = new AnimationScheduler({
      start: () => {
        this.running = true;
        this.last = performance.now();
        this.ask();
      },
      stop: () => {
        this.running = false;
        this.ask();
        // After the last animation has put its things away.
        queueMicrotask(() => {
          if (!this.scheduler.busy) for (const done of this.waiting.splice(0)) done();
        });
      },
    });
    host.appendChild(canvas);
    canvas.hidden = true;
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("pointerup", this.onUp);
    canvas.addEventListener("pointercancel", this.onCancel);
    canvas.addEventListener("pointerleave", this.onLeave);
    canvas.addEventListener("wheel", this.onWheel, { passive: false });
    canvas.addEventListener("contextmenu", this.onContextMenu);
    this.stopLongPress = watchLongPress(canvas);
    this.watcher = new ResizeObserver(() => this.resize());
    this.watcher.observe(host);
  }

  /** Starts the canvas in `host`. Throws without WebGL 2; the page then uses `BattleRenderer`. */
  static async create(host: HTMLElement): Promise<Battle3DRenderer> {
    return new Battle3DRenderer(new WebGLRenderer({ antialias: true, powerPreference: "high-performance" }), host);
  }

  // ---- What the page calls ----

  setAnimations(settings: Partial<AnimSettings>): void {
    this.scheduler.settings = { ...this.scheduler.settings, ...settings };
  }

  skipAnimations(): void {
    this.scheduler.finish();
  }

  /** Resolves once nothing moves any more: at once on an idle field. */
  settled(): Promise<void> {
    if (!this.scheduler.busy) return Promise.resolve();
    return new Promise((resolve) => this.waiting.push(resolve));
  }

  busy(): boolean {
    return this.scheduler.busy;
  }

  /** Draws `view` with `selection`, or hides the battlefield when there is no battle. */
  update(view: BattleView | undefined, selection: BattleSelection = {}): void {
    const before = this.view;
    const beforeSelection = this.selection;
    this.view = view;
    this.selection = selection;
    this.gl.domElement.hidden = view === undefined;
    if (!view) {
      this.scheduler.finish();
      this.setHover(undefined);
      return;
    }
    const fresh = !before || before.battle !== view.battle;
    if (fresh) {
      this.scheduler.finish();
      this.clearBattle();
    } else {
      const now = new Set(wallCells(view.field).map(cellKey));
      for (const cell of wallCells(before.field)) if (!now.has(cellKey(cell))) this.fallen.set(cellKey(cell), cell);
      this.animate(before, beforeSelection, view, selection.action);
    }
    if (fresh) this.lightPlane(planeNameOf(view.plane));
    this.buildGround(view, fresh);
    this.buildTown(view);
    this.placeStacks(view);
    this.placeMarks(view);
    // The stack that comes to act shows it: a wing beat, a look around. It ends by itself, so an idle field stays still.
    if (selection.unit !== undefined && (fresh || selection.unit !== beforeSelection.unit) && !this.motions.has(selection.unit)) this.act(selection.unit, "idle", AnimKind.Walk, IDLE, (p) => p);
    this.drawHover();
    this.resize();
    if (fresh) this.homeAngle();
    if (fresh || (!this.moved && this.armyOutOfSight(view))) this.frameArmies(!fresh);
    this.ask();
  }

  /** `touch` is set for a finger: it cannot hover, so the page previews the first tap. */
  onPick(handler: (cell: Cell, touch?: boolean) => void): void {
    this.pickHandler = handler;
  }

  onHelp(handler: (cell: Cell) => void): void {
    this.helpHandler = handler;
  }

  onHover(handler: (cell: Cell | undefined) => void): void {
    this.hoverHandler = handler;
  }

  drawnFeatures(): { walls: number; structures: number } {
    return { walls: this.walls, structures: this.structures };
  }

  unitAt(cell: Cell): number | undefined {
    return this.view ? combatantAt(this.view, cell)?.unit : undefined;
  }

  /** The client point at the middle of a cell, or undefined when it is not on the canvas. */
  pointOf(cell: Cell): { x: number; y: number } | undefined {
    if (!this.view || this.width === 0) return undefined;
    const p = new Vector3(cell.x + 0.5, 0, cell.y + 0.5).project(this.camera);
    if (Math.abs(p.x) >= 1 || Math.abs(p.y) >= 1 || p.z >= 1) return undefined;
    const { left, top, scale } = contentBox(this.gl.domElement.getBoundingClientRect(), this.width, this.height);
    return { x: left + (((p.x + 1) / 2) * this.width) / scale, y: top + (((1 - p.y) / 2) * this.height) / scale };
  }

  destroy(): void {
    this.scheduler.finish();
    cancelAnimationFrame(this.frame);
    this.watcher.disconnect();
    this.stopLongPress();
    this.clearBattle();
    this.clearGround();
    clear(this.town);
    clear(this.marks);
    this.models.dispose();
    for (const m of [...this.badges.values(), ...this.icons.values()]) {
      m.map?.dispose();
      m.dispose();
    }
    for (const m of [...this.flat.values(), ...Object.values(this.looks), ...Object.values(this.posed), ...Object.values(this.still), ...Object.values(this.ghosts)]) m.dispose();
    this.poses.dispose();
    for (const g of [this.quad, this.thinRing, this.wideRing, this.outerRing, this.dot]) g.dispose();
    this.sun.shadow.dispose();
    this.gl.dispose();
    this.gl.forceContextLoss();
    this.gl.domElement.remove();
  }

  // ---- Pointer ----

  private readonly onDown = (e: PointerEvent): void => {
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      this.gl.domElement.setPointerCapture(e.pointerId);
    } catch {
      // A synthetic pointer cannot be captured; the drag then ends at the canvas edge.
    }
    if (this.pointers.size === 2) {
      this.drag.up();
      this.turnDrag.up();
      this.pinch = { distance: this.distance, spread: this.spread() };
    } else if (e.button === 0 || e.button === 1) {
      if (e.button === 1) e.preventDefault();
      this.drag.down(e.clientX, e.clientY);
    } else if (e.button === 2) {
      this.turnDrag.down(e.clientX, e.clientY);
    }
  };

  private readonly onMove = (e: PointerEvent): void => {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch) {
      if (this.pointers.size >= 2) this.zoomTo((this.pinch.distance * this.pinch.spread) / Math.max(1, this.spread()));
      return;
    }
    const turn = this.turnDrag.move(e.clientX, e.clientY);
    if (turn.dx !== 0 || turn.dy !== 0) {
      this.gl.domElement.style.cursor = "grabbing";
      return this.turn(-turn.dx * 0.006, turn.dy * 0.005);
    }
    const { dx, dy } = this.drag.move(e.clientX, e.clientY);
    if (dx === 0 && dy === 0) return this.setHover(this.cellOf(e.clientX, e.clientY));
    this.gl.domElement.style.cursor = "grabbing";
    // The ground follows the pointer.
    const unit = (2 * this.distance * Math.tan((FOV * Math.PI) / 360)) / Math.max(1, this.gl.domElement.clientHeight);
    const [right, down] = [dx * unit, (dy * unit) / Math.sin(this.pitch)];
    const [s, c] = [Math.sin(this.azimuth), Math.cos(this.azimuth)];
    this.look.x -= right * c + down * s;
    this.look.z -= down * c - right * s;
    this.byHand();
  };

  private readonly onUp = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId);
    if (this.pinch) {
      if (this.pointers.size === 0) this.pinch = undefined;
      this.drag.up();
      return;
    }
    if (e.button === 2) {
      const wasTurn = this.turnDrag.up();
      this.gl.domElement.style.cursor = this.view ? CURSORS[hoverKind(this.view, this.selection, this.hover)] : "default";
      if (!wasTurn) this.askHelp(e.clientX, e.clientY);
      return;
    }
    if (e.button !== 0 && e.button !== 1) return;
    const wasDrag = this.drag.up();
    this.gl.domElement.style.cursor = this.view ? CURSORS[hoverKind(this.view, this.selection, this.hover)] : "default";
    if (wasDrag || !this.view || e.button !== 0) return;
    const cell = this.cellOf(e.clientX, e.clientY);
    if (cell) this.pickHandler?.(cell, e.pointerType === "touch");
  };

  private readonly onCancel = (e: PointerEvent): void => {
    this.pointers.delete(e.pointerId);
    this.drag.up();
    this.turnDrag.up();
    if (this.pointers.size === 0) this.pinch = undefined;
  };

  private readonly onLeave = (): void => this.setHover(undefined);

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    if (e.deltaY === 0) return;
    const factor = !e.ctrlKey && Math.abs(e.deltaY) >= 50 ? (e.deltaY < 0 ? 0.85 : 1 / 0.85) : Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.003));
    this.zoomTo(this.distance * factor);
  };

  private readonly onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
    // A right click is answered on its release, once it is known not to be a drag. A long press sends its own event.
    if (!e.isTrusted) this.askHelp(e.clientX, e.clientY);
  };

  private askHelp(x: number, y: number): void {
    const cell = this.cellOf(x, y);
    if (cell) this.helpHandler?.(cell);
  }

  private spread(): number {
    const [a, b] = [...this.pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  /** The cell under a client point: the stack whose body is there, else the ground. */
  private cellOf(clientX: number, clientY: number): Cell | undefined {
    const view = this.view;
    if (!view || this.width === 0) return undefined;
    const { left, top, scale } = contentBox(this.gl.domElement.getBoundingClientRect(), this.width, this.height);
    const at = new Vector2((((clientX - left) * scale) / this.width) * 2 - 1, 1 - (((clientY - top) * scale) / this.height) * 2);
    if (Math.abs(at.x) > 1 || Math.abs(at.y) > 1) return undefined;
    this.ray.setFromCamera(at, this.camera);
    const { origin, direction } = this.ray.ray;
    if (direction.y > -0.01) return undefined;
    // A body is a post in the middle of its cell, low enough to leave the middle of the cell behind it free.
    let best: { cell: Cell; t: number } | undefined;
    for (const s of this.stacks.values()) {
      const base = s.group.position.y;
      for (let h = 0.55; h > 0; h -= 0.11) {
        const t = (base + h - origin.y) / direction.y;
        if (Math.abs(origin.x + direction.x * t - s.at.x - 0.5) > 0.28 || Math.abs(origin.z + direction.z * t - s.at.y - 0.5) > 0.28) continue;
        if (!best || t < best.t) best = { cell: s.at, t };
        break;
      }
    }
    if (best) return best.cell;
    // The walk of a wall lies over the ground: a click on it means the wall, not the cell behind it.
    for (const c of wallCells(view.field)) {
      const t = (wallTop(false) - origin.y) / direction.y;
      if (Math.abs(origin.x + direction.x * t - c.x - 0.5) < 0.5 && Math.abs(origin.z + direction.z * t - c.y - 0.5) < 0.42) return c;
    }
    const t = -origin.y / direction.y;
    const cell = { x: Math.floor(origin.x + direction.x * t), y: Math.floor(origin.z + direction.z * t) };
    return cell.x >= 0 && cell.y >= 0 && cell.x < view.field.width && cell.y < view.field.height ? cell : undefined;
  }

  private setHover(cell: Cell | undefined): void {
    if (cell?.x === this.hover?.x && cell?.y === this.hover?.y) return;
    this.hover = cell;
    this.drawHover();
    this.hoverHandler?.(cell);
    this.ask();
  }

  // ---- The camera ----

  private byHand(): void {
    this.moved = true;
    this.glide = undefined;
    const field = this.view?.field;
    if (field) {
      this.look.x = Math.min(field.width, Math.max(0, this.look.x));
      this.look.z = Math.min(field.height, Math.max(0, this.look.z));
    }
    this.ask();
  }

  private zoomTo(distance: number): void {
    this.distance = Math.min(MAX_DISTANCE, Math.max(MIN_DISTANCE, distance));
    this.byHand();
  }

  private turn(by: number, tilt: number): void {
    this.azimuth += by;
    this.pitch = Math.min(1.4, Math.max(0.5, this.pitch + tilt));
    this.byHand();
  }

  /** The armies stand north and south: on a wide screen they face each other from the sides, on a tall one from top and bottom. */
  private homeAngle(): void {
    this.azimuth = this.width >= this.height ? 1.1 : 0.35;
    this.pitch = PITCH;
  }

  private aim(camera: PerspectiveCamera, look: Vector3, distance: number): void {
    const out = Math.cos(this.pitch) * distance;
    camera.position.set(look.x + Math.sin(this.azimuth) * out, Math.sin(this.pitch) * distance, look.z + Math.cos(this.azimuth) * out);
    camera.near = distance * 0.1;
    camera.far = distance * 5 + 40;
    camera.aspect = this.width / Math.max(1, this.height);
    camera.lookAt(look.x, 0, look.z);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  /** The points that must be in view: every stack with room around it, and the city. */
  private armyPoints(view: BattleView, room: number): Vector3[] {
    const out: Vector3[] = [];
    const add = (x: number, z: number): void => {
      for (const dx of [-room, room]) for (const dz of [-room, room]) out.push(new Vector3(x + dx, 0, z + dz));
      out.push(new Vector3(x, 1.2, z));
    };
    for (const c of view.combatants) add(c.at.x + 0.5, c.at.y + 0.5);
    const block = this.selection.city?.block;
    if (block) for (const d of [0, block[2]]) for (const e of [0, block[2]]) add(block[0] + d, block[1] + e);
    return out;
  }

  private armyOutOfSight(view: BattleView): boolean {
    if (this.width === 0) return false;
    const camera = this.camera.clone();
    this.aim(camera, this.glide?.look ?? this.look, this.glide?.distance ?? this.distance);
    return this.armyPoints(view, 0.4).some((p) => outside(p, camera, 0.96));
  }

  private frameArmies(smoothly: boolean): void {
    const view = this.view;
    if (!view || this.width === 0) return;
    const points = this.armyPoints(view, 0.9);
    if (points.length === 0) return;
    const span = (f: (p: Vector3) => number): [number, number] => [Math.min(...points.map(f)), Math.max(...points.map(f))];
    const [x0, x1] = span((p) => p.x);
    const [z0, z1] = span((p) => p.z);
    const look = new Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const camera = this.camera.clone();
    let distance = 10.5;
    for (; distance < MAX_DISTANCE; distance *= 1.05) {
      this.aim(camera, look, distance);
      if (!points.some((p) => outside(p, camera, 0.93))) break;
    }
    if (smoothly && this.scheduler.settings.movement) this.glide = { look, distance, fromLook: this.look.clone(), fromDistance: this.distance, start: performance.now() };
    else {
      this.glide = undefined;
      this.look.copy(look);
      this.distance = distance;
      this.aim(this.camera, this.look, this.distance);
    }
    this.ask();
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!this.view || w < 40 || h < 40) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    if (w === this.width && h === this.height && ratio === this.gl.getPixelRatio()) return;
    [this.width, this.height] = [w, h];
    this.gl.setPixelRatio(ratio);
    this.gl.setSize(w, h, false);
    if (!this.moved) {
      this.homeAngle();
      this.frameArmies(false);
    }
    // At once, not in the next frame: a resized canvas is blank until it is drawn.
    this.paint();
  }

  // ---- Ground, scenery and town ----

  private geometry(key: string, make: () => ModelGeometry, high: HighSpec): ModelGeometry {
    return this.models.get(key, make, high);
  }

  /** How far the high-detail models have come, for scripts. */
  modelProgress(): { high: number; waiting: number } {
    return this.models.progress();
  }

  private figure(low: ModelGeometry): Group {
    const geometry = this.models.shown(low);
    const group = new Group();
    const looks = this.looksOf(geometry);
    const lit = new Mesh(geometry.lit, looks.lit);
    lit.castShadow = lit.receiveShadow = true;
    group.add(lit);
    if (geometry.glow) group.add(new Mesh(geometry.glow, looks.glow));
    return group;
  }

  private looksOf(geometry: ModelGeometry): { lit: MeshLambertMaterial; glow: MeshBasicMaterial } {
    return geometry.rig ? (isGhost(geometry) ? this.ghosts : this.posed) : geometry.lit.getAttribute("aRig") ? this.still : this.looks;
  }

  /** The light and the haze of the plane the battle is fought on. */
  private lightPlane(plane: PlaneName): void {
    const look = PLANE_LOOKS[plane];
    this.sky.color.set(look.sky);
    this.sky.groundColor.set(look.bounce);
    this.sky.intensity = look.ambient;
    this.sun.color.set(plane === "solarius" ? 0xffecd0 : look.sun);
    this.sun.intensity = look.sunPower;
    this.haze.color.set(look.haze);
  }

  /** Frees the ground; the land stays when it is the one for `keep`. */
  private clearGround(keep?: string): void {
    for (const part of this.ground.children) if (part instanceof InstancedMesh) part.dispose();
    if (this.land && this.land.key !== keep) {
      this.land.mesh.geometry.dispose();
      (this.land.mesh.material as MeshLambertMaterial).dispose();
      this.land = undefined;
    }
    clear(this.ground);
  }

  /** The ground and the scenery; the scenery changes when a stack steps onto it. */
  private buildGround(view: BattleView, fresh: boolean): void {
    const { field } = view;
    const plane = planeNameOf(view.plane);
    const taken = new Set([...view.combatants.map((c) => cellKey(c.at)), ...wallCells(field).map(cellKey), ...this.fallen.keys()]);
    if (this.selection.city?.block) for (const c of cityBlockCells(field, this.selection.city.block)) taken.add(cellKey(c));
    const props: { name: string; cover: ReturnType<typeof coverFor>; x: number; z: number; turn: number; size: number }[] = [];
    for (let y = -APRON + 1; y < field.height + APRON - 1; y++)
      for (let x = -APRON + 1; x < field.width + APRON - 1; x++) {
        const inside = x >= 0 && y >= 0 && x < field.width && y < field.height;
        const terrain = terrainOfCell(field, x, y);
        // Around the field the country is denser than on it.
        for (let n = 0; n < (inside ? 1 : 2); n++) {
          const name = propKeyFor(terrain, x + n * 101, y + n * 57)?.slice("battle/prop/".length);
          if (!name || (inside && taken.has(cellKey({ x, y })))) continue;
          // What is tall stands small on the field, or it would hide the stack behind it.
          const young = inside && TALL.has(name) ? 0.68 : 1;
          props.push({ name, cover: coverFor(name, terrain), x: x + 0.5 - n * 0.3, z: y + 0.5 + n * 0.25, turn: (x * 7 + y * 13 + n) % 6.28, size: young * (0.85 + (((x * 31 + y * 17 + n * 5) % 7) + 7) % 7 * 0.05) });
        }
      }
    const land = `${plane}|${field.width}x${field.height}|${field.terrain.join()}`;
    const key = `${land}|${props.map((p) => `${p.x},${p.z}`).join(";")}`;
    if (!fresh && key === this.groundKey) return;
    this.groundKey = key;
    this.clearGround(land);
    this.land ??= { key: land, mesh: this.groundMesh(field, plane) };
    this.ground.add(this.land.mesh);
    const kinds = new Map<string, typeof props>();
    for (const p of props) {
      const k = `${p.name}/${p.cover}`;
      let list = kinds.get(k);
      if (!list) {
        list = [];
        kinds.set(k, list);
      }
      list.push(p);
    }
    const matrix = new Matrix4();
    const pos = new Vector3();
    const rot = new Quaternion();
    const scl = new Vector3();
    for (const [kind, some] of kinds) {
      const { name, cover } = some[0]!;
      const model = this.models.shown(this.geometry(`prop/${kind}`, () => propModel(name, cover), { is: "prop", name, cover }));
      const looks = this.looksOf(model);
      const parts: [BufferGeometry, MeshLambertMaterial | MeshBasicMaterial][] = [[model.lit, looks.lit]];
      if (model.glow) parts.push([model.glow, looks.glow]);
      for (const [geometry, material] of parts) {
        const mesh = new InstancedMesh(geometry, material, some.length);
        some.forEach((p, i) => mesh.setMatrixAt(i, matrix.compose(pos.set(p.x, battleGround(field, p.x, p.z).height, p.z), rot.setFromAxisAngle(UP, p.turn), scl.set(p.size, p.size, p.size))));
        if (plane !== "solarius" && geometry === model.lit && PLANTS.has(some[0]!.name)) {
          const leaves = new Color().setRGB(...PLANE_LOOKS[plane][some[0]!.cover === "snow" ? "snowed" : "leaves"]);
          some.forEach((_, i) => mesh.setColorAt(i, leaves));
        }
        mesh.castShadow = mesh.receiveShadow = geometry === model.lit;
        this.ground.add(mesh);
      }
    }
    const [mx, mz] = [field.width / 2, field.height / 2];
    const reach = Math.hypot(mx, mz) + 5;
    this.sun.target.position.set(mx, 0, mz);
    this.sun.position.set(mx - 16, 24, mz - 6);
    Object.assign(this.sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 30 + reach * 2 });
    this.sun.shadow.camera.updateProjectionMatrix();
  }

  private groundMesh(field: BattleView["field"], plane: PlaneName): Mesh {
    const [cols, rows] = [(field.width + APRON * 2) * FINE + 1, (field.height + APRON * 2) * FINE + 1];
    const position = new Float32Array(cols * rows * 3);
    const colours = new Float32Array(cols * rows * 3);
    const tint = new Color();
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const [x, z] = [i / FINE - APRON, j / FINE - APRON];
        const g = battleGround(field, x, z, plane);
        const k = (j * cols + i) * 3;
        position.set([x, g.height, z], k);
        tint.setRGB(...g.colour, SRGBColorSpace);
        colours.set([tint.r, tint.g, tint.b], k);
      }
    const index: number[] = [];
    for (let j = 0; j < rows - 1; j++)
      for (let i = 0; i < cols - 1; i++) {
        const a = j * cols + i;
        index.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1);
      }
    const land = new BufferGeometry();
    land.setAttribute("position", new BufferAttribute(position, 3));
    land.setAttribute("color", new BufferAttribute(colours, 3));
    land.setIndex(index);
    land.computeVertexNormals();
    const mesh = new Mesh(land, fieldMaterial(field.width, field.height));
    mesh.receiveShadow = true;
    return mesh;
  }

  /** Paving, houses, walls and rubble. */
  private buildTown(view: BattleView): void {
    const { field } = view;
    const walls = wallCells(field);
    const city = this.selection.city;
    const placed = city?.block ? structurePlacements(field, city.block, city.buildings ?? []) : [];
    this.walls = walls.length;
    this.structures = placed.length;
    // A breach made before this page saw the battle: the edge of a block with City Walls is all wall at first.
    if (city?.block && city.buildings?.some((b) => b.endsWith("/city-walls"))) {
      const [bx, by, size] = city.block;
      const standing = new Set(walls.map(cellKey));
      for (const c of cityBlockCells(field, city.block)) if ((c.x === bx || c.y === by || c.x === bx + size - 1 || c.y === by + size - 1) && !standing.has(cellKey(c))) this.fallen.set(cellKey(c), c);
    }
    const busy = new Set([...view.combatants.map((c) => c.at), ...this.leaving.values()].map(cellKey));
    const key = JSON.stringify([walls, field.gates, city, placed, [...this.fallen.keys()], [...walls, ...placed.map((p) => p.cell)].map((c) => busy.has(cellKey(c)))]);
    if (key === this.townKey) return;
    this.townKey = key;
    clear(this.town);
    const put = (geometry: ModelGeometry, cell: Cell, turn = 0): Group => {
      const g = this.figure(geometry);
      g.position.set(cell.x + 0.5, 0, cell.y + 0.5);
      g.rotation.y = turn;
      this.town.add(g);
      return g;
    };
    // The flagstones are thinner than the shadows are exact: they would only draw stripes on themselves.
    if (city?.block)
      for (const cell of cityBlockCells(field, city.block)) for (const part of put(this.geometry("paving", pavingModel, { is: "thing", name: "field-paving" }), cell).children) part.castShadow = false;
    placed.forEach(({ cell, building }, i) => {
      const kind = townKind(building);
      const g = put(this.geometry(`town/${kind}/${i % 3}`, () => townModel(kind, i % 3), kind === "house" ? { is: "house", variant: i % 3 } : { is: "thing", name: `field-${kind}` }), cell, kind === "house" ? (i % 4) * (Math.PI / 2) : 0);
      // A stack on the same cell needs the room: the house moves back.
      if (busy.has(cellKey(cell))) {
        g.scale.setScalar(0.5);
        g.position.add(new Vector3(-0.32, 0, -0.32));
      }
    });
    for (const cell of walls) put(this.wall(field, cell, busy.has(cellKey(cell))), cell);
    for (const cell of this.fallen.values()) {
      const mask = this.maskOf(field, cell, false);
      const gate = isGate(field, cell);
      put(this.geometry(`broken/${mask}/${gate}`, () => brokenModel(mask, gate), { is: "wall", mask, gate, manned: false, broken: true }), cell);
    }
    // The magic walls stand on the outer edge of the block, all the way round.
    const magic = [...(city?.fire ? [["fire", fireModel] as const] : []), ...(city?.darkness ? [["darkness", darknessModel] as const] : [])];
    if (city?.block)
      for (const [name, make] of magic) {
        const [bx, by, size] = city.block;
        const out = magic.length > 1 && name === "darkness" ? 0.4 : 0.47;
        for (let i = 0; i < size; i++)
          for (const [x, y, turn] of [[bx + i, by, Math.PI], [bx + i, by + size - 1, 0], [bx, by + i, -Math.PI / 2], [bx + size - 1, by + i, Math.PI / 2]] as const) put(this.geometry(name, make, { is: "thing", name: `field-wall-of-${name}` }), { x, y }, turn).position.add(new Vector3(Math.sin(turn) * out, 0, Math.cos(turn) * out));
      }
  }

  /** `manned`: a stack stands on it, so a corner is a bastion and not a tower. */
  private wall(field: BattleView["field"], cell: Cell, manned: boolean): ModelGeometry {
    const mask = this.maskOf(field, cell, true);
    const gate = isGate(field, cell);
    const open = manned || gate || !cornerWall(mask);
    return this.geometry(`wall/${mask}/${gate}/${open}`, () => wallModel(mask, gate, open), { is: "wall", mask, gate, manned: open, broken: false });
  }

  /** The sides on which wall joins a cell; with `ruins` also those where it fell, for the ends that stick out there. */
  private maskOf(field: BattleView["field"], cell: Cell, ruins: boolean): number {
    const side = (x: number, y: number, bit: number): number => (ruins && this.fallen.has(cellKey({ x, y })) ? bit : 0);
    return wallMask(field, cell) | side(cell.x, cell.y - 1, 1) | side(cell.x + 1, cell.y, 2) | side(cell.x, cell.y + 1, 4) | side(cell.x - 1, cell.y, 8);
  }

  // ---- Stacks ----

  private clearBattle(): void {
    for (const s of this.stacks.values()) this.drop(s);
    this.stacks.clear();
    this.strength.clear();
    this.maxFigures.clear();
    this.facing.clear();
    this.shifts.clear();
    this.motions.clear();
    this.fallen.clear();
    this.leaving.clear();
    this.badgeKey = "";
    clear(this.effects);
    this.moved = false;
    this.glide = undefined;
    this.groundKey = this.townKey = "";
  }

  private drop(stack: Stack): void {
    this.pieces.remove(stack.group);
    for (const part of stack.figures.children) if (part instanceof InstancedMesh) part.dispose();
    for (const row of stack.rows) this.poses.give(row);
  }

  private placeStacks(view: BattleView): void {
    const present = new Set(view.combatants.map((c) => c.unit));
    for (const [unit, stack] of this.stacks) {
      if (present.has(unit)) continue;
      this.drop(stack);
      this.stacks.delete(unit);
    }
    for (const c of view.combatants) {
      const kind = this.selection.kinds?.get(c.unit);
      const maxFigures = Math.max(c.figures, this.selection.maxFigures?.get(c.unit) ?? 0, this.maxFigures.get(c.unit) ?? 0);
      this.maxFigures.set(c.unit, maxFigures);
      const key = `${kind ?? ""}|${c.side}|${toneOf(c.side, this.selection.mine)}|${c.figures}|${maxFigures}|${this.clothOf(c.side)}`;
      let stack = this.stacks.get(c.unit);
      if (!stack || stack.key !== key) {
        const old = stack;
        stack = this.makeStack(key, c, kind, maxFigures);
        if (old) {
          this.drop(old);
          stack.badge.position.copy(old.badge.position);
          stack.badge.scale.copy(old.badge.scale);
        } else this.badgeKey = "";
        this.stacks.set(c.unit, stack);
        this.pieces.add(stack.group);
      }
      if (!this.facing.has(c.unit)) this.facing.set(c.unit, firstFacing(view, c));
      stack.at = c.at;
      const full = (this.strength.get(c.unit) ?? healthOf(c)) || 1;
      if (!this.strength.has(c.unit)) this.strength.set(c.unit, full);
      const active = c.side === view.active && !c.done;
      const canMove = active && c.moves > 0;
      const canAttack = active && (!c.struck || (c.moves > 0 && (c.enchantments ?? []).includes("core:spell/haste")));
      stack.badge.material = this.badge(toneOf(c.side, this.selection.mine), c.figures, healthOf(c) / full, canMove, canAttack);
      this.settle(c.unit, stack);
    }
  }

  /** What a side's figures and flag wear: its wizard's banner. Ring and badge keep the colour of attacker or defender. */
  private clothOf(side: number): number {
    return this.selection.banners?.[side] ?? bannerCrest(side).colour;
  }

  private makeStack(key: string, c: CombatantView, kind: string | undefined, maxFigures: number): Stack {
    const look = lookOf(kind) ?? categoryLook(undefined);
    const tone = toneOf(c.side, this.selection.mine);
    const colour = bannerCrest(tone).colour;
    const cloth = this.clothOf(c.side);
    const geometry = this.geometry(`unit/${kind ?? ""}/${cloth}`, () => unitModel(look, cloth, false), { is: "unit", look, banner: cloth, base: false });
    const { scale: size, spots } = formation3d(figuresDrawn(kind, c.figures), figuresDrawn(kind, maxFigures));
    const scale = size * (look.hero ? 0.95 : 1.1);
    const figures = new Group();
    const raise = lift(look);
    const { meshes, rows } = this.instances(geometry, spots.map((p) => new Matrix4().compose(new Vector3(p.x, raise * size, p.z), new Quaternion(), new Vector3(scale, scale, scale))));
    figures.add(...meshes);
    geometry.lit.computeBoundingBox();
    const top = geometry.lit.boundingBox!.max.y * scale + raise * size;
    const group = new Group();
    const ring = new Mesh(this.thinRing, this.colour(`side/${tone}`, colour, 0.95));
    ring.position.y = 0.045;
    const flag = this.figure(this.geometry(`flag/${c.side}/${cloth}`, () => flagModel(c.side, cloth), { is: "flag", side: c.side, banner: cloth }));
    flag.position.set(-0.4, 0, -0.32);
    flag.rotation.y = 0;
    figures.add(flag);
    const outline = spots.flatMap((p) => outlineOf(geometry, spots.length > 1 ? 36 : 150).map((v) => v.clone().multiplyScalar(scale).add(new Vector3(p.x, raise * size, p.z))));
    const badge = new Sprite(this.badge(tone, c.figures, 1));
    badge.renderOrder = 10;
    const rings = new Group();
    group.add(ring, rings, figures, badge);
    const parts = partsOf(kind);
    return { key, group, figures, rings, geometry, rows, ...(parts > 0 ? { fallen: fallenOf(parts, c.figures) } : {}), look, at: c.at, side: c.side, size, scale, spots, badge, top, outline };
  }

  /** One instanced model with a figure at each of `places`; a finished model gets a row in the pose table for each. */
  private instances(low: ModelGeometry, places: readonly Matrix4[]): { meshes: InstancedMesh[]; rows: number[] } {
    const geometry = this.models.shown(low);
    const { rig } = geometry;
    const rows = rig ? places.map(() => this.poses.take(rig)) : [];
    const { lit, glow } = this.looksOf(geometry);
    const parts: [BufferGeometry | undefined, MeshLambertMaterial | MeshBasicMaterial][] = [[geometry.lit, lit], [geometry.glow, glow]];
    const meshes = parts.flatMap(([part, material]) => {
      if (!part) return [];
      const mesh = new InstancedMesh(part, material, places.length);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      places.forEach((m, i) => mesh.setMatrixAt(i, m));
      if (rig) {
        // Not a colour: the figure's row, and how bright it is, so that a rank is not one man eight times.
        mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(rows.flatMap((row, i) => [row, 1 + (((i * 5) % 7) - 3) * 0.025, 0])), 3);
        mesh.customDepthMaterial = (isGhost(geometry) ? this.ghosts : this.posed).depth!;
      }
      mesh.castShadow = mesh.receiveShadow = part === geometry.lit;
      // The bounds of one figure would hide a formation at the edge of the view.
      mesh.frustumCulled = false;
      return [mesh];
    });
    return { meshes, rows };
  }

  /** The height a cell's stack stands at: on top of a standing wall, else on the ground. */
  private floor(cell: Cell): number {
    const field = this.view?.field;
    if (!field || (field.walls?.[cell.y * field.width + cell.x] ?? 0) === 0) return 0;
    return wallTop(isGate(field, cell));
  }

  private settle(unit: number, stack: Stack): void {
    const shift = this.shifts.get(unit);
    stack.group.position.set(stack.at.x + 0.5 + (shift?.x ?? 0), this.floor(stack.at) + (shift?.y ?? 0), stack.at.y + 0.5 + (shift?.z ?? 0));
    stack.figures.rotation.y = this.facing.get(unit) ?? 0;
    if (this.motions.has(unit) || stack.fallen) this.pose(unit, stack);
  }

  /** Puts the figures of a finished model into what they are doing now; standing still when that is nothing. */
  private pose(unit: number, stack: Stack): void {
    const { rig } = stack.geometry;
    if (!rig) return;
    const motion: Motion = { ...(stack.fallen ? { fallen: stack.fallen } : {}), ...this.motions.get(unit) };
    stack.rows.forEach((row, i) => this.poses.write(row, rig, poseOf(rig.gait, motion, figureOffset(i))));
  }

  /** Plays one motion of a stack; motions of different kinds run beside each other, a new one takes the place of its own kind. */
  private act<K extends keyof Motion>(unit: number, name: K, kind: AnimKind, stretch: number, value: (p: number) => NonNullable<Motion[K]>): void {
    if (!this.stacks.get(unit)?.geometry.rig) return;
    let mine: Motion[K];
    this.scheduler.play(
      kind,
      (p) => {
        const now = this.motions.get(unit);
        if (mine !== undefined && now?.[name] !== mine) return;
        const next: Motion = { ...now };
        if (p >= 1) delete next[name];
        else next[name] = mine = value(p);
        if (Object.keys(next).length > 0) this.motions.set(unit, next);
        else this.motions.delete(unit);
        const stack = this.stacks.get(unit);
        if (stack) this.pose(unit, stack);
      },
      undefined,
      stretch,
    );
  }

  private badge(side: number, figures: number, health: number, canMove = false, canAttack = false): SpriteMaterial {
    // Twelve steps of the health bar are as many as the eye tells apart at this size.
    const part = Math.max(1, Math.ceil(Math.min(1, health) * 12)) / 12;
    const key = `${side}|${figures}|${part}|${canMove ? 1 : 0}|${canAttack ? 1 : 0}`;
    let made = this.badges.get(key);
    if (!made) {
      made = new SpriteMaterial({ map: battleBadge(side, bannerCrest(side).colour, figures, part, canMove, canAttack), depthTest: false, fog: false });
      this.badges.set(key, made);
    }
    return made;
  }

  // ---- Marks ----

  private colour(key: string, colour: number, opacity: number): MeshBasicMaterial {
    let made = this.flat.get(key);
    if (!made) {
      made = new MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      this.flat.set(key, made);
    }
    return made;
  }

  private lay(into: Group, geometry: BufferGeometry, material: MeshBasicMaterial, cell: Cell, up: number): void {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(cell.x + 0.5, this.floor(cell) + up, cell.y + 0.5);
    mesh.renderOrder = 2;
    into.add(mesh);
  }

  /** The cells to step to and the rings of the acting side, the selected stack and its targets. */
  private placeMarks(view: BattleView): void {
    clear(this.marks);
    const sel = this.selection;
    // The way of the hovered act: a dot on every cell it walks over, a larger one where it ends.
    sel.path?.slice(1).forEach((cell, i, way) => {
      const dot = new Mesh(this.dot, this.colour("path", 0x9be39b, 0.95));
      dot.position.set(cell.x + 0.5, this.floor(cell) + 0.07, cell.y + 0.5);
      dot.scale.setScalar(i === way.length - 1 ? 1.6 : 1);
      dot.renderOrder = 3;
      this.marks.add(dot);
    });
    for (const cell of sel.reach ?? []) this.lay(this.marks, this.quad, this.colour("reach", 0xffffff, 0.3), cell, 0.04);
    for (const c of view.combatants) {
      const rings = this.stacks.get(c.unit)?.rings;
      if (!rings) continue;
      clear(rings);
      const ring = (geometry: BufferGeometry, material: MeshBasicMaterial): void => {
        const mesh = new Mesh(geometry, material);
        mesh.position.y = 0.055;
        mesh.renderOrder = 2;
        rings.add(mesh);
      };
      if (sel.targets?.includes(c.unit) || sel.rangedTargets?.includes(c.unit)) {
        const isFriendlyCast = sel.cast === "friendly" && sel.targets?.includes(c.unit);
        ring(this.wideRing, this.colour(isFriendlyCast ? "target-friendly" : "target", isFriendlyCast ? 0x38d9a9 : 0xff3b3b, 1));
      } else if (c.unit === sel.unit) ring(this.wideRing, this.colour("select", 0xffd166, 1));
      else if (sel.ready ? sel.ready.includes(c.unit) : c.side === view.active) ring(this.outerRing, this.colour("active", 0xffffff, 0.95));
    }
  }

  private drawHover(): void {
    clear(this.hoverMarks);
    const kind = this.view ? hoverKind(this.view, this.selection, this.hover) : Hover.None;
    this.gl.domElement.style.cursor = CURSORS[kind];
    if (!this.hover) return;
    const castMode = kind === Hover.Cast ? this.selection.cast : undefined;
    const colour =
      kind === Hover.None
        ? 0xffffff
        : kind === Hover.Invalid
          ? 0xff3b3b
          : kind === Hover.Move
            ? 0x9be39b
            : kind === Hover.Cast
              ? castMode === "friendly"
                ? 0x38d9a9
                : 0xffb74d
              : 0xffd166;
    this.lay(this.hoverMarks, this.quad, this.colour(`hover/${colour}`, colour, kind === Hover.None ? 0.16 : 0.42), this.hover, 0.055);
    if (kind === Hover.None) return;
    const iconKey = `${kind}:${castMode ?? ""}`;
    let look = this.icons.get(iconKey);
    if (!look) this.icons.set(iconKey, (look = new SpriteMaterial({ map: hoverIcon(kind, castMode), depthTest: false, fog: false })));
    const icon = new Sprite(look);
    icon.renderOrder = 12;
    const there = this.view && combatantAt(this.view, this.hover);
    const stack = there && this.stacks.get(there.unit);
    // Over a stack the icon stands above its head.
    icon.position.set(this.hover.x + 0.5, this.floor(this.hover) + (stack ? stack.top + 0.25 : 0.3), this.hover.y + 0.5);
    icon.center.set(0.5, stack ? -0.05 : 0.2);
    this.hoverMarks.add(icon);
  }

  // ---- Animation ----

  /** Starts the tweens that explain the step from `before` to `view`. The stacks still stand as in `before`. */
  private animate(before: BattleView, selection: BattleSelection, view: BattleView, action?: BattleSelection["action"]): void {
    const turnTo = (unit: number, from: Cell, to: Cell): void => {
      if (from.x !== to.x || from.y !== to.y) this.facing.set(unit, Math.atan2(to.x - from.x, to.y - from.y));
    };
    // When the blow or the arrow reaches its target, in milliseconds: what it does shows only then.
    const lands = new Map<string, number>();
    const landing = (kind: AnimKind, stretch: number, share: number): number => (this.scheduler.settings.movement ? ANIM_MS[kind] * stretch * share : 0);
    for (const effect of planChanges(before, selection, view, this.selection.strikes ?? action)) {
      const { unit, to, from, attacker } = effect;
      if (effect.kind === "breach") {
        const now = new Set(wallCells(view.field).map(cellKey));
        for (const cell of wallCells(before.field)) if (!now.has(cellKey(cell))) this.fellWall(before, cell);
      } else if (effect.kind === "walk" && unit !== undefined && from && to) {
        const walk = this.selection.walk;
        const way = walk && walk.length > 2 && cellKey(walk[0]!) === cellKey(from) && cellKey(walk[walk.length - 1]!) === cellKey(to) ? walk : [from, to];
        turnTo(unit, way[way.length - 2]!, to);
        const legs = way.length - 1;
        const steps = way.length > 2 ? legs : Math.max(Math.abs(from.x - to.x), Math.abs(from.y - to.y));
        const alive = this.stacks.get(unit)?.geometry.rig !== undefined;
        const pace = alive ? paceOf(steps) : 1;
        let last: { x: number; y: number; z: number } | undefined;
        // Onto a wall and down from it on a slope, not with a jump.
        const climb = this.floor(from) - this.floor(to);
        if (this.scheduler.settings.movement) this.leaving.set(unit, from);
        this.scheduler.play(
          AnimKind.Walk,
          (p) => {
            // A stack that set out again before it arrived follows its new way only.
            if (last && this.shifts.get(unit) !== last) return;
            // Where it is on its way: between two cells of it.
            const leg = Math.min(legs - 1, Math.floor(p * legs));
            const [a, b, t] = [way[leg]!, way[leg + 1]!, p * legs - leg];
            if (legs > 1) turnTo(unit, a, b);
            last = { x: a.x + (b.x - a.x) * t - to.x, y: climb * (1 - p) + (alive ? 0 : Math.abs(Math.sin(p * Math.PI * 2 * steps)) * 0.07), z: a.y + (b.y - a.y) * t - to.y };
            this.shift(unit, p >= 1 ? undefined : last);
          },
          () => {
            if (this.leaving.get(unit) !== from) return;
            this.leaving.delete(unit);
            if (this.view) this.buildTown(this.view);
          },
          pace,
        );
        this.act(unit, "walk", AnimKind.Walk, pace, (p) => ({ at: p * steps, cells: steps }));
      } else if (effect.kind === "melee" && attacker && to && effect.by !== undefined) {
        const by = effect.by;
        turnTo(by, attacker, to);
        if (unit !== undefined) turnTo(unit, to, attacker);
        const alive = this.stacks.get(by)?.geometry.rig !== undefined;
        // An axe or a breath goes before the blow (a unit has it only for its own attacks).
        const first = strikeShotOf(this.selection.kinds?.get(by) ?? selection.kinds?.get(by));
        // The figure draws breath or swings back first; other motions have the throw in the blow itself.
        const opens = first !== undefined && this.stacks.get(by)?.geometry.rig?.gait.before !== undefined;
        const time = opens ? BLOW * BEFORE : first ? BLOW * 1.6 : alive ? BLOW : 1;
        if (first) this.shoot(first, by, attacker, to, opens ? RELEASE : 0, (time * 0.5 * ANIM_MS[AnimKind.Melee]) / ANIM_MS[AnimKind.Ranged], true);
        if (opens) this.act(by, "before", AnimKind.Melee, time * 0.5, (p) => p);
        const late = opens ? THEN : first ? 0.35 : 0;
        this.scheduler.play(
          AnimKind.Melee,
          (p) => {
            // With a throw or a breath the step forward comes late.
            const k = Math.sin(Math.max(0, (p - late) / (1 - late)) * Math.PI) * 0.4;
            this.shift(by, p >= 1 ? undefined : { x: (to.x - attacker.x) * k, y: 0, z: (to.y - attacker.y) * k });
          },
          undefined,
          time,
        );
        this.act(by, "strike", AnimKind.Melee, time, (p) => (opens ? Math.max(0, (p - THEN) / (1 - THEN)) : p));
        if (alive || first) lands.set(cellKey(to), landing(AnimKind.Melee, time, opens ? THEN + (1 - THEN) * 0.5 : 0.5));
        // Both sides strike in a melee; the struck one also gives way.
        if (unit !== undefined) {
          this.act(unit, "strike", AnimKind.Melee, BLOW, (p) => p);
          this.act(unit, "hit", AnimKind.Melee, BLOW, (p) => p);
        }
      } else if (effect.kind === "ranged" && attacker && to && effect.by !== undefined) {
        turnTo(effect.by, attacker, to);
        const draws = this.stacks.get(effect.by)?.geometry.rig?.gait.shoot !== undefined;
        const kind = selection.kinds?.get(effect.by);
        this.act(effect.by, "shoot", AnimKind.Ranged, SHOT, (p) => p);
        this.shoot(shotOf(lookOf(kind) ?? categoryLook("archer"), kind), effect.by, attacker, to, draws ? LOOSE : AIM, SHOT);
        lands.set(cellKey(to), landing(AnimKind.Ranged, SHOT, 0.95));
        if (unit !== undefined) this.act(unit, "hit", AnimKind.Ranged, SHOT, (p) => Math.max(0, (p - 0.7) / 0.3));
      } else if (effect.kind === "damage" && to) {
        const lost = effect.lost ?? 0;
        this.number(to, effect.health !== undefined ? damageText(effect.health) : lost > 0 ? `-${lost}` : String(effect.wounds ?? 0), lands.get(cellKey(to)));
      }
    }
    // Figures that fell tip over and sink; also those of a stack that is gone, whoever struck it.
    for (const was of before.combatants) {
      const stack = this.stacks.get(was.unit);
      if (!stack) continue;
      const figures = view.combatants.find((c) => c.unit === was.unit)?.figures ?? 0;
      const wait = lands.get(cellKey(was.at));
      for (const spot of stack.spots.slice(figuresDrawn(this.selection.kinds?.get(was.unit), figures))) this.fall(stack, spot, this.facing.get(was.unit) ?? 0, wait);
      if (stack.fallen && figures > 0 && figures !== was.figures) this.loseParts(was.unit, stack.fallen, figures, wait);
    }
  }

  private shift(unit: number, by: { x: number; y: number; z: number } | undefined): void {
    if (by) this.shifts.set(unit, by);
    else this.shifts.delete(unit);
    const stack = this.stacks.get(unit);
    if (stack) this.settle(unit, stack);
  }

  /** One model for the whole stack: its lost figures (heads) go limp and wither, those that heal rise again. */
  private loseParts(unit: number, standing: readonly number[], figures: number, wait = 0): void {
    const was = this.motions.get(unit)?.fallen ?? standing;
    this.act(unit, "fallen", AnimKind.Damage, LIMP + wait / ANIM_MS[AnimKind.Damage], (p) => fallenAt(was, figures, afterWait(p, wait, LIMP)));
  }

  private fall(stack: Stack, spot: { x: number; z: number }, facing: number, wait = 0): void {
    const { rig } = stack.geometry;
    const body = new Group();
    const { meshes, rows } = this.instances(stack.geometry, [new Matrix4()]);
    body.add(...meshes);
    body.scale.setScalar(stack.scale);
    const at = new Vector3(spot.x, 0, spot.z).applyAxisAngle(UP, facing).add(new Vector3(stack.at.x + 0.5, stack.group.position.y, stack.at.y + 0.5));
    body.rotation.set(0, facing, 0, "YXZ");
    body.position.copy(at);
    this.effects.add(body);
    this.scheduler.play(
      AnimKind.Damage,
      (all) => {
        const p = afterWait(all, wait);
        const down = Math.min(1, p / 0.45);
        body.rotation.x = -down * down * 1.5;
        body.position.y = at.y + 0.05 * down - Math.max(0, p - 0.6) * 0.8;
        if (rig) for (const row of rows) this.poses.write(row, rig, poseOf(rig.gait, { hit: Math.min(0.3, p), ...(stack.fallen ? { fallen: fallenAt(stack.fallen, 0, Math.min(0.5, p)) } : {}) }));
      },
      () => {
        this.effects.remove(body);
        for (const mesh of meshes) mesh.dispose();
        for (const row of rows) this.poses.give(row);
      },
      1 + wait / ANIM_MS[AnimKind.Damage],
    );
  }

  private fellWall(before: BattleView, cell: Cell): void {
    const wall = this.figure(this.wall(before.field, cell, true));
    wall.position.set(cell.x + 0.5, 0, cell.y + 0.5);
    this.effects.add(wall);
    this.scheduler.play(
      AnimKind.Breach,
      (p) => {
        wall.position.y = -p * p * 0.75;
        wall.rotation.set(Math.sin(p * 31) * 0.05, 0, p * 0.25);
      },
      () => this.effects.remove(wall),
    );
  }

  /** A shot of the stack `by`; it leaves after the share `wait` of its time, while the archer draws. Each man of a stack looses one. `breathed`: out of the mouths of the figures, if they have any. */
  private shoot(kind: ShotKind, by: number, from: Cell, to: Cell, wait: number, stretch: number, breathed = false): void {
    const model = this.geometry(`shot/${kind}`, () => shotModel(kind), { is: "thing", name: `field-shot-${kind}` });
    const shooter = this.stacks.get(by);
    const jet = kind === "breath" || kind === "lightning";
    if (breathed && jet && shooter && this.breathe(kind, by, shooter, from, to, wait, stretch)) return;
    const each = kind === "arrow" || kind === "stone" || kind === "axe" || kind === "spear";
    const spots = each && shooter ? shooter.spots : [{ x: 0, z: 0 }];
    // A big creature shoots from its head, a man from his shoulder.
    const high = Math.min(0.85, Math.max(0.3, (shooter?.top ?? 0.6) * 0.62));
    const middle = (cell: Cell, up: number): Vector3 => new Vector3(cell.x + 0.5, this.floor(cell) + up, cell.y + 0.5);
    const facing = Math.atan2(to.x - from.x, to.y - from.y);
    const shots = spots.map((spot, i) => {
      const aside = new Vector3(spot.x, 0, spot.z).applyAxisAngle(UP, facing);
      const [a, b] = [middle(from, high).add(aside), middle(to, 0.3).add(aside.clone().multiplyScalar(0.7))];
      // Breath starts at the mouth, not in the middle of the body.
      if (kind === "breath") a.lerp(b, 0.28);
      const far = a.distanceTo(b);
      const arc = kind === "bolt" || kind === "hex" || jet ? 0 : far * (kind === "boulder" ? 0.3 : kind === "axe" || kind === "spear" ? 0.12 : 0.14);
      const body = this.figure(model);
      this.effects.add(body);
      // The men do not loose all at once.
      return { body, a, b, far, late: spots.length > 1 ? (((i * 3) % spots.length) / spots.length) * 0.1 : 0, place: (p: number): Vector3 => a.clone().lerp(b, p).setY(a.y + (b.y - a.y) * p + Math.sin(p * Math.PI) * arc) };
    });
    this.scheduler.play(
      AnimKind.Ranged,
      (p) => {
        for (const { body, a, b, far, late, place } of shots) {
          const flown = Math.min(1, Math.max(0, (p - wait - late) / (0.95 - wait - late)));
          body.visible = p >= wait + late && flown < 1;
          if (jet) {
            stretchJet(kind, body, a, b, flown, 1);
            continue;
          }
          body.position.copy(place(flown));
          body.lookAt(place(flown + 0.03));
          if (kind === "axe") body.rotateX(flown * Math.PI * 4);
          else if (kind === "boulder") body.rotateX(flown * far * 1.6);
          else if (kind === "bolt" || kind === "hex") body.rotateZ(flown * far * 2);
        }
      },
      () => this.effects.remove(...shots.map((s) => s.body)),
      stretch,
    );
  }

  /** A jet out of every mouth of every figure; each stays at its mouth while the head moves. False if the model has none. */
  private breathe(kind: ShotKind, by: number, stack: Stack, from: Cell, to: Cell, wait: number, stretch: number): boolean {
    const { geometry: { rig }, spots, size, scale, look } = stack;
    const mouths = mouthsOf(stack.geometry);
    if (!rig || mouths.length === 0) return false;
    const model = this.geometry(`shot/${kind}`, () => shotModel(kind), { is: "thing", name: `field-shot-${kind}` });
    const facing = Math.atan2(to.x - from.x, to.y - from.y);
    const raise = lift(look) * size;
    const fallen = stack.fallen;
    const wide = 1 / Math.sqrt(spots.length * mouths.length) ** 0.8;
    const jets = spots.flatMap((spot, i) => {
      const aside = new Vector3(spot.x, 0, spot.z).applyAxisAngle(UP, facing);
      const end = new Vector3(to.x + 0.5, this.floor(to) + 0.3, to.y + 0.5).add(aside.clone().multiplyScalar(0.7));
      return mouths.map((_, mouth) => ({ figure: i, mouth, spot, end, body: this.figure(model) }));
    });
    this.effects.add(...jets.map((j) => j.body));
    this.scheduler.play(
      AnimKind.Ranged,
      (p) => {
        const flown = Math.min(1, Math.max(0, (p - wait) / (0.95 - wait)));
        const shows = p >= wait && flown < 1;
        const motion: Motion = { ...(fallen ? { fallen } : {}), ...this.motions.get(by) };
        const places = shows ? spots.map((_, i) => mouthsAt(rig, mouths, poseOf(rig.gait, motion, figureOffset(i)))) : [];
        const shift = this.shifts.get(by);
        const middle = new Vector3(from.x + 0.5 + (shift?.x ?? 0), this.floor(from) + (shift?.y ?? 0), from.y + 0.5 + (shift?.z ?? 0));
        for (const { figure, mouth, spot, end, body } of jets) {
          const at = places[figure]?.[mouth];
          body.visible = at !== undefined;
          if (!at) continue;
          at.multiplyScalar(scale).add(new Vector3(spot.x, raise, spot.z)).applyAxisAngle(UP, facing).add(middle);
          const way = end.clone().sub(at);
          stretchJet(kind, body, at, at.clone().add(way.setLength(Math.max(REACH, way.length()))), flown, wide);
        }
      },
      () => this.effects.remove(...jets.map((j) => j.body)),
      stretch,
    );
    return true;
  }

  private number(cell: Cell, text: string, wait = 0): void {
    const look = new SpriteMaterial({ map: wordTexture(text), depthTest: false, fog: false });
    const sprite = new Sprite(look);
    sprite.renderOrder = 13;
    sprite.userData.size = 1.7;
    this.effects.add(sprite);
    const floor = this.floor(cell);
    this.scheduler.play(
      AnimKind.Damage,
      (all) => {
        const p = afterWait(all, wait);
        sprite.visible = all >= 1 || p > 0 || wait === 0;
        sprite.position.set(cell.x + 0.5, floor + 0.9 + p * 0.7, cell.y + 0.5);
        look.opacity = 1 - p * p;
      },
      () => {
        this.effects.remove(sprite);
        look.map?.dispose();
        look.dispose();
      },
      1 + wait / ANIM_MS[AnimKind.Damage],
    );
  }

  // ---- Frames ----

  private ask(): void {
    if (this.frame === 0) this.frame = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number): void => {
    this.frame = 0;
    if (this.running) {
      const dt = Math.max(0, now - this.last);
      this.last = now;
      this.scheduler.tick(dt);
    }
    const g = this.glide;
    if (g) {
      const t = Math.min(1, Math.max(0, now - g.start) / 450);
      const s = t * t * (3 - 2 * t);
      this.look.lerpVectors(g.fromLook, g.look, s);
      this.distance = g.fromDistance + (g.distance - g.fromDistance) * s;
      if (t >= 1) this.glide = undefined;
    }
    this.paint();
    if (this.running || this.glide) this.ask();
  };

  private paint(): void {
    if (!this.view || this.width === 0) return;
    this.aim(this.camera, this.look, this.distance);
    const fog = this.scene.fog as Fog;
    fog.near = this.distance + 9;
    fog.far = this.distance + 34;
    // Badges, icons and numbers keep their size on the screen.
    const unit = (this.distance * 2 * Math.tan((FOV * Math.PI) / 360)) / this.height;
    this.placeBadges();
    for (const group of [this.hoverMarks, this.effects]) for (const m of group.children) if (m instanceof Sprite) m.scale.setScalar(unit * 28 * ((m.userData.size as number | undefined) ?? 1));
    this.gl.render(this.scene, this.camera);
  }

  /** Puts every badge where it covers no figures. While stacks move or fight, each keeps its place at its stack. */
  private placeBadges(): void {
    const [cell, flat] = [this.height / (2 * this.distance * Math.tan((FOV * Math.PI) / 360)), Math.sin(this.pitch)];
    let key = `${this.distance},${this.azimuth},${this.pitch},${this.look.x},${this.look.z},${this.width},${this.height}`;
    for (const [unit, s] of this.stacks) key += `,${unit},${s.key},${s.at.x},${s.at.y}`;
    if (key === this.badgeKey || (this.badgeKey !== "" && this.shifts.size > 0)) return;
    this.badgeKey = key;
    const screen = (v: Vector3): Seat => {
      v.project(this.camera);
      return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height };
    };
    const all = [...this.stacks].map(([unit, s]) => {
      const base = new Vector3(s.at.x + 0.5, this.floor(s.at), s.at.y + 0.5);
      const turn = this.facing.get(unit) ?? 0;
      const at = screen(base.clone());
      const points = s.outline.map((v) => screen(v.clone().applyAxisAngle(UP, turn).add(base)));
      return { s, base, at, points };
    });
    const figures = all.flatMap((a) => a.points);
    const taken: Seat[] = [];
    const [right, up] = [new Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0), new Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1)];
    for (const { s, base, at, points } of all) {
      // A stack near the camera is larger than one far away; its badge a little too.
      const near = cell * (this.distance / this.camera.position.distanceTo(base));
      const size = badgeSize(near);
      const plateH = size * 1.6;
      const plateW = plateH * (BADGE_WIDTH / BADGE_HEIGHT);
      const places = seats(near, flat, Math.max(0, ...points.map((p) => at.y - p.y)), plateH);
      const seat = places[pickSeat(at, places, plateH, figures, taken)]!;
      taken.push({ x: at.x + seat.x, y: at.y + seat.y });
      s.badge.scale.set(plateW / near, plateH / near, 1);
      s.badge.position.copy(right).multiplyScalar(seat.x / near).addScaledVector(up, -seat.y / near);
    }
  }
}

/** The place of figure `i` in its stack's step (`poseOf`). */
const figureOffset = (i: number): number => ((i * 3) % 8) / 8;

/** Breath rolls out from `a` towards `b` and ends; lightning is there at once and flickers. `flown` runs from 0 to 1. */
function stretchJet(kind: ShotKind, body: Group, a: Vector3, b: Vector3, flown: number, size: number): void {
  const long = kind === "breath" ? Math.min(1, flown * 2.2) : 1;
  const wide = (kind === "breath" ? 0.7 + flown * 0.6 : 1) * size;
  body.position.copy(a);
  body.lookAt(b);
  if (kind === "lightning") {
    body.visible &&= Math.floor(flown * 9) % 3 !== 2;
    body.rotateZ(Math.floor(flown * 9) * 2.1);
  }
  body.scale.set(wide, wide, Math.max(0.05, a.distanceTo(b) * long));
}

/** Some points spread over a model. */
function outlineOf(geometry: ModelGeometry, count: number): Vector3[] {
  const position = geometry.lit.getAttribute("position");
  return Array.from({ length: count }, (_, i) => new Vector3().fromBufferAttribute(position, Math.floor(((i + 0.5) / count) * position.count)));
}
const isGate = (field: BattleView["field"], cell: Cell): boolean => (field.gates?.[cell.y * field.width + cell.x] ?? 0) !== 0;

/** The progress of damage that starts `wait` milliseconds into its animation. */
const afterWait = (p: number, wait: number, stretch = 1): number => {
  const share = wait / (wait + ANIM_MS[AnimKind.Damage] * stretch);
  return Math.max(0, (p - share) / (1 - share));
};
const healthOf = (c: CombatantView): number => Math.max(0, c.figures * Math.max(1, c.hits) - c.wounds);
const cellKey = (c: Cell): string => `${c.x},${c.y}`;
const clear = (group: Group): void => void group.remove(...([...group.children] as Object3D[]));
function outside(p: Vector3, camera: Camera, edge: number): boolean {
  const q = p.clone().project(camera);
  return Math.abs(q.x) > edge || Math.abs(q.y) > edge;
}

/** The ground of the field: grain on the colours, and the lines between the cells. */
function fieldMaterial(width: number, height: number): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uField = { value: new Vector2(width, height) };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vCell;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvCell = position.xz;");
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec2 vCell; uniform vec2 uField;
float hashB(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noiseB(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hashB(i), hashB(i+vec2(1.,0.)), f.x), mix(hashB(i+vec2(0.,1.)), hashB(i+vec2(1.,1.)), f.x), f.y); }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
diffuseColor.rgb *= .72 + noiseB(vCell * 22. + 90.) * .2 + noiseB(vCell * 5. + 40.) * .2 + noiseB(vCell * .7 + 20.) * .16;
vec2 near = abs(fract(vCell - .5) - .5) / max(fwidth(vCell), vec2(1e-4));
float line = 1. - smoothstep(.4, 1.5, min(near.x, near.y));
vec2 rim = min(vCell, uField - vCell);
float on = step(-.02, min(rim.x, rim.y));
diffuseColor.rgb *= 1. - line * on * .3;
diffuseColor.rgb *= mix(.8, 1., on);`,
      );
  };
  m.customProgramCacheKey = () => "mysteries-battlefield";
  return m;
}

// ---- Small pictures ----

function drawn(size: number, draw: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d")!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function disc(g: CanvasRenderingContext2D, middle: number, radius: number, fill: string, edge: string): void {
  g.beginPath();
  g.arc(middle, middle, radius, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = radius * 0.16;
  g.strokeStyle = edge;
  g.stroke();
}

/** What a click does, as a picture and not by colour alone: a boot's arrow, a sword, a bow, a cross, a broken wall, or an arcane star. */
function hoverIcon(kind: Hover, cast?: "friendly" | "enemy"): CanvasTexture {
  return drawn(96, (g) => {
    const ink =
      kind === Hover.Invalid
        ? "#ff5b5b"
        : kind === Hover.Move
          ? "#9be39b"
          : kind === Hover.Cast
            ? cast === "friendly"
              ? "#38d9a9"
              : "#ffb74d"
            : "#ffd166";
    disc(g, 48, 42, "#15181fe6", ink);
    g.strokeStyle = g.fillStyle = ink;
    g.lineWidth = 7;
    g.lineCap = g.lineJoin = "round";
    const line = (...p: number[]): void => {
      g.beginPath();
      for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!);
      g.stroke();
    };
    switch (kind) {
      case Hover.Move:
        line(26, 48, 68, 48);
        line(52, 32, 69, 48, 52, 64);
        break;
      case Hover.Melee:
        line(32, 64, 68, 28);
        line(30, 48, 48, 66);
        break;
      case Hover.Ranged:
        g.beginPath();
        g.arc(38, 48, 26, -Math.PI / 2.2, Math.PI / 2.2);
        g.stroke();
        line(24, 48, 74, 48);
        break;
      case Hover.Invalid:
        line(33, 33, 63, 63);
        line(63, 33, 33, 63);
        break;
      case Hover.Breach:
        line(24, 66, 24, 38, 40, 38);
        line(72, 66, 72, 38, 58, 38);
        line(48, 28, 44, 44, 53, 52, 47, 68);
        break;
      case Hover.Cast:
        g.beginPath();
        g.arc(48, 48, 22, 0, Math.PI * 2);
        g.stroke();
        line(48, 20, 48, 76);
        line(20, 48, 76, 48);
        break;
    }
  });
}

function wordTexture(text: string): CanvasTexture {
  return drawn(128, (g) => {
    g.font = "bold 62px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineWidth = 12;
    g.lineJoin = "round";
    g.strokeStyle = "#140808";
    g.strokeText(text, 64, 64);
    g.fillStyle = "#ff6a5b";
    g.fillText(text, 64, 64);
  });
}
