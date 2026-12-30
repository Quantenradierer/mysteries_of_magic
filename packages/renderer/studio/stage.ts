// The stage of the picture studio: light, materials and the camera that turn 3D models into the pictures of the panels
// (docs/art/pictures-3d.md). Dev server only; the game gets the finished pictures.
import { ACESFilmicToneMapping, AmbientLight, BufferAttribute, type BufferGeometry, Color, DirectionalLight, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Scene, ShadowMaterial, SRGBColorSpace, type Texture, Vector3, WebGLRenderer } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { ModelGeometry } from "../src/map3d/kit";
import type { V3 } from "../src/map3d/shapes";

export interface Shot {
  /** What stands on the stage. */
  subject: Object3D;
  size: readonly [width: number, height: number];
  /** Where the camera stands and looks. */
  from: V3;
  to: V3;
  /** Angle of view, in degrees. */
  lens?: number;
  /** Light from the front left; the rims stand behind on both sides. */
  key?: { colour?: number; power?: number; at?: V3 };
  rims?: readonly [left: number, right: number];
  rim?: number;
  fill?: number;
  /** How much of the room is reflected. */
  room?: number;
  lamps?: readonly { at: V3; colour: number; power: number }[];
  exposure?: number;
  /** Half the width of what throws shadows. */
  reach?: number;
  /** Paints what is behind the subject; without it the picture is see-through there. */
  behind?(c: CanvasRenderingContext2D, w: number, h: number): void;
  /** Paints over the picture: sparks, haze. */
  before?(c: CanvasRenderingContext2D, w: number, h: number): void;
  /** Glow of bright places, 0 to 1. */
  bloom?: number;
  /** A CSS filter over the subject: contrast, saturation. */
  grade?: string;
  /** A shadow on the ground at y = 0, 0 to 1. */
  floor?: number;
  /** Supersampling scale (defaults to 3 for small shots, 2 for large). */
  scale?: number;
  /** Shadow map resolution (defaults to 4096). */
  shadowMapSize?: number;
  /** Taken first and laid under the picture, which is cut to the inside of a frame. */
  under?: { subject: Object3D; clip: "round" | "tile" };
}

let gl: WebGLRenderer | undefined;
let room: Texture | undefined;

function studioGl(): WebGLRenderer {
  if (!gl) {
    gl = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    gl.setPixelRatio(1);
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = PCFShadowMap;
    gl.toneMapping = ACESFilmicToneMapping;
    gl.setClearColor(0, 0);
  }
  return gl;
}

function studioRoom(): Texture {
  if (!room) {
    room = new PMREMGenerator(studioGl()).fromScene(new RoomEnvironment(), 0.03).texture;
  }
  return room;
}

/** One material for everything: the colour comes from the corners, the gloss from `aGloss` (sculpted) or `aRig.w` (kit). */
export function surface(kind: "kit" | "sculpt", opt: { metal?: number; sheen?: number; coat?: number } = {}): MeshPhysicalMaterial {
  const m = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.75, metalness: opt.metal ?? 0, side: DoubleSide, sheen: opt.sheen ?? 0, sheenRoughness: 0.5, clearcoat: opt.coat ?? 0, clearcoatRoughness: 0.12 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\nvarying float vGloss; ${kind === "kit" ? "attribute vec4 aRig;" : "attribute float aGloss;"}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvGloss = ${kind === "kit" ? "aRig.w" : "aGloss"};`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vGloss;")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(.86, .2, clamp(vGloss, 0., 1.));")
      .replace("#include <metalnessmap_fragment>", `float metalnessFactor = ${kind === "kit" ? "smoothstep(.45, .8, vGloss) * .85" : "metalness"};`);
  };
  m.customProgramCacheKey = () => `studio-${kind}`;
  return m;
}
const KIT = surface("kit");
const PLAIN = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.8, side: DoubleSide });
const GLOW = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, toneMapped: false });
export const GHOST = Object.assign(surface("kit"), { transparent: true, opacity: 0.72, depthWrite: true });

export function put<T extends Object3D>(o: T, { at = [0, 0, 0], turn = [0, 0, 0], size = 1 }: { at?: V3; turn?: V3; size?: number | V3 } = {}): T {
  o.position.set(...at);
  o.rotation.set(...turn);
  if (typeof size === "number") o.scale.setScalar(size);
  else o.scale.set(...size);
  return o;
}

export function solid(g: BufferGeometry, m: MeshPhysicalMaterial | MeshBasicMaterial): Mesh {
  const mesh = new Mesh(g, m);
  mesh.castShadow = mesh.receiveShadow = m !== GLOW;
  return mesh;
}

/** A model of the game's own kit, in the light of the studio. */
export function model(m: ModelGeometry, opt: { ghost?: boolean } = {}): Group {
  const group = new Group();
  const colour = m.lit.getAttribute("color");
  const ghost = opt.ghost || colour.itemSize === 4;
  if (colour.itemSize === 4 && !opt.ghost) {
    const c = new Float32Array(colour.count * 4);
    for (let i = 0; i < colour.count; i++) c.set([colour.getX(i), colour.getY(i), colour.getZ(i), 0.35 + colour.getW(i) * 0.65], i * 4);
    m.lit.setAttribute("color", new BufferAttribute(c, 4));
  }
  group.add(solid(m.lit, m.lit.getAttribute("aRig") ? (ghost ? GHOST : KIT) : PLAIN));
  if (m.glow) group.add(solid(m.glow, GLOW));
  return group;
}

export const all = (...o: Object3D[]): Group => new Group().add(...o);

const canvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const c = document.createElement("canvas");
  [c.width, c.height] = [w, h];
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  return [c, ctx];
};

/** Without memory the GPU gives an empty picture, and says so only later: never hand that out. */
function drawn(renderer: WebGLRenderer, c: CanvasRenderingContext2D): void {
  const { data } = c.getImageData(0, 0, c.canvas.width, c.canvas.height);
  for (let i = 3; i < data.length; i += 4) if (data[i]) { if (renderer.getContext().isContextLost()) break; return; }
  throw new Error("the picture is empty (GPU memory full?)");
}

/** Takes the picture: drawn at three times the size and brought down, so edges are smooth at any size. */
export function shoot(shot: Shot): HTMLCanvasElement {
  const [w, h] = shot.size;
  const big = shot.scale ?? (Math.max(w, h) > 700 ? 2 : 3);
  const renderer = studioGl();
  renderer.setSize(w * big, h * big, false);
  renderer.toneMappingExposure = shot.exposure ?? 1;
  const scene = new Scene();
  scene.environment = studioRoom();
  scene.environmentIntensity = shot.room ?? 0.45;
  scene.add(shot.subject, new AmbientLight(0xffffff, shot.fill ?? 0.25));
  const reach = shot.reach ?? 1.5;
  const target = new Vector3(...shot.to);
  const lamp = (colour: number, power: number, at: V3, shadow: boolean): void => {
    const l = new DirectionalLight(colour, power);
    l.position.copy(target).add(new Vector3(...at).normalize().multiplyScalar(reach * 6));
    l.target.position.copy(target);
    if (shadow) {
      const shadowSize = shot.shadowMapSize ?? 4096;
      l.castShadow = true;
      l.shadow.mapSize.set(shadowSize, shadowSize);
      l.shadow.radius = 5;
      l.shadow.bias = -0.0004;
      l.shadow.normalBias = reach * 0.008;
      Object.assign(l.shadow.camera, { left: -reach * 1.6, right: reach * 1.6, top: reach * 1.6, bottom: -reach * 1.6, near: reach, far: reach * 14 });
    }
    scene.add(l, l.target);
  };
  lamp(shot.key?.colour ?? 0xfff0dc, shot.key?.power ?? 2.6, shot.key?.at ?? [-1, 1.2, 1.5], true);
  const [left, right] = shot.rims ?? [0xbfd8ff, 0xbfd8ff];
  lamp(left, shot.rim ?? 1.8, [-1.5, 0.9, -1.3], false);
  lamp(right, shot.rim ?? 1.8, [1.6, 0.6, -1.1], false);
  for (const { at, colour, power } of shot.lamps ?? []) {
    const l = new PointLight(colour, power);
    l.position.set(...at);
    scene.add(l);
  }
  if (shot.floor) {
    const ground = new Mesh(new PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new ShadowMaterial({ opacity: shot.floor }));
    ground.receiveShadow = true;
    scene.add(ground);
  }
  const camera = new PerspectiveCamera(shot.lens ?? 24, w / h, 0.05, 400);
  camera.position.set(...shot.from);
  camera.lookAt(target);
  renderer.clear();
  renderer.render(scene, camera);
  const [out, c] = canvas(w, h);
  shot.behind?.(c, w, h);
  if (shot.under) {
    // The subject was drawn alone: keep it, draw the frame, and put the subject inside it.
    const [alone, ac] = canvas(w * 2, h * 2);
    ac.beginPath();
    const k = (w * 2) / 48;
    if (shot.under.clip === "round") ac.arc(w, h, 19.6 * k * 0.985, 0, 7);
    else ac.roundRect(24 * k - 19.6 * k, 24 * k - 19.6 * k, 39.2 * k, 39.2 * k, 6.6 * k);
    ac.clip();
    if (shot.grade) ac.filter = shot.grade;
    ac.drawImage(renderer.domElement, 0, 0, w * 2, h * 2);
    drawn(renderer, ac);
    c.drawImage(shoot({ ...shot, subject: shot.under.subject, under: undefined }), 0, 0);
    c.shadowColor = "#000a";
    c.shadowBlur = w / 24;
    c.shadowOffsetX = w / 50;
    c.shadowOffsetY = w / 40;
    c.drawImage(alone, 0, 0, w, h);
    return out;
  }
  // Halving twice is smoother than one long jump.
  const [half, hc] = canvas(w * 2, h * 2);
  hc.drawImage(renderer.domElement, 0, 0, w * 2, h * 2);
  drawn(renderer, hc);
  if (shot.grade) c.filter = shot.grade;
  c.drawImage(half, 0, 0, w, h);
  c.filter = "none";
  shot.before?.(c, w, h);
  if (shot.bloom) {
    const [soft, sc] = canvas(w, h);
    sc.filter = `brightness(.62) contrast(3.2) blur(${Math.max(w, h) / 45}px)`;
    sc.drawImage(out, 0, 0);
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = shot.bloom;
    c.drawImage(soft, 0, 0);
    c.globalCompositeOperation = "source-over";
    c.globalAlpha = 1;
  }
  scene.clear();
  return out;
}

/** A soft round light. */
export function glowAt(c: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string, alpha = 1): void {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, colour);
  g.addColorStop(1, `${colour.slice(0, 7)}00`);
  c.globalAlpha = alpha;
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.globalAlpha = 1;
}
export const css = (c: number): string => `#${new Color(c).getHexString(SRGBColorSpace)}`;
/** The same "random" numbers every time. */
export function dice(seed: number): () => number {
  let s = seed * 2654435761 + 1;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) | 0;
    return ((s ^ (s >>> 13)) >>> 0) / 4294967296;
  };
}
