// The scene behind the main menu (docs/ui-visual-guide.md §2): two worlds hang over each other, and where the towers of their
// wizards meet, magic breaks through. It uses the game's own models, materials and motions and knows nothing of the
// menu: the page gives it a host, the place of the title, and tells it when to stop.
import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  DynamicDrawUsage,
  Group,
  HemisphereLight,
  InstancedBufferAttribute,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  type BufferGeometry,
  CylinderGeometry,
  Quaternion,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { wantsHigh } from "../map3d/detail-choice";
import { stormDrake } from "../map3d/figures/storm-drake";
import type { ModelGeometry } from "../map3d/kit";
import { figureMaterials, modelMaterials } from "../map3d/materials";
import { type Gait, poseMatrices, PoseTable, type Rig } from "../map3d/rig";
import { type Air, airy, beamMaterial, breathArcsMaterial, breathPlumeGeometry, breathPlumeMaterial, breathSparksMaterial, cloudGeometry, cloudSheet, flashes, flashMaterial, flutter, glowMaterial, LEVEL, motes, motesMaterial, noiseTexture, shadeMaterial, skyDome, staffMotesMaterial } from "./air";
import { dragonFire, flyerFlight } from "./flight";
import type { Lettering } from "./letters";
import { ModelLoader } from "./model-loader";
import { about } from "./supple";
import { titleGeometry, titleMaterial } from "./title3d";
import type { TitleModel } from "./title-models";
import { places } from "./world";

export interface StartSceneOptions {
  /** The lettering, and where the page keeps it: its box in CSS pixels from the top left of the host. */
  title?: { letters: Lettering; box(): { left: number; top: number; width: number; height: number } | undefined };
  /** On an upright screen: from the end of the title to the start of the menu. The towers meet in the middle of it. */
  gap?(): { top: number; bottom: number } | undefined;
  /** One picture that does not move, for a visitor who asked for less motion. */
  still?: boolean;
  /** Start low in the clouds with the title hidden, ready for `arrive()`. */
  wait?: boolean;
  /** The browser took the canvas away; the page shows its picture instead. */
  onLost?(): void;
}

export interface StartSceneStats {
  frames: number;
  /** Mean time between the last frames, in ms. */
  frameMs: number;
  pixelRatio: number;
  renderer: string;
  moving: boolean;
  triangles: number;
  calls: number;
}

const FOV = 36;
const AWAY = 25;
/** The towers are this high; their tips end this far from the middle. */
const [TALL, TIP] = [4.9, 0.85];
const FOOT = -(TIP + TALL);
const ARRIVE = 4.2;
const MAX_RATIO = 1.5;
/** The moment the scene begins at, in seconds: both dragons are in sight. The backdrop pictures show the same one. */
const BEGIN = 14.4;
const smooth = (t: number): number => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const settle = smooth;
/** Lets the page breathe between two steps of building the scene. */
const pause = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

const Z_AXIS = new Vector3(0, 0, 1);
const AIM = new Vector3();
const WIZARD_PLACE = new Vector3();

interface FlyerFire {
  group: Group;
  uFire: { value: number };
  uPhase: { value: number };
  glow: Mesh;
  lamp: PointLight;
  head: number;
  mouth: Vector3;
  dir: Vector3;
}

interface Flyer {
  mesh: Group;
  rig: Rig;
  row: number;
  side: 1 | -1;
  phase: number;
  gait: Gait;
  fire: FlyerFire;
}

/** How the red one flies; the blue one brings its own. */
const GREAT_GAIT: Gait = { walk: "fly", strike: "bite" };
/** Which way the sails of the village's mill look, as it stands in the model. */
const MILL_TURN = -0.35;
/** Which way the wizard turns from +z so he looks towards the towers on the left. */
const WIZARD_TURN = Math.PI + 0.3;

export class StartScene {
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.5, 400);
  private readonly front = new Scene();
  private readonly frontCamera = new PerspectiveCamera(20, 1, 1, 10_000);
  private readonly air: Air = { uTime: { value: 0 }, uNoise: { value: noiseTexture() }, uPower: { value: 1 } };
  private readonly dot = { value: 1 };
  private readonly side = { value: new Vector3() };
  private readonly poses = new PoseTable(4);
  private readonly still = airyAll(figureMaterials());
  private readonly posed = airyAll(figureMaterials(this.poses.uniform));
  private readonly plain = modelMaterials();
  /** The wizard stands in the shade of the picture's edge. */
  private readonly shaded = airyAll(figureMaterials());
  private readonly spark = new PointLight(0xe6d4ff, 60, 26, 1.35);
  private readonly staff = new Group();
  private staffLamp: PointLight | undefined;
  private staffHalo: Mesh | undefined;
  private readonly wizard = new Group();
  private readonly rings: Group[] = [];
  private readonly flyers: Flyer[] = [];
  private mill: { rig: Rig; row: number } | undefined;
  private readonly models: ModelLoader;
  private readonly lunarius = new Group();
  private readonly owned = new Set<{ dispose(): void }>();
  private readonly title: { mesh: Mesh; lean: Vector2; seen: { value: number } } | undefined;
  private readonly pointer = new Vector2();
  private readonly eased = new Vector2();
  private readonly observer: ResizeObserver;
  private readonly moving: boolean;
  private readonly name: string;
  private width = 1;
  private height = 1;
  private ratio: number;
  private frame = 0;
  private last = 0;
  private clock = BEGIN;
  private arrived = 1;
  private frames = 0;
  private mean = 0;
  private slow = 0;
  private waiting = false;
  private paused = false;
  private ready = false;
  private gone = false;
  private fireSeed: number;

  private constructor(private readonly gl: WebGLRenderer, private readonly host: HTMLElement, private readonly options: StartSceneOptions) {
    const info = gl.getContext().getExtension("WEBGL_debug_renderer_info");
    this.name = info ? String(gl.getContext().getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    // As on the map: nothing moves with reduced motion. A software renderer never gets here (`probe.ts`).
    this.moving = options.still !== true;
    this.fireSeed = this.moving ? Math.random() * 1000 + 1 : 0;
    this.ratio = Math.min(MAX_RATIO, window.devicePixelRatio || 1);
    this.models = new ModelLoader(wantsHigh(gl.getContext()));
    gl.toneMapping = ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.05;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = PCFShadowMap;
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    gl.autoClear = false;
    gl.info.autoReset = false;
    flutter(this.still.glow, this.air);
    flutter(this.posed.glow, this.air);
    if (options.title) {
      const [lean, seen] = [new Vector2(), { value: 0 }];
      const material = titleMaterial({ uTime: this.air.uTime, uPower: this.air.uPower, uSeen: seen, uLean: { value: lean }, uTall: { value: options.title.letters.height } });
      this.title = { mesh: new Mesh(this.own(titleGeometry(options.title.letters)), this.own(material)), lean, seen };
      this.front.add(this.title.mesh);
    }
    this.observer = new ResizeObserver(() => this.resize());
  }

  /**
   * Builds the scene in `host` a little at a time, so that the menu answers all the while. Throws without WebGL 2; ends with
   * undefined when `signal` stops it.
   */
  static async create(host: HTMLElement, options: StartSceneOptions, signal: AbortSignal): Promise<StartScene | undefined> {
    const s = new StartScene(new WebGLRenderer({ antialias: true, powerPreference: "high-performance" }), host, options);
    const canvas = s.gl.domElement;
    canvas.addEventListener("webglcontextlost", s.onLost);
    try {
      for (const step of [s.buildAir, s.buildSolarius, s.buildLand, s.buildLunarius, s.buildFlyers, s.buildWizard, s.buildMagic]) {
        await pause();
        if (signal.aborted || s.gone) break;
        await step.call(s);
      }
      if (!signal.aborted && !s.gone) {
        s.resize();
        await s.gl.compileAsync(s.scene, s.camera);
      }
    } catch (err) {
      s.destroy();
      throw err;
    }
    if (signal.aborted || s.gone) {
      s.destroy();
      return undefined;
    }
    host.appendChild(canvas);
    s.observer.observe(host);
    if (s.moving) window.addEventListener("pointermove", s.onPointer, { passive: true });
    document.addEventListener("visibilitychange", s.onVisible);
    s.ready = true;
    if (options.wait) s.wait();
    s.place();
    s.paint();
    s.ask();
    return s;
  }

  // ---- What the page calls ----

  /** Holds the camera low in the clouds, where `arrive` sets out from: the intro plays over that view. */
  wait(): void {
    if (!this.moving) return;
    this.waiting = true;
    this.arrived = 0;
  }

  /** The camera rises out of the clouds to its place. */
  arrive(): void {
    this.waiting = false;
    this.ask();
  }

  /** Holds the picture as it is, while the page is busy with something else. */
  pause(on: boolean): void {
    this.paused = on;
    if (!on) this.ask();
  }

  stats(): StartSceneStats {
    return { frames: this.frames, frameMs: this.mean, pixelRatio: this.ratio, renderer: this.name, moving: this.moving && this.arrived >= 1, triangles: this.gl.info.render.triangles, calls: this.gl.info.render.calls };
  }

  /** Shows one moment of the animation, for a script that takes pictures: `at` in seconds, `title` off for the backdrop. */
  hold(at = BEGIN, title = true): void {
    this.paused = true;
    this.clock = at;
    this.arrived = 1;
    this.fireSeed = 0;
    this.front.visible = title;
    this.place();
    this.paint();
  }

  /** Stops everything and gives the canvas and its memory back. */
  destroy(): void {
    if (this.gone) return;
    this.gone = true;
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    window.removeEventListener("pointermove", this.onPointer);
    document.removeEventListener("visibilitychange", this.onVisible);
    const canvas = this.gl.domElement;
    canvas.removeEventListener("webglcontextlost", this.onLost);
    this.scene.traverse((o) => { if (o instanceof InstancedMesh) o.dispose(); });
    this.models.close();
    for (const o of this.owned) o.dispose();
    for (const m of [...Object.values(this.still), ...Object.values(this.posed), ...Object.values(this.shaded), ...Object.values(this.plain)]) (m as Material).dispose();
    this.air.uNoise.value.dispose();
    this.poses.dispose();
    this.sun?.shadow.dispose();
    this.gl.dispose();
    // A browser keeps only a few contexts; the game's canvas must not wait until this one is collected.
    this.gl.forceContextLoss();
    canvas.remove();
  }

  // ---- Building ----

  private sun: DirectionalLight | undefined;

  private own<T extends { dispose(): void }>(o: T): T {
    this.owned.add(o);
    return o;
  }

  private mesh(g: BufferGeometry, m: Material, to: { add(o: Mesh): unknown } = this.scene, shadow = false): Mesh {
    const mesh = new Mesh(this.own(g), m);
    mesh.castShadow = mesh.receiveShadow = shadow;
    to.add(mesh);
    return mesh;
  }

  /** A model from the workers. The loader frees it. */
  private async load(name: TitleModel): Promise<ModelGeometry> {
    const m = await this.models.get(name);
    // Only a scene that is over gets none; `create` ends quietly then.
    if (!m) throw new Error("the start screen was left");
    return m;
  }

  /** Rock, and the peaks far away. */
  private async land(name: TitleModel, to: Group | Scene, at: readonly [x: number, y: number, z: number], shadow = false): Promise<Mesh> {
    const mesh = this.mesh((await this.load(name)).lit, this.still.lit, to, shadow);
    mesh.position.set(...at);
    return mesh;
  }

  /** A model with moving parts: its row in the table of poses says how they stand. */
  private jointed(m: ModelGeometry, to: Group, shadow = false): { rig: Rig; row: number } {
    const row = this.poses.take(m.rig!);
    for (const [g, material] of [[m.lit, this.posed.lit], [m.glow, this.posed.glow]] as const) {
      if (!g) continue;
      const mesh = new InstancedMesh(this.own(g), material, 1);
      mesh.setMatrixAt(0, new Matrix4());
      mesh.instanceColor = new InstancedBufferAttribute(new Float32Array([row, 1, 0]), 3).setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.receiveShadow = shadow;
      to.add(mesh);
    }
    return { rig: m.rig!, row };
  }

  /** A model of the game, standing still. */
  private model(m: ModelGeometry, to: Group | Scene, at: { x?: number; y?: number; z?: number; turn?: number; size: number }, shadow = false, looks = this.still): Group {
    const g = new Group();
    g.position.set(at.x ?? 0, at.y ?? 0, at.z ?? 0);
    g.rotation.y = at.turn ?? 0;
    g.scale.setScalar(at.size);
    this.mesh(m.lit, looks.lit, g, shadow);
    if (m.glow) this.mesh(m.glow, looks.glow, g);
    to.add(g);
    return g;
  }

  private buildAir(): void {
    const dome = skyDome(this.air);
    this.mesh(dome.geometry, this.own(dome.material)).renderOrder = -10;
    // Low sun behind the towers, the blue of the evening from in front, and the magic between them.
    const sun = new DirectionalLight(0xffb27a, 3.6);
    sun.position.set(9, 5, -4.5);
    sun.target.position.set(0, -4, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0009;
    sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 7, bottom: -9, near: 1, far: 28 });
    this.sun = sun;
    const evening = new DirectionalLight(0xb0a4e4, 0.6);
    evening.position.set(-6, 2, 9);
    this.scene.add(sun, sun.target, evening, new HemisphereLight(0x8a86e8, 0xd07a78, 1.15), this.spark);
    const geometry = this.own(cloudGeometry());
    for (const night of [false, true])
      for (let i = 0; i < 5; i++) {
        const sheet = new Mesh(geometry, this.own(cloudSheet(this.air, i, 5, night)));
        sheet.position.y = (night ? 1 : -1) * (LEVEL + 0.9 - i * 0.42);
        // From the far end to the near one: the sheets nearest to the middle are drawn last.
        sheet.renderOrder = 1 + i;
        this.scene.add(sheet);
      }
  }

  private async buildSolarius(): Promise<void> {
    await this.land("towerRock", this.scene, [0, FOOT, 0], true);
    this.model(await this.load("solariusTower"), this.scene, { y: FOOT - 0.02, size: TALL }, true);
    const put = (g: BufferGeometry, all: { x: number; y: number; z: number; turn: number; size: number }[]): void => {
      const mesh = new InstancedMesh(this.own(g), airyOnce(this.plain.lit), all.length);
      const [q, up] = [new Quaternion(), new Vector3(0, 1, 0)];
      all.forEach(({ x, y, z, turn, size }, i) => mesh.setMatrixAt(i, new Matrix4().compose(new Vector3(x, y, z), q.setFromAxisAngle(up, turn), new Vector3(size, size, size))));
      mesh.castShadow = mesh.receiveShadow = true;
      this.scene.add(mesh);
    };
    const near = places(30, 1.25, 2.35, 11).map((p) => ({ ...p, y: FOOT - 0.12, size: p.size * 1.15 }));
    // A second crag with the castle, further back, in the gap between the tower and the wizard.
    const [tx, ty, tz] = [5.7, -6.5, -9];
    await this.land("castleRock", this.scene, [tx, ty, tz]);
    this.model(await this.load("castle"), this.scene, { x: tx, y: ty, z: tz, size: 4.1, turn: 0.4 });
    const [vx, vy, vz] = [-6.6, -7.6, -5];
    await this.land("villageRock", this.scene, [vx, vy, vz]);
    const village = new Group();
    village.position.set(vx, vy + 0.02, vz);
    village.rotation.y = -0.3;
    village.scale.setScalar(2.6);
    this.mill = this.jointed(await this.load("village"), village);
    this.scene.add(village);
    const far = [...places(16, 2.3, 3, 21).map((p) => ({ ...p, x: p.x + tx, y: ty - 0.1, z: p.z + tz })), ...places(14, 1.35, 1.8, 31).map((p) => ({ ...p, x: p.x + vx, y: vy - 0.1, z: p.z + vz }))];
    const all = [...near, ...far];
    put((await this.load("pine")).lit, all.filter((_, i) => i % 3 !== 0));
    put((await this.load("broadleaf")).lit, all.filter((_, i) => i % 3 === 0));
  }

  private async buildLand(): Promise<void> {
    await this.land("peaks", this.scene, [0, -LEVEL - 0.6, 0]);
  }

  private async buildLunarius(): Promise<void> {
    // The other world is built standing up and then turned over; left and right change places, front stays front.
    const w = this.lunarius;
    w.rotation.z = Math.PI;
    this.scene.add(w);
    await this.land("darkTowerRock", w, [0, FOOT, 0]);
    this.model(await this.load("lunariusTower"), w, { y: FOOT - 0.02, size: TALL, turn: 0.5 });
    const grove = [await this.load("blueCrystals"), await this.load("violetCrystals")];
    const spots = [...places(9, 1.3, 2.1, 41).map((p) => ({ ...p, y: FOOT })), { x: -7.2, z: -8, y: -6.6, size: 3.4, turn: 0 }, { x: -5.6, z: -6.8, y: -6.7, size: 2.3, turn: 1 }, { x: -8.4, z: -6.4, y: -6.7, size: 1.9, turn: 2 }, { x: 7.4, z: -7, y: -7.2, size: 2.8, turn: 1 }];
    spots.forEach(({ x, y, z, size, turn }, i) => this.model(grove[i % 2]!, w, { x, y, z, size: size * 1.25, turn }));
    await this.land("darkLeftRock", w, [-7, -6.6, -7.6]);
    await this.land("darkRightRock", w, [7.4, -7.2, -7]);
    await this.land("darkPeaks", w, [0, -LEVEL - 0.6, 0]);
  }

  private async buildFlyers(): Promise<void> {
    const plumeGeo = this.own(breathPlumeGeometry(72));
    const sparksGeo = this.own(motes(48));
    const arcsGeo = this.own(flashes([new Vector3(0.06, 0.04, 2.3), new Vector3(-0.08, -0.03, 2.2), new Vector3(0.02, -0.09, 2.1), new Vector3(-0.04, 0.08, 2.4)], 20));
    for (const [name, gait, side, size, phase] of [["red", GREAT_GAIT, -1, 1.75, 0.6], ["blue", stormDrake.gait, 1, 1.7, 3.5]] as const) {
      const [out, body] = [new Group(), new Group()];
      const moving = this.jointed(await this.load(name), body);
      body.scale.setScalar(size);
      body.position.y = -0.55 * size;
      const blue = name === "blue";
      const [uFire, uPhase] = [{ value: 0 }, { value: 0 }];
      const plume = new Mesh(plumeGeo, this.own(breathPlumeMaterial(this.air, blue, uFire, uPhase, size)));
      plume.renderOrder = 21;
      plume.frustumCulled = false;
      const sparks = new Points(sparksGeo, this.own(breathSparksMaterial(this.air, this.dot, blue, uFire, uPhase)));
      sparks.renderOrder = 22;
      sparks.frustumCulled = false;
      const glow = this.glow(blue ? 0xf0fcff : 0xfff8d8, blue ? 0x48c8ff : 0xff7818, 0.9, 0.6);
      const lamp = new PointLight(blue ? 0x58c8ff : 0xff7a20, 0, 8, 1.5);
      lamp.position.set(0, 0, 0.4);
      const fireGroup = new Group();
      fireGroup.visible = false;
      fireGroup.add(plume, sparks, glow, lamp);
      if (blue) {
        const arcs = new Mesh(arcsGeo, this.own(breathArcsMaterial(this.air, uFire, uPhase)));
        arcs.renderOrder = 23;
        arcs.frustumCulled = false;
        fireGroup.add(arcs);
      }
      body.add(fireGroup);
      out.add(body);
      this.scene.add(out);
      const head = moving.rig.joints.findIndex((j) => j.name === "head");
      const mouth = blue ? new Vector3(0, 1.0, 0.61) : new Vector3(0, 1.0, 0.53);
      const dir = (blue ? new Vector3(0, -0.12, 0.993) : new Vector3(0, -0.199, 0.98)).normalize();
      this.flyers.push({ mesh: out, ...moving, side, phase, gait, fire: { group: fireGroup, uFire, uPhase, glow, lamp, head, mouth, dir } });
    }
  }

  private async buildWizard(): Promise<void> {
    const m = await this.load("wizard");
    const w = this.wizard;
    (await this.land("ledge", w, [0, 0, 0])).scale.set(1.5, 1, 0.9);
    this.model(m, w, { y: -0.05, z: -0.1, size: 1.6, turn: WIZARD_TURN }, false, this.shaded);
    this.shaded.lit.color.set(0xb8a69c);
    const light = this.glow(0xffffff, 0xb060ff, 0.9, 0.95);
    // The light hangs where the staff shines: the highest of the glowing parts.
    const [at, p] = [new Vector3(), new Vector3()];
    const shining = m.glow!.getAttribute("position");
    m.glow!.computeBoundingBox();
    let n = 0;
    for (let i = 0; i < shining.count; i++) if (p.fromBufferAttribute(shining, i).y > m.glow!.boundingBox!.max.y - 0.09) { at.add(p); n++; }
    at.divideScalar(n);
    at.multiplyScalar(1.6).applyAxisAngle(new Vector3(0, 1, 0), WIZARD_TURN);
    light.position.set(at.x, at.y - 0.05, at.z - 0.1);
    const halo = this.glow(0xe8c0ff, 0x8040e8, 0.42, 1.35, true);
    halo.position.copy(light.position);
    const staffSparks = new Points(this.own(motes(36)), this.own(staffMotesMaterial(this.air, this.dot)));
    staffSparks.position.copy(light.position);
    staffSparks.frustumCulled = false;
    staffSparks.renderOrder = 21;
    this.staff.add(light, halo, staffSparks);
    const lamp = new PointLight(0xb878ff, 3.4, 5, 1.5);
    lamp.position.copy(light.position).add(new Vector3(0, 0.05, 0.22));
    this.staff.add(lamp);
    this.staffLamp = lamp;
    this.staffHalo = halo;
    w.add(this.staff);
    this.scene.add(w);
  }

  private glow(inner: number, outer: number, strength: number, size: number, rays = false): Mesh {
    const mesh = new Mesh(this.own(new PlaneGeometry(1, 1)), this.own(glowMaterial(this.air, inner, outer, strength, rays)));
    mesh.scale.setScalar(size);
    mesh.renderOrder = 20;
    mesh.frustumCulled = false;
    return mesh;
  }

  private async buildMagic(): Promise<void> {
    this.scene.add(this.glow(0xffffff, 0x9a48ff, 0.34, 2.6), this.glow(0xe8c0ff, 0x7a48e0, 0.2, 9), this.glow(0xffe8ff, 0x8a58ff, 0.5, 14, true));
    const beam = this.mesh(new CylinderGeometry(0.075, 0.075, TIP * 2 + 1.2, 14, 1, true), this.own(beamMaterial(this.air)));
    beam.renderOrder = 21;
    // Rings of gold and silver turn round the point, as in a wizard's model of the heavens.
    for (const [name, tilt, turn] of [["innerRing", 0.35, 0.3], ["middleRing", -0.5, 1.4], ["outerRing", 0.18, 2.6]] as const) {
      const m = await this.load(name);
      const g = new Group();
      g.rotation.set(tilt, turn, tilt * 0.6, "XZY");
      const inner = new Group();
      this.mesh(m.lit, this.still.lit, inner);
      if (m.glow) this.mesh(m.glow, this.still.glow, inner);
      g.add(inner);
      this.rings.push(inner);
      this.scene.add(g);
    }
    const ends = [1, -1].flatMap((s) => [0, 1, 2, 3].map((i) => { const a = Math.PI / 4 + (i * Math.PI) / 2; return new Vector3(Math.cos(a) * 0.5, s * (TIP + 0.92), Math.sin(a) * 0.5); }));
    const flash = this.mesh(flashes(ends), this.own(flashMaterial(this.air)));
    flash.frustumCulled = false;
    flash.renderOrder = 22;
    const sparks = new Points(this.own(motes(420)), this.own(motesMaterial(this.air, this.dot)));
    sparks.frustumCulled = false;
    sparks.renderOrder = 23;
    this.scene.add(sparks);
    const shade = this.mesh(new PlaneGeometry(1, 1), this.own(shadeMaterial(this.side)));
    shade.frustumCulled = false;
    shade.renderOrder = 50;
  }

  // ---- Moving ----

  private readonly onLost = (event: Event): void => {
    event.preventDefault();
    if (this.gone) return;
    this.destroy();
    this.options.onLost?.();
  };

  private readonly onPointer = (event: PointerEvent): void => {
    if (event.pointerType === "touch") return;
    this.pointer.set((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1);
  };

  private readonly onVisible = (): void => this.ask();

  private ask(): void {
    if (this.frame !== 0 || this.gone || !this.moving || this.paused || document.hidden) return;
    this.last = 0;
    this.frame = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number): void => {
    this.frame = 0;
    if (this.gone || this.paused || document.hidden) return;
    const real = this.last === 0 ? 16 : now - this.last;
    this.last = now;
    const dt = Math.min(0.05, real / 1000);
    this.clock += dt;
    if (!this.waiting) this.arrived = Math.min(1, this.arrived + dt / ARRIVE);
    this.eased.lerp(this.pointer, 1 - Math.exp(-dt * 2.6));
    this.mean = this.mean === 0 ? real : this.mean * 0.96 + real * 0.04;
    this.keepUp(real);
    this.place();
    this.paint();
    this.frame = requestAnimationFrame(this.tick);
  };

  /** Too slow for too long: fewer pixels, step by step. */
  private keepUp(real: number): void {
    this.slow = real > 21 && real < 200 ? this.slow + 1 : Math.max(0, this.slow - 2);
    if (this.slow < 45 || this.ratio <= 0.6) return;
    this.slow = 0;
    this.ratio = Math.max(0.6, this.ratio * 0.8);
    this.resize();
  }

  private resize(): void {
    const { clientWidth, clientHeight } = this.host;
    if (this.gone || clientWidth === 0 || clientHeight === 0) return;
    if (clientWidth === this.width && clientHeight === this.height && this.gl.getPixelRatio() === this.ratio) return;
    [this.width, this.height] = [clientWidth, clientHeight];
    this.gl.setPixelRatio(this.ratio);
    this.gl.setSize(clientWidth, clientHeight, false);
    this.dot.value = (clientHeight * this.ratio) / (2 * Math.tan((FOV * Math.PI) / 360));
    this.frontCamera.aspect = clientWidth / clientHeight;
    this.frontCamera.position.z = clientHeight / 2 / Math.tan((this.frontCamera.fov * Math.PI) / 360);
    this.frontCamera.near = this.frontCamera.position.z / 4;
    this.frontCamera.far = this.frontCamera.position.z * 2;
    this.frontCamera.updateProjectionMatrix();
    if (this.ready && (!this.moving || this.paused)) {
      this.place();
      this.paint();
    }
  }

  /** Puts everything where it is at this moment. */
  private place(): void {
    const t = this.clock;
    this.air.uTime.value = t + 40;
    const wide = this.width / this.height;
    const tall = wide < 1;
    const come = settle(this.arrived);
    // Where the towers stand in the picture: beside the menu, or above it on a phone.
    const gap = tall ? this.options.gap?.() : undefined;
    const middle = gap && gap.bottom > gap.top ? (gap.top + gap.bottom) / 2 / this.height : 0.4;
    const [cx, cy] = tall ? [0.5, Math.min(0.5, Math.max(0.28, middle))] : [Math.min(0.68, 0.5 + 0.17 * Math.min(1, wide / 1.5)), 0.5];
    const away = AWAY * (tall ? 1.24 : 1 + Math.max(0, 1.5 - wide) * 0.12);
    const sway = this.moving ? 1 : 0;
    const a = (Math.sin(t * 0.07) * 0.075 + this.eased.x * 0.035) * sway - (1 - come) * 0.5;
    const up = -0.5 + (Math.sin(t * 0.052 + 1) * 0.28 - this.eased.y * 0.3) * sway - (1 - come) * 5.4;
    const d = away + (1 - come) * 9;
    this.camera.aspect = wide;
    this.camera.position.set(Math.sin(a) * d, up, Math.cos(a) * d);
    this.camera.lookAt(0, up * 0.12 - (1 - come) * 1.2, 0);
    this.camera.setViewOffset(this.width, this.height, this.width * (0.5 - cx), this.height * (0.5 - cy), this.width, this.height);
    this.side.value.set(tall ? 0.5 : 0.2, tall ? 0.6 : 0.34, tall ? 1 : 0);

    // The wizard stands on a ledge at the lower right corner, near the camera.
    this.wizard.visible = !tall;
    const near = 8.2;
    const half = Math.tan((FOV * Math.PI) / 360) * near;
    WIZARD_PLACE.set((2 * half * wide) * (1 - cx) - 1.35, -half - 0.05 + 0.5, -near);
    this.camera.updateMatrixWorld();
    this.wizard.position.copy(WIZARD_PLACE.applyQuaternion(this.camera.quaternion).add(this.camera.position));
    this.wizard.rotation.y = a;

    const power = 1 + (Math.sin(t * 1.7) * 0.06 + Math.sin(t * 4.3 + 1) * 0.035 + Math.max(0, Math.sin(t * 0.61)) ** 24 * 0.45) * sway;
    this.air.uPower.value = power * (0.55 + 0.45 * smooth(this.arrived * 1.4));
    this.spark.intensity = 62 * power;
    const staffPulse = 1 + (Math.sin(t * 2.3) * 0.16 + Math.sin(t * 5.1 + 0.7) * 0.08) * sway;
    if (this.staffLamp) this.staffLamp.intensity = 3.4 * staffPulse;
    if (this.staffHalo) this.staffHalo.scale.setScalar(1.35 * (0.94 + 0.1 * staffPulse));
    this.rings.forEach((r, i) => { r.rotation.y = t * [0.22, -0.16, 0.1][i]!; });

    for (const f of this.flyers) {
      const fire = this.moving ? dragonFire(f.side, t, this.fireSeed) : { amount: 0, open: 0, phase: 0 };
      const { position, rotation, pose } = flyerFlight(f.side, f.phase, t, f.gait, fire.open);
      f.mesh.position.set(...position);
      f.mesh.rotation.set(...rotation, "YXZ");
      this.poses.write(f.row, f.rig, pose);
      f.fire.uFire.value = fire.amount;
      f.fire.uPhase.value = fire.phase;
      f.fire.group.visible = fire.amount > 0.005;
      if (f.fire.group.visible && f.fire.head >= 0) {
        const headMat = poseMatrices(f.rig, pose)[f.fire.head]!;
        f.fire.group.position.copy(f.fire.mouth).applyMatrix4(headMat);
        AIM.copy(f.fire.dir).transformDirection(headMat).normalize();
        f.fire.group.quaternion.setFromUnitVectors(Z_AXIS, AIM);
        f.fire.glow.scale.setScalar(0.65 * fire.amount);
        f.fire.lamp.intensity = 9 * fire.amount;
      } else {
        f.fire.lamp.intensity = 0;
      }
    }

    // The wind is not quite steady.
    if (this.mill) this.poses.write(this.mill.row, this.mill.rig, { wheel: about(Math.sin(MILL_TURN), 0, Math.cos(MILL_TURN), t * 0.95 + Math.sin(t * 0.37) * 0.35) });

    const box = this.options.title?.box();
    if (this.title && box && box.width > 0) {
      const { mesh, lean, seen } = this.title;
      lean.set(this.eased.x * sway + Math.sin(t * 0.23) * 0.3 * sway, this.eased.y * sway);
      mesh.position.set(box.left + box.width / 2 - this.width / 2, this.height / 2 - box.top - box.height / 2, 0);
      mesh.scale.setScalar(box.width);
      mesh.rotation.set(lean.y * 0.05, lean.x * 0.07 + (tall ? 0 : 0.05), 0);
      seen.value = this.waiting ? 0 : smooth(this.arrived * 2.2 - 0.6);
    }
  }

  private paint(): void {
    this.gl.info.reset();
    this.gl.clear();
    this.gl.render(this.scene, this.camera);
    if (this.title && this.front.visible) {
      this.gl.clearDepth();
      const tone = this.gl.toneMapping;
      this.gl.render(this.front, this.frontCamera);
      this.gl.toneMapping = tone;
    }
    this.frames++;
  }
}

const airyAll = <T extends object>(all: T): T => {
  for (const [name, m] of Object.entries(all) as [string, Material][]) if (name !== "depth") airy(m);
  return all;
};
const done = new WeakSet<Material>();
const airyOnce = <M extends Material>(m: M): M => {
  if (!done.has(m)) done.add(airy(m));
  return m;
};
