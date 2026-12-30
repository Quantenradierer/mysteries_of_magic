// Dioramas: the pictures of random events and story moments, and the land behind the city view. A piece of land with the
// game's own towns, trees and creatures on it, a painted sky behind.
import { BufferAttribute, BufferGeometry, Color, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, type Object3D, SphereGeometry, TorusGeometry } from "three";
import { chance, tone } from "../src/battle3d/scenic";
import { highModelOf } from "../src/map3d/high-set";
import { type Kit, type Placed, shape } from "../src/map3d/kit";
import { featureModel, treeModel, type TreeKind } from "../src/map3d/places";
import { plate, type V3 } from "../src/map3d/shapes";
import { cord, GOLD, jewel, MATERIAL, metal, SILVER, skullOf, tinted } from "./bust";
import { battlements, boat, build, BUILDINGS, door, fire, flag, house, peak, roundTower, walls, window } from "./buildings";
import { blend, carve, type Field, step } from "./sculpt";
import { css, dice, glowAt, model, put, type Shot, solid } from "./stage";

/** What the pictures take from the rest of the game: a unit by name in the owner's colour, and the people of a city. */
export interface Cast { unit(name: string, banner?: number): Group; citizen(kind: "farmer" | "worker" | "rebel"): Group }

const { box, ball, cylinder } = shape;
const cache = new Map<string, Group>();
const once = (key: string, make: () => Group): Group => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key)!.clone(); };
export const kit = (key: string, make: (k: Kit) => void): Group => once(key, () => model(build(make)));
export const at = (o: Object3D, x: number, y: number, z: number, size = 1, turn = 0): Object3D => put(o, { at: [x, y, z], size, turn: [0, turn, 0] });

const hash = (x: number, y: number): number => chance(x * 0.731, y * 1.117);
export function noise(x: number, y: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [step(0, 1, x - i), step(0, 1, y - j)];
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}
export const fbm = (x: number, y: number): number => noise(x, y) * 0.55 + noise(x * 2.1 + 7, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3 + 3) * 0.17;

export type Height = (x: number, z: number) => number;
interface Land { height?: Height; grass?: number; dark?: number; rock?: number; snow?: number; path?: (x: number, z: number) => number; paint?: (x: number, z: number, h: number, c: number) => number }
/** Hills in front, mountains far behind. */
export const hills = (wild = 0.35, peaks = 5, valley = 3.5): Height => (x, z) => (fbm(x * 0.35 + 9, z * 0.35) - 0.45) * wild * 2 * step(valley * 0.4, valley * 1.6, Math.hypot(x, z * 0.8)) + step(-7, -22, z) * (fbm(x * 0.16 + 3, z * 0.16) ** 1.5) * peaks * 2.4;

export function land({ height = hills(), grass = 0x5a9a3a, dark = 0x33702f, rock = 0x8c8a86, snow = 3.4, path, paint }: Land): Mesh {
  const [nx, nz] = [300, 190];
  const p: number[] = [];
  const c: number[] = [];
  const index: number[] = [];
  const tint = new Color();
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const v = j / nz;
    const z = 8.5 - v ** 1.7 * 42;
    const x = (i / nx - 0.5) * (22 + (8.5 - z) * 1.5);
    const h = height(x, z);
    const steep = Math.hypot(height(x + 0.12, z) - h, height(x, z + 0.12) - h) / 0.12;
    let col = blend(dark, grass, step(0.3, 0.7, fbm(x * 0.9, z * 0.9)) * 0.8 + noise(x * 9, z * 9) * 0.2);
    col = blend(col, tone(rock, 0.8 + noise(x * 5, z * 5) * 0.4), step(0.55, 1.05, steep));
    if (h > snow) col = blend(col, 0xf2f6ff, step(snow, snow + 0.8, h + noise(x * 3, z * 3) * 0.7));
    if (path) col = blend(col, tone(0xc8a878, 0.85 + noise(x * 8, z * 8) * 0.3), path(x, z));
    if (paint) col = paint(x, z, h, col);
    tint.set(col);
    p.push(x, h, z);
    c.push(tint.r, tint.g, tint.b);
    if (i < nx && j < nz) { const a = j * (nx + 1) + i; index.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(p), 3));
  g.setAttribute("color", new BufferAttribute(new Float32Array(c), 3));
  g.setAttribute("aGloss", new BufferAttribute(new Float32Array(p.length / 3).fill(0.05), 1));
  g.setIndex(index);
  g.computeVertexNormals();
  return solid(g, MATERIAL.SKIN);
}
const trail = (bend = 1): ((x: number, z: number) => number) => (x, z) => (z < -0.4 ? 0 : 1 - step(0.2, 0.38, Math.abs(x - Math.sin(z * 0.55) * bend) + (noise(x * 4, z * 4) - 0.5) * 0.12));

export const tree = (kind: TreeKind): Group => once(`tree ${kind}`, () => model(highModelOf({ is: "thing", name: `tree-${kind}` }) ?? treeModel(kind)));
function woods(height: Height, n: number, seed: number, kinds: readonly TreeKind[], free: (x: number, z: number) => boolean, size = 2.1): Group {
  const d = dice(seed);
  const g = new Group();
  for (let i = 0; i < n * 5 && g.children.length < n; i++) {
    const z = 4.5 - d() ** 0.7 * 17;
    const x = (d() - 0.5) * (12 + (6 - z) * 1.3);
    const h = height(x, z);
    if (free(x, z) || h > 2.4) continue;
    g.add(at(tree(kinds[Math.floor(d() * kinds.length)]!), x, h - 0.02, z, size * (0.75 + d() * 0.6), d() * 6));
  }
  return g;
}
const near = (r: number, squash = 1.4) => (x: number, z: number): boolean => Math.hypot(x, z * squash) < r || (z > 0.4 && Math.abs(x - Math.sin(z * 0.55)) < 0.7);

function ringed(k: Kit, place: Placed, r: number, h: number, stone: number, roof: number): void {
  k.group(place, () => { roundTower(k, r, h, stone); peak(k, r * 1.42, r * 2.3, roof, { y: h }); for (const y of [0.45, 0.72]) window(k, r * 0.36, r * 0.6, { y: h * y, z: r * 0.98 }, { arch: true }); });
}
/** A citadel, 3.4 wide. */
function castle(stone: number, roof: number, banner: number): (k: Kit) => void {
  return (k) => {
    walls(k, 2.7, 0.62, 0.3, "stone", { z: 0.62 }, stone);
    battlements(k, 2.7, 0.3, 0.63, stone, { z: 0.62 });
    for (const x of [-1.45, 1.45]) { ringed(k, { x, z: 0.6 }, 0.3, 1.15, stone, roof); flag(k, banner, 0.3, { x, y: 1.85, z: 0.6 }, 0.26); }
    walls(k, 0.86, 0.95, 0.42, "stone", { z: 0.68 }, stone);
    battlements(k, 0.86, 0.42, 0.96, stone, { z: 0.68 });
    door(k, 0.36, 0.36, { z: 0.9 }, { colour: 0x5a3820 });
    walls(k, 1.15, 1.45, 0.85, "stone", { z: -0.2 }, stone);
    battlements(k, 1.15, 0.85, 1.46, stone, { z: -0.2 });
    for (const x of [-0.3, 0, 0.3]) window(k, 0.12, 0.24, { x, y: 1.17, z: 0.24 }, { arch: true });
    ringed(k, { x: -0.72, z: -0.3 }, 0.24, 1.95, stone, roof);
    ringed(k, { x: 0.74, z: -0.35 }, 0.26, 2.25, stone, roof);
    ringed(k, { x: 0.04, z: -0.45 }, 0.32, 2.7, stone, roof);
    flag(k, banner, 0.42, { x: 0.04, y: 3.4, z: -0.45 }, 0.36);
  };
}
/** The same after a siege: broken towers, no roofs, fires. */
function ruin(stone: number): (k: Kit) => void {
  return (k) => {
    walls(k, 1.0, 0.5, 0.3, "stone", { x: -0.85, z: 0.62 }, stone);
    walls(k, 0.7, 0.34, 0.3, "stone", { x: 1.0, z: 0.62 }, stone);
    walls(k, 1.1, 0.85, 0.8, "stone", { z: -0.2 }, stone);
    for (const [x, z, r, h] of [[-1.45, 0.6, 0.3, 0.95], [1.45, 0.6, 0.3, 0.5], [-0.72, -0.3, 0.24, 1.3], [0.74, -0.35, 0.26, 1.9], [0.04, -0.45, 0.32, 1.15]] as const) {
      roundTower(k, r, h, stone, { x, z });
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const u = 0.08 + chance(i, x) * 0.34; k.add(box(r * 0.72, u, r * 0.3), tone(stone, 0.8 + chance(i, z) * 0.25), { x: x + Math.sin(a) * r * 0.95, y: h + u / 2 - 0.05, z: z + Math.cos(a) * r * 0.95, ry: a }); }
    }
    for (let i = 0; i < 46; i++) k.add(shape.rock(0.05 + chance(i, 1) * 0.1), tone(stone, 0.7 + chance(i, 2) * 0.35), { x: (chance(i, 3) - 0.5) * 3.6, y: 0.03, z: 0.4 + chance(i, 4) * 1.3, facet: true });
    for (const [x, y, z, s] of [[-0.3, 0.8, 0.1, 2.2], [0.5, 0.3, 0.9, 1.7], [-1.0, 0.45, 0.6, 1.8], [0.74, 1.85, -0.35, 1.6]] as const) fire(k, s, { x, y, z });
  };
}

const VEIL = (colour: number, opacity: number): MeshBasicMaterial => new MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false, toneMapped: false });
const shine = (g: BufferGeometry, colour: number): Mesh => new Mesh(g, new MeshBasicMaterial({ color: colour, toneMapped: false }));
const lamp = (r: number, colour: number, p: V3): Mesh => put(shine(new SphereGeometry(r, 32, 20), colour), { at: p });
export function cloud(x: number, y: number, z: number, s: number, colour: number, seed = 1): Group {
  const d = dice(seed);
  const m = new MeshPhysicalMaterial({ color: colour, roughness: 1 });
  const g = new Group();
  for (let i = 0; i < 9; i++) { const u = i / 8 - 0.5; g.add(put(new Mesh(new SphereGeometry(0.34 + 0.4 * (1 - Math.abs(u) * 1.7) * (0.6 + d() * 0.5), 24, 16), m), { at: [u * 2.6, d() * 0.22 + (1 - Math.abs(u) * 2) * 0.22, (d() - 0.5) * 0.5], size: [1, 0.72, 0.9] })); }
  return put(g, { at: [x, y, z], size: s }) as Group;
}
/** A heavenly body with weather or craters. */
function globe(r: number, colours: readonly [number, number, number], p: V3, { rough = 3, craters = 0, power = 0.12 } = {}): Mesh {
  const g = new IcosahedronGeometry(r, 48);
  const holes = Array.from({ length: craters }, (_, i): [V3, number] => { const [a, y] = [chance(i, 1) * 6.28, chance(i, 2) * 2 - 1]; const q = Math.sqrt(1 - y * y); return [[Math.cos(a) * q, y, Math.sin(a) * q], 0.06 + chance(i, 3) * 0.2]; });
  const m = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.8, emissive: colours[1], emissiveIntensity: power });
  tinted(g, (x, y, z) => {
    const [u, v, w] = [x / r, y / r, z / r];
    const n = fbm(u * rough + 5 + w, v * rough * 1.6 + w * rough) ;
    let c = n < 0.5 ? blend(colours[0], colours[1], step(0.3, 0.5, n)) : blend(colours[1], colours[2], step(0.5, 0.68, n));
    for (const [[a, b, e], s] of holes) { const far = Math.hypot(u - a, v - b, w - e) / s; if (far < 1.15) c = far < 0.85 ? blend(c, 0x000000, 0.22) : blend(c, 0xffffff, 0.2); }
    return c;
  });
  return put(new Mesh(g, m), { at: p });
}

const CRYSTAL = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.1, clearcoat: 1, flatShading: true });
function crystal(r: number, h: number, colour: number, place: { at?: V3; turn?: V3 } = {}, power = 0): Mesh {
  const g = new BufferGeometry();
  const ring = (y: number, q: number): V3[] => Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * 6.283 + 0.2) * q, y, Math.sin((i / 6) * 6.283 + 0.2) * q]);
  const rows = [ring(0, r * 0.55), ring(h * 0.22, r), ring(h * 0.68, r * 0.86)];
  const p: number[] = [];
  for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; for (let k = 0; k < 2; k++) p.push(...rows[k]![i]!, ...rows[k + 1]![i]!, ...rows[k]![j]!, ...rows[k]![j]!, ...rows[k + 1]![i]!, ...rows[k + 1]![j]!); p.push(...rows[2]![i]!, 0, h, 0, ...rows[2]![j]!); }
  g.setAttribute("position", new BufferAttribute(new Float32Array(p), 3));
  g.computeVertexNormals();
  const m = CRYSTAL.clone();
  m.emissive = new Color(colour);
  m.emissiveIntensity = power;
  const mesh = new Mesh(tinted(g, (_x, y) => blend(blend(colour, 0x000000, 0.25), blend(colour, 0xffffff, 0.35), y / h)), m);
  mesh.castShadow = true;
  return put(mesh, place);
}
const CHEST = (open: number): ((k: Kit) => void) => (k) => {
  k.add(box(1.2, 0.55, 0.75), 0x8a5228, { y: 0.28 });
  for (let i = 0; i < 6; i++) k.add(box(0.19, 0.5, 0.02), tone(0x9a6030, 0.88 + chance(i, 1) * 0.25), { x: -0.5 + i * 0.2, y: 0.28, z: 0.38 });
  for (const x of [-0.56, 0, 0.56]) k.add(box(0.1, 0.57, 0.8), 0xe0a838, { x, y: 0.285, shine: 0.8 });
  for (const y of [0.04, 0.52]) k.add(box(1.24, 0.07, 0.79), 0xe0a838, { y, shine: 0.8 });
  k.group({ y: 0.56, z: -0.375, rx: -open }, () => {
    k.add(cylinder(0.375, 0.375, 1.2, 28), 0x8a5228, { z: 0.375, rz: Math.PI / 2, s: [0.8, 1, 1] });
    for (const x of [-0.56, 0, 0.56]) k.add(cylinder(0.4, 0.4, 0.1, 28), 0xe0a838, { x, z: 0.375, rz: Math.PI / 2, s: [0.8, 1, 1], shine: 0.8 });
  });
  k.add(box(0.17, 0.2, 0.05), 0xf0c050, { y: 0.44, z: 0.42, shine: 0.85 });
};
const coins = (n: number, spread: number, y: number, seed = 1, deep = spread * 0.6): ((k: Kit) => void) => (k) => { const d = dice(seed); for (let i = 0; i < n; i++) { const [x, z] = [(d() - 0.5) * 2 * spread, (d() - 0.5) * 2 * deep]; const top = Math.max(0, 1 - Math.hypot(x / spread, z / deep)); k.add(cylinder(0.062, 0.062, 0.018, 18), tone(0xf4c040, 0.9 + d() * 0.2), { x, y: y + top * 0.24 * d() + 0.01, z, rx: (d() - 0.5) * 1.1, rz: (d() - 0.5) * 1.1, shine: 0.85 }); } };
function portal(): Group {
  const stones = kit("portal", (k) => {
    for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI; k.add(box(0.36, 0.34, 0.5), tone(0x8a90a8, 0.82 + chance(i, 5) * 0.32), { x: Math.cos(a) * 1.02, y: 1.45 + Math.sin(a) * 1.02, rz: a }); if (i % 4 === 0) k.add(shape.rock(0.07), 0x7ae0ff, { x: Math.cos(a) * 1.02, y: 1.45 + Math.sin(a) * 1.02, z: 0.27, glow: true }); }
    for (const x of [-1.02, 1.02]) for (let j = 0; j < 4; j++) k.add(box(0.36, 0.34, 0.5), tone(0x8a90a8, 0.82 + chance(j, x) * 0.32), { x, y: 0.19 + j * 0.35 });
    for (let j = 0; j < 3; j++) k.add(box(2.9 - j * 0.3, 0.1, 1.5 - j * 0.3), tone(0x7a8098, 0.9 + j * 0.07), { y: 0.0 + j * 0.07 });
  });
  const light: Field = (x, y, z) => Math.max(y < 1.45 ? Math.abs(x) - 0.86 : Math.hypot(x, y - 1.45) - 0.86, Math.abs(z) - 0.03, -y);
  const swirl = carve({ field: light, min: [-1, -0.05, -0.1], max: [1, 2.5, 0.1], cell: 0.02, shade: 0, paint: (x, y) => { const [r, a] = [Math.hypot(x, y - 1.2), Math.atan2(y - 1.2, x)]; return blend(blend(0x1a5ad8, 0x7ae8ff, 0.5 + 0.5 * Math.sin(a * 3 + r * 11)), 0xffffff, step(0.75, 0.05, r)); } });
  return new Group().add(stones, put(solidGlow(swirl), {}));
}
const solidGlow = (g: BufferGeometry): Mesh => new Mesh(g, new MeshBasicMaterial({ vertexColors: true, toneMapped: false }));

/** Sky: a gradient, and what hangs in it. Places from 0 to 1. */
export function sky(top: number, low: number, { stars = 0, seed = 1, sun, haze }: { stars?: number; seed?: number; sun?: readonly [x: number, y: number, r: number, colour: number, power?: number]; haze?: number } = {}): NonNullable<Shot["behind"]> {
  return (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h * 0.8);
    g.addColorStop(0, css(top));
    g.addColorStop(0.55, css(blend(top, low, 0.55)));
    g.addColorStop(1, css(low));
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    const d = dice(seed);
    for (let i = 0; i < stars; i++) { const [x, y, r] = [d() * w, d() * h * 0.7, (0.4 + d() ** 4 * 1.6) * (w / 800)]; if (r > w / 700) glowAt(c, x, y, r * 5, "#dfeaff", 0.5); c.globalAlpha = 0.4 + d() * 0.6; c.fillStyle = "#ffffff"; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.globalAlpha = 1; }
    if (haze !== undefined) for (let i = 0; i < 9; i++) glowAt(c, d() * w, h * (0.05 + d() * 0.5), w * (0.1 + d() * 0.16), css(haze), 0.24);
    if (sun) { glowAt(c, sun[0] * w, sun[1] * h, sun[2] * w * 4, css(sun[3]), sun[4] ?? 0.6); c.fillStyle = css(blend(sun[3], 0xffffff, 0.6)); c.beginPath(); c.arc(sun[0] * w, sun[1] * h, sun[2] * w, 0, 7); c.fill(); }
  };
}
const motes = (n: number, colour: number, seed: number, low = 0.1, high = 0.95, size = 1): NonNullable<Shot["before"]> => (c, w, h) => { const d = dice(seed); for (let i = 0; i < n; i++) { const [x, y, r] = [d() * w, h * (low + d() * (high - low)), w * 0.0022 * (0.6 + d() * 1.4) * size]; glowAt(c, x, y, r * 5, css(colour), 0.6); c.fillStyle = css(blend(colour, 0xffffff, 0.6)); c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } };
const edge: NonNullable<Shot["before"]> = (c, w, h) => { const g = c.createRadialGradient(w / 2, h * 0.48, h * 0.45, w / 2, h * 0.5, w * 0.68); g.addColorStop(0, "#00000000"); g.addColorStop(1, "#00000088"); c.fillStyle = g; c.fillRect(0, 0, w, h); };
const over = (...f: NonNullable<Shot["before"]>[]): NonNullable<Shot["before"]> => (c, w, h) => { for (const g of f) g(c, w, h); edge(c, w, h); };

const EVENT = [600, 400] as const;
const STORY = [800, 400] as const;
const DAY: Partial<Shot> = { key: { colour: 0xfff0d0, power: 3, at: [-1.2, 1.3, 0.9] }, rims: [0xbfdcff, 0xffe0b0], rim: 0.6, fill: 0.35, room: 0.45 };
const DUSK: Partial<Shot> = { key: { colour: 0xffb880, power: 2.4, at: [-1.5, 0.75, 0.5] }, rims: [0xff8a5a, 0x8a6aff], rim: 0.9, fill: 0.28, room: 0.25 };
const NIGHT: Partial<Shot> = { key: { colour: 0x9ab8ff, power: 1.5, at: [-0.9, 1.4, 0.5] }, rims: [0x6a8aff, 0x8a7aff], rim: 0.7, fill: 0.2, room: 0.12 };
const view = (subject: Object3D[], size: readonly [number, number], extra: Partial<Shot>): Shot => ({ subject: new Group().add(...subject), size, from: [0, 1.9, 9.4], to: [0, 1.25, 0], lens: 30, reach: 6, grade: "saturate(1.18) contrast(1.06)", before: edge, ...extra, exposure: 0.8, bloom: (extra.bloom ?? 0.2) * 0.55 });

/** A village or town round the middle. */
const VILLAGE: readonly (readonly [string, number, number, number, number])[] = [["cathedral", 0.1, -0.7, 1.5, 0], ["house 0", -1.3, 0.1, 1.5, 0.35], ["house 1", 1.4, 0.0, 1.5, -0.3], ["house 2", -2.4, -0.9, 1.5, 0.5], ["house 3", 2.6, -0.8, 1.5, -0.5], ["house 1", -0.9, -1.9, 1.5, 0.1], ["marketplace", 2.0, 1.1, 1.05, -0.35], ["house 2", 1.4, -2.0, 1.5, 0], ["granary", -2.7, 0.7, 1.05, 0.4]];
const building = (name: string): Group => kit(name, name.startsWith("house ") ? (k) => house(k, Number(name.slice(6))) : BUILDINGS[name]!);
const village = (height: Height, list = VILLAGE): Group => { const g = new Group(); for (const [name, x, z, s, t] of list) g.add(at(building(name), x, height(x, z) - 0.02, z, s, t)); return g; };

function mine(): Group {
  return kit("mine", (k) => {
    const d = dice(4);
    for (let i = 0; i < 26; i++) { const a = -0.2 + (i / 25) * 3.54; const r = 1.75 + d() * 0.5; k.add(shape.rock(0.6 + d() * 0.4, 1), tone(0x8c8078, 0.8 + d() * 0.35), { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.85 + 0.1, z: -1.05 - d() * 0.6, facet: true }); }
    k.add(box(1.8, 1.5, 0.1), 0x0c0a0c, { y: 0.75, z: -0.35 });
    for (const x of [-0.85, 0.85]) k.add(box(0.2, 1.5, 0.24), 0x7a4e28, { x, y: 0.75, z: 0.06, rz: x * 0.06 });
    k.add(box(2.15, 0.24, 0.28), 0x8a5a30, { y: 1.55, z: 0.06 });
    for (const x of [-0.28, 0.28]) k.add(box(0.05, 0.04, 3.4), 0xa8b0ba, { x, y: 0.04, z: 1.4, shine: 0.7 });
    for (let i = 0; i < 9; i++) k.add(box(0.85, 0.035, 0.12), 0x6a4424, { y: 0.012, z: 0.05 + i * 0.36 });
  });
}
const cart = (load: number | undefined): ((k: Kit) => void) => (k) => { k.add(box(0.8, 0.42, 0.85), 0x6a5648, { y: 0.42 }).add(box(0.68, 0.06, 0.73), 0x1c1614, { y: 0.62 }); for (const y of [0.24, 0.6]) k.add(box(0.86, 0.06, 0.91), 0x98a0aa, { y, shine: 0.7 }); for (const x of [-0.36, 0.36]) for (const z of [-0.26, 0.26]) k.add(cylinder(0.14, 0.14, 0.07, 18), 0x4a5058, { x, y: 0.15, z, rz: Math.PI / 2, shine: 0.6 }); if (load !== undefined) for (let i = 0; i < 22; i++) k.add(shape.rock(0.11 + chance(i, 1) * 0.06), load, { x: (chance(i, 2) - 0.5) * 0.55, y: 0.65 + chance(i, 3) * 0.18, z: (chance(i, 4) - 0.5) * 0.6, facet: true, shine: 0.8 }); };
const ground = (h: Height, extra: Land = {}): Mesh => land({ height: h, ...extra });
const flat: Height = hills(0.35, 4.5, 4);
const grim: Land = { grass: 0x5a5648, dark: 0x3a3832, rock: 0x6a6460, snow: 99 };

function conjunction(node: "node-chaos" | "node-nature" | "node-sorcery", colour: number, pale: number, sky2: number): Shot {
  const h = hills(0.5, 4, 2.2);
  return view([ground(h, { grass: blend(0x3a4a38, colour, 0.25), dark: 0x1a2220, rock: blend(0x5a5a64, colour, 0.2), snow: 99 }), at(model(highModelOf({ is: "thing", name: `site-${node}` }) ?? featureModel(node)!), 0, 0.02, 1.9, 2.5, 0.4), woods(h, 26, 6, ["pine", "dead"], near(2.6)),
    globe(1.25, [blend(colour, 0x000000, 0.55), colour, pale], [0, 6.4, -13], { power: 0.55 }), globe(0.72, [0x14141c, blend(colour, 0x101018, 0.6), blend(colour, 0x303040, 0.5)], [-4.1, 6.4, -12.5], { craters: 10 }), globe(0.72, [0x14141c, blend(colour, 0x101018, 0.6), blend(colour, 0x303040, 0.5)], [4.1, 6.4, -12.5], { craters: 8 }),
    ...[2.0, 2.5, 3.1].map((r, i) => put(new Mesh(new TorusGeometry(r, 0.02 - i * 0.004, 8, 120), VEIL(pale, 0.7 - i * 0.18)), { at: [0, 6.4, -13], turn: [1.25, 0.12 * i, 0] })),
    put(new Mesh(new TorusGeometry(0, 0.035, 8, 8), VEIL(pale, 1)), {}), put(new Mesh(shape.box(12, 0.035, 0.02), VEIL(pale, 0.55)), { at: [0, 6.4, -13.2] })],
  EVENT, { ...NIGHT, to: [0, 2.2, 0], lens: 34, behind: sky(sky2, blend(sky2, colour, 0.45), { stars: 150, haze: colour }), lamps: [{ at: [0, 1.8, 3.4], colour: pale, power: 16 }, { at: [0, 5.5, -7], colour, power: 90 }], rims: [colour, colour], rim: 1.6, bloom: 0.5, before: over(motes(26, pale, 3, 0.4)) });
}
const crowd = (cast: Cast, kinds: readonly ("farmer" | "worker" | "rebel")[], places: readonly (readonly [number, number])[], h: Height, face: (x: number, z: number) => number, size = 1.35): Group => { const g = new Group(); places.forEach(([x, z], i) => g.add(at(cast.citizen(kinds[i % kinds.length]!), x, h(x, z), z, size * (0.92 + chance(i, 4) * 0.16), face(x, z) + (chance(i, 7) - 0.5) * 0.7))); return g; };
const rows = (n: number, wide: number, z: number, deep: number, seed: number, gap = 0): [number, number][] => { const d = dice(seed); return Array.from({ length: n }, (_, i) => { const x = ((i + 0.5) / n - 0.5) * wide; return [x + Math.sign(x) * gap + (d() - 0.5) * 0.25, z + (d() - 0.5) * deep]; }); };

export const EVENTS: Record<string, (cast: Cast) => Shot> = {
  "eclipse"() { const h = hills(0.55, 4, 2); return view([ground(h, grim), woods(h, 40, 3, ["dead"], near(1.7), 2.6), at(kit("dark tower", (k) => ringed(k, {}, 0.36, 1.7, 0x5a5464, 0x3a1a3a)), 2.3, h(2.3, -0.5), -0.5, 1.15), at(kit("grave", (k) => { for (const [x, z] of [[-1.7, 1.6], [-0.9, 2.2], [-2.3, 2.5], [-0.3, 1.3]] as const) { k.add(plate([[-0.17, 0], [0.17, 0], [0.17, 0.35], [0.09, 0.46], [-0.09, 0.46], [-0.17, 0.35]], 0.09, 0.02), 0x7a7884, { x, z, y: 0, rz: (chance(x, z) - 0.5) * 0.25 }); } }), 0, 0, 0), globe(1.9, [0x7a1418, 0xc8301f, 0xff8a5a], [-2.2, 6.3, -13], { craters: 14, power: 0.6 })], EVENT, { ...NIGHT, to: [0, 2.0, 0], lens: 34, key: { colour: 0xff6a50, power: 1.7, at: [-0.7, 1.2, -0.2] }, rims: [0xff4a3a, 0xc83a6a], rim: 1.8, behind: sky(0x14081c, 0x6a1a24, { stars: 90, haze: 0xb8302a, sun: [0.345, 0.3, 0.02, 0xc83020, 0.8] }), bloom: 0.4, before: over(motes(18, 0xff7a5a, 2, 0.5)) }); },
  "harvest-moon"() { const h = hills(0.4, 4.5, 3); return view([ground(h, { grass: 0x4a7a5a, dark: 0x2a4f48 }), village(h), woods(h, 60, 8, ["pine", "broadleaf"], near(3.6)), globe(2, [0xd8d0b0, 0xf6edcc, 0xffffff], [2.4, 6.4, -14], { craters: 16, power: 0.6 })], EVENT, { ...NIGHT, to: [0, 2.0, 0], lens: 34, key: { colour: 0xc8d8ff, power: 2, at: [0.7, 1.3, -0.1] }, behind: sky(0x101c4a, 0x4a6ab0, { stars: 160, sun: [0.66, 0.3, 0.02, 0xfff2c0, 0.7] }), lamps: [{ at: [0, 1.2, 1.8], colour: 0xffc060, power: 14 }], bloom: 0.4, before: over(motes(22, 0xfff0b0, 4, 0.1)) }); },
  "chaos-tide": () => conjunction("node-chaos", 0xe03a20, 0xffa070, 0x1c060c),
  "green-conjunction": () => conjunction("node-nature", 0x2fb848, 0xb0ffa0, 0x04140e),
  "blue-conjunction": () => conjunction("node-sorcery", 0x2a78f0, 0xa0dcff, 0x060c24),
  "mana-drought"() { const h = hills(0.5, 4, 2.4); return view([ground(h, grim), crystal(0.62, 2.7, 0x5a6478, { at: [0, 0, 0.6], turn: [0, 0.3, 0.12] }), ...[[-1.0, 1.1, 0.3, 1.1, 0.3], [1.0, 1.0, 0.28, 0.95, -0.35], [-1.7, 1.9, 0.18, 0.6, 0.6], [1.6, 2.1, 0.17, 0.5, -0.7], [0.5, 1.9, 0.16, 0.45, -0.3]].map(([x, z, r, t, a]) => crystal(r!, t!, 0x525c70, { at: [x!, 0, z!], turn: [0, x!, a!] })), ...[0, 1, 2, 3, 4, 5].map((i) => crystal(0.09, 0.3, 0x6a7488, { at: [(chance(i, 1) - 0.5) * 4, 0.05, 2 + chance(i, 2) * 1.6], turn: [1.4, i, 0] })), lamp(0.045, 0x9ad8ff, [0.08, 1.2, 1.25]), woods(h, 26, 12, ["dead"], near(3))], EVENT, { ...NIGHT, key: { colour: 0xa8b4d0, power: 1.8, at: [-1, 1.3, 0.8] }, behind: sky(0x12141f, 0x3f465c, { stars: 40, haze: 0x5a6480 }), lamps: [{ at: [0.1, 1.2, 1.9], colour: 0x7ac8ff, power: 3 }], grade: "saturate(.8) contrast(1.06)" }); },
  "sever-magic"() { const shards = Array.from({ length: 34 }, (_, i) => { const [a, b, r] = [chance(i, 1) * 6.28, chance(i, 2) * 2 - 1, 0.95 + chance(i, 3) * 1.9]; const q = Math.sqrt(1 - b * b); return crystal(0.07 + chance(i, 4) * 0.12, 0.35 + chance(i, 5) * 0.7, [0xb06aff, 0x7a8aff, 0xe08aff][i % 3]!, { at: [Math.cos(a) * q * r * 1.25, 1.7 + b * r, Math.sin(a) * q * r * 0.7], turn: [Math.sin(a) * 1.6, 0, -Math.cos(a) * 1.5 * (1 - Math.abs(b)) + (b < 0 ? 3 : 0)] }, 0.35); }); return view([...shards, lamp(0.42, 0xffffff, [0, 1.7, 0]), ...[1.4, 2.0, 2.7].map((r, i) => put(new Mesh(new TorusGeometry(r, 0.03, 8, 110, 4.4 - i * 0.7), VEIL(0xd8a8ff, 0.8 - i * 0.2)), { at: [0, 1.7, 0], turn: [1.1 - i * 0.35, 0.3 * i, i * 1.9] }))], EVENT, { ...NIGHT, from: [0, 1.7, 9.4], to: [0, 1.7, 0], lens: 33, behind: (c, w, hh) => { sky(0x120624, 0x3a1470, { stars: 160, haze: 0x8a3ae0 })(c, w, hh); glowAt(c, w / 2, hh / 2, w * 0.42, "#c890ff", 0.95); const d = dice(3); c.strokeStyle = "#e8d0ff"; for (let i = 0; i < 26; i++) { const a = d() * 6.28; c.globalAlpha = 0.12 + d() * 0.22; c.lineWidth = 1 + d() * 4; c.beginPath(); c.moveTo(w / 2, hh / 2); c.lineTo(w / 2 + Math.cos(a) * w, hh / 2 + Math.sin(a) * w); c.stroke(); } c.globalAlpha = 1; }, lamps: [{ at: [0, 1.7, 0], colour: 0xe0b0ff, power: 26 }], rim: 1.6, bloom: 0.7, before: over(motes(40, 0xe0b0ff, 9, 0.03)) }); },
  "starfall"() { const h = hills(0.4, 4.5, 3); const rockF = new IcosahedronGeometry(0.62, 5); const stone = tinted(rockF, (x, y, z) => (fbm(x * 5 + 3, y * 5 + z * 4) > 0.52 ? 0xffb03a : 0x4a2a20), 0.2); const core = put(solid(stone, MATERIAL.SKIN), { at: [-1.3, 3.35, 0.4] }); return view([ground(h, { grass: 0x5a5a3a, dark: 0x3a3a2c }), village(h), woods(h, 44, 8, ["pine", "broadleaf"], near(3.6)), core, ...Array.from({ length: 34 }, (_, i) => { const t = (i + 1) / 34; const q = 0.62 * (1 - t) ** 0.6; return put(new Mesh(new SphereGeometry(1, 16, 12), VEIL(blend(blend(0xffe890, 0xff7a1a, Math.min(1, t * 2)), 0x6a2420, step(0.5, 1, t)), 0.34 * (1 - t * 0.6))), { at: [-1.3 + t * 5.6 + (chance(i, 1) - 0.5) * 0.3, 3.35 + t * 2.5 + (chance(i, 2) - 0.5) * 0.3, 0.4 - t * 2], size: q * 1.35 + 0.06 }); })], EVENT, { ...DUSK, to: [0, 2.0, 0], lens: 34, behind: sky(0x180c2c, 0xb0482a, { stars: 90, haze: 0xff8a3a, sun: [0.38, 0.3, 0.012, 0xffa040, 0.8] }), lamps: [{ at: [-1.6, 2.7, 1.8], colour: 0xff8a2a, power: 60 }], bloom: 0.55, before: over(motes(30, 0xffa040, 5, 0.05, 0.7)) }); },
  earthquake() { const crack = (x: number, z: number): number => 1 - step(0.03, 0.2, Math.abs(x - (Math.sin(z * 1.7) * 0.5 + Math.sin(z * 4.3) * 0.18 - 0.1)) - 0.12 * step(-2, 4, z)); const base = hills(0.4, 4, 3); const h: Height = (x, z) => base(x, z) - 1.6 * crack(x, z) * step(-4, -1, z) + (x > Math.sin(z * 1.7) * 0.5 ? 0.12 : -0.1); const tilt = (n: string, x: number, z: number, t: V3, s = 1.6): Object3D => put(building(n), { at: [x, h(x, z) - 0.12, z], turn: t, size: s }); return view([ground(h, { grass: 0x8a8048, dark: 0x5e5634, paint: (x, z, _h, c) => { const k = crack(x, z) * step(-4, -1, z); return k > 0.75 ? blend(0x3a1a10, 0xff7a20, step(0.93, 1, k)) : blend(c, 0x4a3424, step(0.05, 0.5, k)); } }), tilt("house 0", -1.55, 0.7, [0.05, 0.4, 0.24]), tilt("house 1", 1.5, 0.6, [0, -0.3, -0.3]), tilt("fighters-guild", -2.9, -1.0, [0, 0.4, 0.16], 1.7), tilt("cathedral", 1.9, -1.9, [0.04, -0.2, -0.17], 1.9), tilt("house 3", -0.9, -1.9, [0, 0.1, 0.13]), at(kit("rubble", (k) => { for (let i = 0; i < 60; i++) k.add(shape.rock(0.04 + chance(i, 1) ** 2 * 0.2, 0), tone([0xb4583c, 0xa89c8c, 0x8a7a68][i % 3]!, 0.8 + chance(i, 2) * 0.4), { x: (chance(i, 3) - 0.5) * 7, y: 0.06, z: -0.5 + chance(i, 4) * 3.6, facet: true }); }), 0, 0, 0), ...[-3.2, 2.9].map((x, i) => cloud(x, 0.55, -2.4, 0.9, 0xb8a488, i + 2))], EVENT, { ...DUSK, key: { colour: 0xffd8a8, power: 2.7, at: [-1.3, 1.1, 0.7] }, behind: sky(0x5a4a5a, 0xd8a878, { haze: 0xb89068 }), lamps: [{ at: [-0.1, 0.3, 2.4], colour: 0xff6a1a, power: 10 }], before: over((c, w, hh) => { for (let i = 0; i < 12; i++) glowAt(c, chance(i, 1) * w, hh * (0.62 + chance(i, 2) * 0.3), w * 0.13, "#d8b890", 0.13); }) }); },
  plague(cast) { const h = hills(0.4, 4, 3); return view([ground(h, { grass: 0x5e6a34, dark: 0x3a4426, rock: 0x6a6a5c, snow: 99 }), village(h, VILLAGE.filter(([n]) => n !== "marketplace")), woods(h, 34, 8, ["dead"], near(3.4), 2.5), at(cast.citizen("farmer"), -0.4, 0.02, 2.1, 1.6, 0.5), at(cast.citizen("worker"), 0.6, 0.02, 2.5, 1.5, -0.5), at(cast.unit("ghouls"), 2.7, 0.02, 1.9, 1.35, -0.8)], EVENT, { ...DUSK, key: { colour: 0xd8e88a, power: 1.8, at: [-1, 1.4, 0.7] }, rims: [0xa0d040, 0x6a9a30], fill: 0.24, behind: sky(0x263018, 0x8a9a48, { haze: 0xb0c850, sun: [0.72, 0.24, 0.035, 0xe0f090, 0.6] }), before: over((c, w, hh) => { const d = dice(6); for (let i = 0; i < 38; i++) { c.save(); c.translate(d() * w, hh * (0.5 + d() * 0.42)); c.scale(2.6, 0.55); glowAt(c, 0, 0, w * (0.05 + d() * 0.06), i % 3 ? "#a8d048" : "#d8f080", 0.26); c.restore(); } }) }); },
  rebellion(cast) { const h = hills(0.3, 4, 4); return view([ground(h, { grass: 0x5a5030, dark: 0x3a3424, path: trail(0) }), at(kit("red castle", castle(0x9a8a80, 0x6a3a3a, 0x6a6a72)), 0, 0, -2.6, 1.25), crowd(cast, ["rebel", "rebel", "worker", "rebel", "farmer"], [...rows(9, 7.4, 1.0, 0.5, 2), ...rows(8, 6.6, 2.1, 0.5, 5), ...rows(6, 5.4, 3.3, 0.4, 9)], h, () => Math.PI * 0.86, 1.75), at(kit("great flag", (k) => flag(k, 0xe02a20, 2.3, {}, 0.85)), -0.35, 0, 2.7)], EVENT, { ...DUSK, from: [0, 2.3, 9.4], key: { colour: 0xffa060, power: 2, at: [-1, 1, 1] }, behind: sky(0x1c0c1c, 0xa83a1c, { stars: 50, haze: 0xff6a2a }), lamps: [{ at: [-2, 1.7, 2.4], colour: 0xff8a2a, power: 16 }, { at: [2, 1.7, 2.4], colour: 0xff8a2a, power: 16 }], bloom: 0.45, before: over(motes(44, 0xffa040, 8, 0.1)) }); },
  piracy(cast) { void cast; const sea: Height = (x, z) => 0.1 * Math.sin(x * 1.7 + z * 0.8) + 0.075 * Math.sin(x * 0.7 - z * 1.9) + 0.05 * noise(x * 3, z * 3) - 0.1; const ship = kit("pirate", (k) => { boat(k, { s: 4.2, ry: 0.35 }, 0x1c1a22); k.group({ ry: 0.35 }, () => { k.add(box(0.75, 0.5, 0.62), 0x6a4020, { x: -1.15, y: 0.95 }).add(box(0.85, 0.06, 0.72), 0xc88a40, { x: -1.15, y: 1.22 }); for (const z of [-0.1, 0.18]) k.add(box(0.14, 0.16, 0.02), 0xffc860, { x: -1.2 + z, y: 0.98, z: 0.32, glow: true }); for (let i = 0; i < 4; i++) k.add(cylinder(0.05, 0.06, 0.26, 12), 0x2a2e36, { x: -0.55 + i * 0.42, y: 0.55, z: 0.5, rx: Math.PI / 2, shine: 0.7 }); k.add(cylinder(0.03, 0.05, 1.1, 8), 0x6a4424, { x: 1.95, y: 1.0, rz: -1.1 }); }); flag(k, 0x16141c, 0.6, { y: 3.15 }, 0.62); }); return view([ground(sea, { grass: 0x1f6a94, dark: 0x0f3f68, rock: 0x3a8ab0, snow: 99, paint: (x, z, y, c) => blend(c, 0xd8f0ff, step(0.09, 0.2, y + noise(x * 8, z * 8) * 0.06) * 0.7) }), put(ship, { at: [0, -0.18, 0], turn: [0, 0, 0.05] }), put(skullOf(0xf0ead8), { at: [0.22, 2.02, 0.52], size: 0.36, turn: [0, 0.35, 0.04] }), globe(1.0, [0xc8d0dc, 0xe8eef8, 0xffffff], [4.6, 5.9, -14], { craters: 9, power: 0.6 })], EVENT, { ...NIGHT, key: { colour: 0xa8c4ff, power: 2.4, at: [-0.8, 1.2, 1] }, from: [0, 1.8, 9.4], to: [0, 1.75, 0], behind: sky(0x0a1230, 0x3a5a90, { stars: 150, sun: [0.86, 0.17, 0.01, 0xe0ecff, 0.6] }), lamps: [{ at: [-1.3, 1.1, 1.8], colour: 0xffb050, power: 5 }], room: 0.3 }); },
  depletion() { const h = hills(0.4, 4, 3.4); return view([ground(h, { ...grim, path: trail(0) }), at(mine(), 0, 0, -0.9, 1.25), at(kit("empty cart", cart(undefined)), 0.0, 0.05, 2.3, 1.15, 0.12), put(kit("pick", (k) => { k.add(cylinder(0.03, 0.03, 1.0, 8), 0x9a6a38, { y: 0.5 }).add(plate([[-0.42, -0.1], [0, 0.04], [0.42, -0.1], [0, 0.13]], 0.07, 0.02), 0x98a2ae, { y: 0.96, shine: 0.7 }); }), { at: [2.0, 0, 1.7], turn: [0.1, 0.5, -0.55], size: 1.3 }), woods(h, 24, 5, ["dead"], near(3.2), 2.5)], EVENT, { ...DUSK, key: { colour: 0xd8d4cc, power: 1.9, at: [-1, 1.4, 0.9] }, rims: [0xa0a8b8, 0xa0a8b8], behind: sky(0x3a3c48, 0x9a948c, { haze: 0x6a6870 }), grade: "saturate(.75) contrast(1.05)" }); },
  "new-minerals"() { const h = hills(0.4, 4.5, 3.4); const gems = [0x3ad8f0, 0xf04a8a, 0x6ae06a, 0xffc83a, 0xa06aff]; return view([ground(h, { grass: 0x5a8a4a, dark: 0x3a6438, path: trail(0) }), at(mine(), 0, 0, -0.9, 1.25), at(kit("gold cart", cart(0xffc83a)), 0.0, 0.05, 2.1, 1.15, 0.12), ...Array.from({ length: 26 }, (_, i) => { const s = i % 2 ? 1 : -1; const x = s * (1.15 + chance(i, 1) * 2.1); return crystal(0.1 + chance(i, 2) * 0.13, 0.35 + chance(i, 3) * 0.75, gems[i % 5]!, { at: [x, 0, 0.6 + chance(i, 4) * 2.3], turn: [(chance(i, 5) - 0.5) * 0.7, i, -s * chance(i, 6) * 0.6] }, 0.3); }), woods(h, 30, 5, ["pine"], near(3.8))], EVENT, { ...DUSK, key: { colour: 0xfff0d0, power: 2.6, at: [-1, 1.3, 1] }, behind: sky(0x2a3a7a, 0xd8a8a0, { stars: 40, haze: 0xffc890 }), lamps: [{ at: [0, 1, 0.6], colour: 0xffd070, power: 14 }], bloom: 0.4, before: over(motes(30, 0xffffff, 5, 0.35, 0.95)) }); },
  "population-boom"(cast) { const h = hills(0.35, 4.5, 4); return view([ground(h, { path: trail(1) }), village(h), woods(h, 50, 8, ["broadleaf", "pine"], near(3.8)), crowd(cast, ["farmer", "worker", "farmer"], [...rows(8, 6.4, 2.1, 0.5, 3), ...rows(7, 5.6, 3.1, 0.5, 6)], h, (x) => -x * 0.12, 1.5), cloud(-4.5, 5.6, -11, 1.3, 0xffffff, 3), cloud(4.2, 6.4, -13, 1.6, 0xffffff, 4)], EVENT, { ...DAY, from: [0, 2.2, 9.4], behind: sky(0x4a9ae0, 0xffe8b8, { sun: [0.83, 0.16, 0.035, 0xfff0a0, 0.8] }) }); },
  donation() { return view([kit("chest", (k) => { CHEST(1.25)(k); coins(150, 0.52, 0.55, 2, 0.31)(k); coins(110, 1.7, 0, 3, 0.75)(k); k.add(box(0.0001, 0.0001, 0.0001), 0, {}); }), jewel([-0.34, 0.86, 0.12], 0.1, 0xe03a4a, [1, 1, 1]), jewel([0.3, 0.88, 0.05], 0.085, 0x3ad080, [1, 1, 1]), jewel([0.95, 0.08, 0.72], 0.085, 0x3a8af0, [1, 1, 1]), jewel([-1.05, 0.08, 0.6], 0.08, 0xc04af0, [1, 1, 1]), put(metal(tinted(new TorusGeometry(0.17, 0.035, 12, 40), GOLD, 0.85)), { at: [0.02, 0.9, 0.22], turn: [0.6, 0.3, 0] }), at(kit("dais", (k) => { k.add(cylinder(2.3, 2.45, 0.16, 48), 0x5a4a78, { y: -0.09 }).add(cylinder(2.32, 2.32, 0.05, 48), 0xe0a838, { y: -0.03, shine: 0.8 }).add(cylinder(2.2, 2.2, 0.06, 48), 0x7a2a3a, { y: -0.02 }); }), 0, 0, 0)], EVENT, { ...DAY, from: [0.5, 1.75, 6.2], to: [0, 0.52, 0], reach: 2.6, lens: 26, behind: (c, w, hh) => { sky(0x1c1440, 0x5a3478, { haze: 0xf0b050 })(c, w, hh); glowAt(c, w / 2, hh * 0.45, w * 0.42, "#ffc860", 0.8); }, lamps: [{ at: [0, 1.5, 0.6], colour: 0xffd070, power: 5 }], bloom: 0.45, before: over(motes(34, 0xffe090, 7, 0.05, 0.8)) }); },
  gift() { const c = 0x7a34c8; return view([kit("present", (k) => { k.add(box(1.3, 0.95, 1.3), c, { y: 0.475, shine: 0.3 }).add(box(1.44, 0.26, 1.44), tone(c, 1.15), { y: 1.06, shine: 0.3 }); for (const r of [0, Math.PI / 2]) k.group({ ry: r }, () => { k.add(box(0.25, 0.97, 1.33), 0xffcc4a, { y: 0.48, shine: 0.7 }).add(box(0.26, 0.29, 1.47), 0xffd860, { y: 1.06, shine: 0.7 }); }); for (let i = 0; i < 14; i++) k.add(ball(0.028), 0xf0d8ff, { x: (chance(i, 1) - 0.5) * 1.1, y: 0.15 + chance(i, 2) * 0.65, z: 0.655 }); k.add(cylinder(2.1, 2.25, 0.14, 48), 0x3a2a68, { y: -0.075 }).add(cylinder(2.12, 2.12, 0.04, 48), 0xe0a838, { y: -0.02, shine: 0.8 }); }), ...[0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * 6.283 + 0.3; const [x, z] = [Math.cos(a), Math.sin(a)]; return metal(cord([[x * 0.03, 1.2, z * 0.03], [x * 0.3, 1.5, z * 0.3], [x * 0.52, 1.45, z * 0.52], [x * 0.38, 1.24, z * 0.38], [x * 0.03, 1.2, z * 0.03]], 0.085, 0xffd050, { gloss: 0.7, flat: 0.35, side: [-z, 0, x], rings: 40 })); }), jewel([0, 1.3, 0], 0.13, 0xff5a8a, [1, 1, 1])], EVENT, { ...DAY, from: [1.4, 2.2, 6.2], to: [0, 0.72, 0], reach: 2.4, lens: 25, behind: (cc, w, hh) => { sky(0x14183e, 0x43307a, { stars: 60, haze: 0x9a5af0 })(cc, w, hh); glowAt(cc, w / 2, hh * 0.45, w * 0.42, "#e0a0ff", 0.7); }, bloom: 0.35, before: over(motes(30, 0xffe8a0, 11, 0.04, 0.85)) }); },
  "diplomatic-marriage"() { const ringOf = (x: number, t: number, c: number, z: number): Mesh => put(metal(tinted(new TorusGeometry(0.72, 0.105, 24, 120), c, 0.88)), { at: [x, 1.0, z], turn: [0.1, t, 0] }); const petals = Array.from({ length: 46 }, (_, i) => put(solid(carvedPetal([0xe04868, 0xf08aa0, 0xffc0cc][i % 3]!), MATERIAL.CLOTH), { at: [(chance(i, 1) - 0.5) * 5, 0.03 + chance(i, 2) ** 6 * 1.8, (chance(i, 3) - 0.3) * 2.4], turn: [chance(i, 4) * 6, chance(i, 5) * 6, chance(i, 6) * 6], size: 0.75 + chance(i, 7) * 0.5 })); return view([ringOf(-0.42, 0.45, GOLD, 0), ringOf(0.42, -0.45, SILVER, 0.05), jewel([-0.55, 1.86, 0.05], 0.17, 0xff3a5a, [1, 0.9, 1]), jewel([0.55, 1.86, 0.05], 0.17, 0x4ab0ff, [1, 0.9, 1]), at(kit("altar", (k) => { k.add(cylinder(1.9, 2.05, 0.2, 48), 0xf0e6d8, { y: -0.1 }).add(cylinder(1.7, 1.7, 0.04, 48), 0xb8344a, { y: 0.005 }); }), 0, 0, 0), ...petals, ...[-2.5, 2.5].map((x) => at(kit("pillar", (k) => { k.add(cylinder(0.22, 0.24, 3.4, 24), 0xf0e6d8, { y: 1.5 }).add(box(0.62, 0.16, 0.62), 0xf6eee0, { y: 3.2 }); for (let i = 0; i < 26; i++) k.add(ball(0.09), [0xf08aa0, 0xffffff, 0x6ab05a][i % 3]!, { x: Math.cos(i * 0.9) * 0.25, y: 0.1 + i * 0.12, z: Math.sin(i * 0.9) * 0.25 }); }), x, 0, -0.8))], EVENT, { ...DAY, from: [0, 1.7, 6.6], to: [0, 1.0, 0], reach: 3, lens: 28, behind: (c, w, hh) => { sky(0x8a4a8a, 0xffc8a0, { haze: 0xffd0b0 })(c, w, hh); glowAt(c, w / 2, hh * 0.42, w * 0.4, "#fff0d0", 0.85); }, room: 0.7, bloom: 0.3, before: over(motes(24, 0xffffff, 3, 0.05, 0.8)) }); },
};
const carvedPetal = (colour: number): BufferGeometry => { const g = new SphereGeometry(0.1, 12, 8); g.scale(1, 0.12, 0.72); return tinted(g, colour, 0.35); };

const mage = (cast: Cast, banner = 0x3a5ad8): Group => cast.unit("human-magicians", banner);
const crag = (seed: number, top: number, wide: number): Group => once(`crag ${seed} ${top}`, () => { const f: Field = (x, y, z) => { const t = (top - y) / 6; const r = wide * (1 + t * 0.9) + (noise(Math.atan2(z, x) * 2 + seed, y * 1.1) - 0.5) * 0.9 + (noise(Math.atan2(z, x) * 5, y * 3 + seed) - 0.5) * 0.3; return Math.max(Math.hypot(x, z * 1.15) - r, y - top - noise(x * 2, z * 2) * 0.12) * 0.6; }; return new Group().add(solid(carve({ field: f, min: [-wide * 2.4, top - 6, -wide * 2.4], max: [wide * 2.4, top + 0.4, wide * 2.4], cell: 0.05, paint: (x, y, z) => (y > top - 0.12 ? blend(0x4a7a3a, 0x6a9a44, noise(x * 4, z * 4)) : tone(0x7a7484, 0.75 + noise(x * 3 + z, y * 5) * 0.5)), gloss: 0.1 }), MATERIAL.SKIN)); });

export const SCENES: Record<string, (cast: Cast) => Shot> = {
  "intro-0"(cast) { const h = hills(0.6, 5, 9); return view([put(ground((x, z) => h(x, z) - 3.2, { grass: 0x3f7a4a, dark: 0x234a3e, paint: (x, z, y, c) => (z > -11 && Math.abs(x - 1.5 - Math.sin(z * 0.4) * 1.6) < 0.7 + z * -0.02 ? 0x3a8ac0 : blend(c, 0x000000, y < -3.4 ? 0.2 : 0)) }), {}), at(crag(3, 0.2, 1.7), -3.3, 0, 0.4), at(mage(cast), -2.75, 0.24, 0.9, 2.5, 0.9), at(kit("blue castle", castle(0xc8c4d0, 0x3a5aa8, 0xe0b040)), 3.7, -3.0, -5.5, 1.1, -0.3), globe(1.75, [0x2a6ad0, 0x4aa8e0, 0x6ac060], [1.9, 4.5, -12], { rough: 2.2, power: 0.3 }), globe(1.05, [0x3a1a6a, 0x8a4ac8, 0xe090ff], [6.4, 5.6, -14], { rough: 3, power: 0.4 })], STORY, { ...NIGHT, to: [0, 1.5, 0], lens: 31, key: { colour: 0xb8ccff, power: 2.2, at: [0.9, 1.2, 0.8] }, behind: sky(0x080a24, 0x3a4a90, { stars: 260, haze: 0x6a4ac0 }), lamps: [{ at: [-2.0, 2.0, 2.2], colour: 0x9ad8ff, power: 10 }], bloom: 0.35, before: over(motes(18, 0xbfe4ff, 4)) }); },
  "intro-1"(cast) { const split = (x: number, y = 0): number => x - Math.sin(y * 2.1) * 0.25; const h = hills(0.35, 5, 4); return view([ground(h, { paint: (x, z, y, c) => (split(x, z) > 0 ? blend(c, noise(x * 2, z * 2) > 0.6 ? 0x3a2a6a : 0x5a3a8a, 0.86) : c) }), at(kit("white castle", castle(0xe8e0d0, 0x3a6ad0, 0x3a6ad0)), -3.3, 0, -2.4, 1.1, 0.25), at(kit("black castle", castle(0x5a4a78, 0x2a1440, 0xd04af0)), 3.3, 0, -2.4, 1.1, -0.25), at(mage(cast, 0x3a7ae8), -1.7, 0.02, 1.9, 2.4, 1.15), at(cast.unit("warlocks", 0x8a2ad0), 1.7, 0.02, 1.9, 2.4, -1.15), lamp(0.14, 0xffffff, [0, 1.25, 1.9]), ...[0, 1, 2].map((j) => put(solidGlow(tinted(cord(Array.from({ length: 15 }, (_, i): V3 => { const t = i / 14; return [-1.2 + t * 2.4, 1.25 + (chance(i, j) - 0.5) * 0.42 * Math.sin(t * Math.PI), 1.9 + j * 0.02]; }), 0.022 - j * 0.004, 0xffffff), (x) => (x < 0 ? 0xa8dcff : 0xe8a0ff))), {})), at(cast.unit("griffins", 0x3a7ae8), -3.3, 2.5, 0.4, 1.3, 1.1), at(cast.unit("ember-wyverns", 0x8a2ad0), 3.3, 2.45, 0.4, 1.4, -1.1)], STORY, { ...DAY, to: [0, 1.5, 0], lens: 31, behind: (c, w, hh) => { sky(0x4a90e0, 0xdcefff)(c, w, hh); c.save(); c.beginPath(); c.moveTo(w, 0); for (let i = 0; i <= 14; i++) c.lineTo(w * (0.5 + (chance(i, 8) - 0.5) * 0.045), (hh * i) / 14); c.lineTo(w, hh); c.clip(); sky(0x120828, 0x6a34a0, { stars: 170, haze: 0x9a4ae0 })(c, w, hh); c.restore(); glowAt(c, w * 0.5, hh * 0.35, w * 0.16, "#ffffff", 0.75); }, lamps: [{ at: [0, 1.5, 2.6], colour: 0xe0d0ff, power: 14 }, { at: [3.4, 3, 1.2], colour: 0xb05aff, power: 26 }], bloom: 0.4, before: over(motes(26, 0xffffff, 6, 0.3)) }); },
  conquest(cast) { const h = hills(0.3, 4, 4); const men = [...rows(10, 9.4, 1.2, 0.3, 2, 0.5), ...rows(9, 8.4, 2.4, 0.3, 4, 0.5), ...rows(7, 7, 3.7, 0.3, 6, 0.5)]; return view([ground(h, { grass: 0x6a6a38, dark: 0x464628, path: trail(0) }), at(kit("taken castle", castle(0xb8aca0, 0x8a4a34, 0xe02a20)), 0, 0, -2.4, 1.3), ...men.map(([x, z], i) => at(cast.unit(["human-swordsmen", "human-pikemen", "human-spearmen"][i % 3]!, 0xc82a20), x, h(x, z), z, 1.75, Math.PI + (chance(i, 1) - 0.5) * 0.25)), at(cast.unit("human-cavalry", 0xc82a20), 0, 0.02, 3.0, 2.0, Math.PI + 0.3)], STORY, { ...DUSK, from: [0, 2.5, 9.4], to: [0, 1.4, 0], behind: sky(0x3a2050, 0xff9a50, { haze: 0xffb060, sun: [0.2, 0.36, 0.028, 0xffd080, 0.9] }), lamps: [{ at: [0, 2.2, 0.6], colour: 0xff9040, power: 16 }], before: over(motes(26, 0xffb060, 9, 0.1)) }); },
  return(cast) { const h = hills(0.5, 6, 3); return view([ground(h, { grass: 0x4a6a80, dark: 0x2a4258, rock: 0x5a6480, snow: 1.6 }), at(portal(), 0, 0, 0, 1.28), at(mage(cast, 0x4a7af0), 0, 0.22, 1.1, 2.9, 0.05), woods(h, 40, 4, ["pine"], near(2.7), 2.4), ...[-1, 1].map((s) => at(kit("standing stone", (k) => { k.add(plate([[-0.2, 0], [0.2, 0], [0.16, 1.1], [0, 1.3], [-0.17, 1.12]], 0.22, 0.05), 0x7a80a0).add(box(0.05, 0.5, 0.02), 0x7ae0ff, { y: 0.68, z: 0.12, glow: true }); }), s * 2.5, 0, 0.9, 1.1, -s * 0.5))], STORY, { ...NIGHT, to: [0, 1.5, 0], behind: (c, w, hh) => { sky(0x070d28, 0x2f5498, { stars: 200, haze: 0x3a8af0 })(c, w, hh); glowAt(c, w / 2, hh * 0.42, w * 0.33, "#6ac8ff", 0.7); }, lamps: [{ at: [0, 1.9, 0.5], colour: 0x6ad0ff, power: 32 }, { at: [0.8, 2, 3.4], colour: 0xffe0b0, power: 7 }], bloom: 0.5, before: over(motes(36, 0x9ae4ff, 5, 0.1)) }); },
  "mastery-win"(cast) { const rings = [0xffffff, 0x4ac85a, 0x3a8af0, 0xf04a2a, 0x9a4af0]; return view([at(kit("spire", (k) => { roundTower(k, 0.95, 5.2, 0xb8aac8, { y: -5.1 }); battlements(k, 1.62, 1.62, -0.02, 0xc8bcd8); window(k, 0.26, 0.5, { y: -1.0, z: 0.93 }, { arch: true }); }), 0, 0.35, 0.4), at(mage(cast, 0x6a3ae0), 0, 0.42, 0.7, 2.7, 0.12), ...rings.map((c, i) => put(new Mesh(new TorusGeometry(1.35 + i * 0.24, 0.035, 10, 120), VEIL(c, 0.92)), { at: [0, 2.35, 0.2], turn: [1.15 + i * 0.13, i * 0.2 - 0.4, 0] })), ...rings.map((c, i) => { const a = i * 1.257 + 0.5; return lamp(0.1, blend(c, 0xffffff, 0.35), [Math.cos(a) * 1.85, 2.35 + Math.sin(a) * 0.85, 0.7]); }), lamp(0.2, 0xffffff, [0, 3.35, 0.4]), ...[[-4.4, -0.6, -1.5, 1.7], [4.5, -0.4, -1.7, 1.8], [-2.4, -1.1, 0.8, 1.3], [2.5, -1.15, 0.8, 1.3], [-6.4, 1.3, -7, 2.1], [6.6, 1.6, -8, 2.3], [0, -1.5, -3, 2.4]].map(([x, y, z, s], i) => cloud(x!, y!, z!, s!, 0xffd8c8, i + 5))], STORY, { ...DUSK, to: [0, 1.6, 0], lens: 32, fill: 0.5, behind: (c, w, hh) => { sky(0x3a2078, 0xffa878, { stars: 90, haze: 0xff90b0 })(c, w, hh); glowAt(c, w / 2, hh * 0.22, w * 0.4, "#fff0c0", 0.85); const d = dice(2); c.fillStyle = "#fff4d0"; for (let i = 0; i < 18; i++) { const a = d() * 6.28; c.globalAlpha = 0.07 + d() * 0.08; c.beginPath(); c.moveTo(w / 2, hh * 0.22); c.lineTo(w / 2 + Math.cos(a) * w, hh * 0.22 + Math.sin(a) * w); c.lineTo(w / 2 + Math.cos(a + 0.07) * w, hh * 0.22 + Math.sin(a + 0.07) * w); c.fill(); } c.globalAlpha = 1; }, lamps: [{ at: [0, 3, 2], colour: 0xfff0c0, power: 22 }], bloom: 0.45, before: over(motes(34, 0xfff0b0, 6, 0.05, 0.8)) }); },
  "mastery-loss"(cast) { const h = hills(0.6, 5, 2.4); return view([ground(h, grim), at(kit("broken spire", (k) => { roundTower(k, 0.62, 2.5, 0x6a6478); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; const u = 0.2 + chance(i, 2) * 0.75; k.add(box(0.42, u, 0.18), tone(0x6a6478, 0.8 + chance(i, 1) * 0.3), { x: Math.sin(a) * 0.6, y: 2.45 + u / 2 - 0.1, z: Math.cos(a) * 0.6, ry: a }); } for (let i = 0; i < 44; i++) k.add(shape.rock(0.07 + chance(i, 1) * 0.16), tone(0x6a6478, 0.75 + chance(i, 2) * 0.35), { x: (chance(i, 3) - 0.5) * 4, y: 0.05, z: (chance(i, 4) - 0.2) * 2.6, facet: true }); door(k, 0.36, 0.42, { z: 0.63 }, { colour: 0x2a1a14 }); }), 0, 0, -0.5, 1.15), at(cast.unit("demon-lord", 0x8a1a1a), 2.7, 0.05, 0.7, 2.0, -0.6), at(cast.unit("shadow-demons", 0x8a1a1a), -2.9, 0.05, 1.2, 1.9, 0.6), ...[[-2, 4.9, -5, 1.9], [2.4, 5.1, -6, 2.1], [0.2, 5.4, -7, 2.4], [-5.6, 4.6, -7, 2], [6, 4.7, -7, 2]].map(([x, y, z, s], i) => cloud(x!, y!, z!, s!, 0x3a2a48, i + 2)), woods(h, 30, 7, ["dead"], near(3.2), 2.6)], STORY, { ...NIGHT, to: [0, 1.75, 0], key: { colour: 0xc87aa0, power: 1.8, at: [0.9, 1.1, 0.6] }, rims: [0xff4a5a, 0xa04aff], rim: 1.7, behind: sky(0x0e0818, 0x6a1f44, { stars: 40, haze: 0xb02a5a }), lamps: [{ at: [0, 2.7, 1.2], colour: 0xff3a5a, power: 14 }], bloom: 0.35, before: over(motes(26, 0xff6a7a, 8, 0.2)) }); },
  "game-win"(cast) { const h = hills(0.35, 5, 4); return view([ground(h, { path: trail(0.4) }), at(kit("gold castle", castle(0xf0e8d8, 0x3a6ad8, 0xffc83a)), 0, 0, -2.4, 1.3), at(building("house 0"), -3.4, 0, -0.5, 1.6, 0.45), at(building("house 1"), 3.4, 0, -0.5, 1.6, -0.45), crowd(cast, ["farmer", "worker", "farmer"], [...rows(8, 7, 1.7, 0.4, 3, 0.6), ...rows(8, 6.8, 2.8, 0.4, 5, 0.6)], h, (x) => (x > 0 ? -1.1 : 1.1), 1.6), at(mage(cast, 0x3a6ad8), 0.1, 0.02, 3.1, 2.3, 0), at(cast.unit("pegasai", 0x3a6ad8), -3.0, 2.35, 0.2, 1.5, 0.7), at(cast.unit("angel", 0x3a6ad8), 3.0, 2.25, 0.2, 1.5, -0.6), woods(h, 46, 8, ["broadleaf", "pine"], near(5.0)), cloud(-5.2, 5.2, -10, 1.6, 0xffffff, 3), cloud(5.6, 5.8, -12, 1.8, 0xffffff, 6)], STORY, { ...DAY, from: [0, 2.2, 9.4], to: [0, 1.6, 0], lens: 31, behind: (c, w, hh) => { sky(0x3a8ae0, 0xffe2b0, { sun: [0.5, 0.2, 0.03, 0xfff2b0, 0.9] })(c, w, hh); }, bloom: 0.25, before: over((c, w, hh) => { const d = dice(12); for (let i = 0; i < 90; i++) { c.save(); c.translate(d() * w, d() * hh * 0.9); c.rotate(d() * 6); c.fillStyle = ["#ffd040", "#f05a5a", "#5ab0ff", "#8ae06a", "#ffffff"][i % 5]!; c.fillRect(-3, -1.5, 6, 3); c.restore(); } }) }); },
  "game-loss"(cast) { const h = hills(0.35, 4.5, 4); return view([ground(h, { ...grim, path: trail(0.3) }), at(kit("ruin", ruin(0x8a8078)), 0, 0, -1.6, 1.4), at(kit("war flag", (k) => flag(k, 0xb01a1a, 2.0, {}, 1.0)), 1.5, 0, 1.6), at(cast.unit("elder-wyrm", 0xb01a1a), -2.7, 1.5, 0.6, 1.6, 0.8), at(kit("fallen", (k) => { k.group({ x: -1.3, z: 2.4, rx: -1.35, y: 0.06 }, () => { k.add(plate([[-0.3, 0.34], [-0.3, 0], [-0.17, -0.26], [0, -0.4], [0.17, -0.26], [0.3, 0], [0.3, 0.34]], 0.07, 0.02), 0xd8a840, { shine: 0.75 }).add(plate([[-0.23, 0.27], [-0.23, 0], [-0.12, -0.2], [0, -0.3], [0.12, -0.2], [0.23, 0], [0.23, 0.27]], 0.09, 0.02), 0x3a5ab8); }); k.group({ x: -0.55, z: 2.7, y: 0.0, rz: 0.22 }, () => { k.add(plate([[-0.05, 0.0], [0.05, 0.0], [0.05, 0.75], [-0.05, 0.75]], 0.03, 0.01), 0xc4ccd6, { shine: 0.9 }).add(box(0.34, 0.06, 0.07), 0xd8a840, { y: 0.78, shine: 0.8 }).add(cylinder(0.03, 0.03, 0.2, 8), 0x5a3018, { y: 0.9 }); }); }), 0, 0, 0), ...[[-1.5, 3.4, -4, 1.4], [1.3, 4.4, -5, 1.7], [3.8, 3.6, -5, 1.5]].map(([x, y, z, s], i) => cloud(x!, y!, z!, s!, 0x3a3034, i + 8)), woods(h, 26, 7, ["dead"], near(4.2), 2.5)], STORY, { ...DUSK, to: [0, 1.6, 0], key: { colour: 0xff9a60, power: 1.9, at: [-1.1, 0.9, 0.7] }, behind: sky(0x180c14, 0xa83a18, { haze: 0xff6a20 }), lamps: [{ at: [0.4, 1.4, 0.8], colour: 0xff7a20, power: 26 }, { at: [-1.6, 1.2, 0.8], colour: 0xff7a20, power: 14 }], bloom: 0.45, before: over(motes(60, 0xff9a40, 9, 0.05)) }); },
  "city-enchant"() { const h = hills(0.35, 5, 3.6); const aura = new MeshPhysicalMaterial({ color: 0x7ad0ff, transparent: true, opacity: 0.2, roughness: 0.05, clearcoat: 1, depthWrite: false, emissive: 0x3a9af0, emissiveIntensity: 0.5 }); const orb = new Mesh(new SphereGeometry(3.05, 64, 40), aura); return view([ground(h, { grass: 0x3f7a5a, dark: 0x28524a }), at(kit("night castle", castle(0xd0c8d8, 0x3a5ac0, 0xffc83a)), 0, 0, -0.6, 1.2), at(building("house 0"), -1.7, 0, 1.15, 1.15, 0.4), at(building("house 1"), 1.7, 0, 1.15, 1.15, -0.4), put(orb, { at: [0, 0.25, -0.3], size: [1, 1.18, 0.9] }), ...[0.35, 0.95, 1.55].map((t, i) => put(new Mesh(new TorusGeometry(3.07 * Math.cos(Math.asin(t * 0.55)), 0.018, 8, 140), VEIL(0xd0f0ff, 0.7 - i * 0.15)), { at: [0, 0.25 + 3.6 * t * 0.55, -0.3], turn: [Math.PI / 2, 0, 0], size: [1, 0.9, 1] })), ...Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * 6.283 + 0.3; return lamp(0.055, 0xffffff, [Math.cos(a) * 3.0, 1.35 + (i % 3) * 0.55, Math.sin(a) * 2.4 - 0.3]); }), woods(h, 50, 8, ["pine", "broadleaf"], near(3.9))], STORY, { ...NIGHT, to: [0, 1.75, 0], lens: 31, key: { colour: 0xb8d0ff, power: 2, at: [-0.9, 1.3, 0.9] }, behind: (c, w, hh) => { sky(0x0a1236, 0x3f64b0, { stars: 200, haze: 0x4a7ae0, sun: [0.84, 0.18, 0.02, 0xf0f4ff, 0.6] })(c, w, hh); glowAt(c, w / 2, hh * 0.45, w * 0.36, "#7ac8ff", 0.5); }, lamps: [{ at: [0, 1.6, 2.4], colour: 0xffd080, power: 14 }], bloom: 0.45, before: over(motes(30, 0xc8f0ff, 7, 0.1)) }); },
};
