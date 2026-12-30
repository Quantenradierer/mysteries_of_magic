// Shared parts of the finished map models (docs/art/models-3d.md, G): masonry, roofs, flags, crystals. Faces nobody can see
// from above (undersides, the inside of a pole) are left out: these models are small, and there are many of them.
import { BoxGeometry, BufferAttribute, BufferGeometry, ConeGeometry, IcosahedronGeometry, PlaneGeometry, Vector3 } from "three";
import { tileHash } from "../../terrain-art";
import { Kit, type ModelGeometry, type Paint, type Placed } from "../kit";
import { lathe, sheet, sweep, type V3 } from "../shapes";

export const TAU = Math.PI * 2;
export const HALF = Math.PI / 2;
export const WOOD = 0x9a6b3c;
export const STONE = 0xd3cec2;
export const GOLD = 0xf0bf4a;
export const LIGHT = 0xffd27a;

/** A fixed "random" number from 0 to 1. */
export const rnd = (a: number, b: number): number => tileHash("solarius", a, b) / 4294967296;

/** A darker (below 1) or lighter shade of a colour. */
export function shade(c: number, f: number): number {
  const part = (s: number): number => Math.min(255, Math.round(((c >> s) & 255) * f)) << s;
  return part(16) | part(8) | part(0);
}

/** From one colour to another, `t` from 0 to 1. */
export function blend(a: number, b: number, t: number): number {
  const k = Math.min(1, Math.max(0, t));
  const part = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s;
  return part(16) | part(8) | part(0);
}

export function around(n: number, r: number, each: (x: number, z: number, angle: number, i: number) => void, from = 0): void {
  for (let i = 0; i < n; i++) {
    const a = from + (i / n) * TAU;
    each(Math.cos(a) * r, Math.sin(a) * r, a, i);
  }
}

/** The turn about y that faces a thing at `angle` on a circle away from its middle. */
export const outward = (angle: number): number => HALF - angle;

/**
 * Builds a map model: baked shade and reflections like a finished figure, but no moving parts, so no rig. The gait only
 * switches the kit to finished models.
 */
export function still(build: (k: Kit) => void): ModelGeometry {
  const k = new Kit({ walk: "march", strike: "slash" });
  build(k);
  const { lit, glow } = k.build();
  return { lit, glow };
}

/** A box standing on y = 0, without its underside. 10 triangles. */
export function block(w: number, h: number, d: number): BufferGeometry {
  const g = new BoxGeometry(w, h, d).translate(0, h / 2, 0);
  const index = [...g.index!.array];
  index.splice(18, 6);
  g.setIndex(index);
  return g;
}

/** A gable roof from y = 0, its ridge along x. 6 triangles. */
export function gable(w: number, h: number, d: number): BufferGeometry {
  const [x, z] = [w / 2, d / 2];
  const [l, r]: [V3, V3] = [[-x, h, 0], [x, h, 0]];
  const [fl, fr, bl, br]: [V3, V3, V3, V3] = [[-x, 0, z], [x, 0, z], [-x, 0, -z], [x, 0, -z]];
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array([l, fl, r, r, fl, fr, r, br, l, l, br, bl, r, fr, br, l, bl, fl].flat()), 3));
  g.computeVertexNormals();
  return g;
}

/** A flat panel facing +z, standing on y = 0: a door, a window. 2 triangles. */
export const panel = (w: number, h: number): BufferGeometry => new PlaneGeometry(w, h).translate(0, h / 2, 0);

/** A round wall from y = 0, open below; closed on top unless `open`. */
export const drum = (bottom: number, top: number, h: number, sides = 8, open = false): BufferGeometry => lathe([[bottom, 0], [top, h]], sides, { ends: ["open", open ? "open" : 0] });

/** A pointed roof from y = 0, open below. */
export const spire = (r: number, h: number, sides = 8): BufferGeometry => new ConeGeometry(r, h, sides, 1, true).translate(0, h / 2, 0);

/** A crystal: a prism with a point. 3 triangles for each side. */
export const crystal = (r: number, h: number, sides = 5, tip = 0.35): BufferGeometry => sweep([{ at: [0, 0, 0], w: r * 0.8 }, { at: [0, h * (1 - tip), 0], w: r }], { sides, ends: ["open", h * tip] });

/** A pole with the owner's flag, which flies towards +x. 34 triangles; the flag shines, so its colour is never in shade. */
export function flag(k: Kit, banner: number, h: number, at: Placed = {}, w = 0.16): void {
  k.group(at, () => {
    k.add(drum(0.009, 0.007, h, 4, true), WOOD);
    const row = (y: number): V3[] => [0, 0.34, 0.68, 1].map((t) => [0.006 + t * w, y - t * w * 0.12 + Math.sin(t * 5.5) * w * 0.03, Math.sin(t * 5.5) * w * 0.12]);
    // The folds of the cloth are painted: a glowing colour takes no shade.
    k.add(sheet([row(h), row(h - w * 0.62)], 0), (x) => shade(banner, 1.04 - Math.max(0, Math.sin(((x - 0.006) / w) * 5.5 + 0.6)) * 0.26), { glow: true });
    k.add(sheet([row(h).reverse(), row(h - w * 0.62).reverse()], 0), (x) => shade(banner, 0.84 + Math.max(0, Math.sin(((x - 0.006) / w) * 5.5 + 0.6)) * 0.2), { glow: true });
    k.add(crystal(0.013, 0.03, 4, 0.6), GOLD, { y: h - 0.004 });
  });
}

/** Flat faces, each a convex outline seen counter-clockwise, with hard edges between them. */
export function faces(list: readonly (readonly V3[])[]): BufferGeometry {
  const points = list.flatMap((f) => f.slice(2).flatMap((p, i) => [...f[0]!, ...f[i + 1]!, ...p]));
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
  g.computeVertexNormals();
  return g;
}

/**
 * A pitched roof from y = 0, its ridge along x: it flattens towards the eaves, in `rows` courses with a thick edge. With
 * `verge` its ends are open boards that stand over a gable wall; without, they are closed.
 */
export function pitched(w: number, h: number, d: number, rows = 2, verge = false, thick = 0.01): BufferGeometry {
  const list: V3[][] = [];
  const line = Array.from({ length: rows + 1 }, (_, i): [number, number] => { const t = i / rows; return [h * (1 - t) * (1 - 0.3 * t), (t * d) / 2]; });
  const wide = (i: number): number => (w / 2) * (i === 0 ? 1.03 : 1);
  const push = (s: number, f: V3[]): void => void list.push(s > 0 ? f : f.reverse());
  for (const s of [1, -1]) {
    for (let i = 0; i < rows; i++) {
      const [[y, z], [v, u], a, b] = [line[i]!, line[i + 1]!, wide(i), wide(i + 1)];
      push(s, [[-a, y, s * z], [-b, v, s * u], [b, v, s * u], [a, y, s * z]]);
      for (const e of [1, -1]) {
        if (verge) push(s * e, [[e * a, y, s * z], [e * a, y - thick, s * z], [e * b, v - thick, s * u], [e * b, v, s * u]]);
        else if (s > 0) push(e, i === 0 ? [[e * a, y, 0], [e * b, v, u], [e * b, v, -u]] : [[e * a, y, -z], [e * a, y, z], [e * b, v, u], [e * b, v, -u]]);
      }
    }
    push(s, [[-w / 2, 0, (s * d) / 2], [-w / 2, -thick, s * d * 0.48], [w / 2, -thick, s * d * 0.48], [w / 2, 0, (s * d) / 2]]);
  }
  return faces(list);
}
/** The colours of a pitched roof: courses in turn a little lighter and darker, a dark lower edge, and its ends. */
export const tiles = (colour: number, h: number, rows: number, ends: number): Paint => (_x, y, _z, n) => {
  if (Math.abs(n.x) > 0.9) return ends;
  if (y < 0) return shade(colour, 0.66);
  const row = Array.from({ length: rows }, (_, i) => i + 1).filter((i) => y < h * (1 - i / rows) * (1 - (0.3 * i) / rows)).length;
  return shade(colour, rows === 2 ? [1.1, 0.93][row]! : [1.13, 0.92, 1.03, 0.88][row % 4]!);
};

/** A round-headed tree of a garden or a street. 36 triangles. */
export function gardenTree(k: Kit, x: number, z: number, h: number, green = 0x5f9c40): void {
  const r = h * 0.34;
  k.group({ x, z, ry: x * 40 }, () => {
    k.add(drum(0.009, 0.007, h * 0.45, 3, true), WOOD);
    k.add(lathe([[r * 0.5, h * 0.3], [r, h * 0.5], [r * 0.8, h * 0.82]], 6, { ends: ["open", h * 0.18] }), (_x, y) => blend(shade(green, 0.72), shade(green, 1.3), (y / h - 0.35) * 1.6), { s: [1, 1, 0.92] });
  });
}
/** A bush, or a row of them as a hedge. 18 triangles. */
export const shrub = (k: Kit, x: number, z: number, r: number, green = 0x5a9440, long = 1, turn = 0): void => void k.add(lathe([[r, -0.01], [r * 0.85, r * 0.6]], 6, { ends: ["open", r * 0.4] }), (_x, y) => (y > 0 ? shade(green, 1.18) : shade(green, 0.8)), { x, z, ry: turn, s: [long, 1, 1] });

/** Beaten earth or paving along a line on the ground. 2 triangles for each step. */
export function way(k: Kit, points: readonly (readonly [x: number, z: number])[], w: number, colour: number, y = 0.006): void {
  const rows = points.map(([x, z], i): V3[] => {
    const [a, b] = [points[Math.max(0, i - 1)]!, points[Math.min(points.length - 1, i + 1)]!];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const n = (w / 2 / Math.hypot(dx, dz)) * (0.88 + rnd(i, points.length) * 0.24);
    return [[x + dz * n, y, z - dx * n], [x - dz * n, y, z + dx * n]];
  });
  k.add(sheet(rows, 0), colour);
}
/** A fence of posts and one rail along a line. */
export function fence(k: Kit, points: readonly (readonly [x: number, z: number])[], colour = 0xb08a5a, h = 0.034): void {
  points.forEach(([x, z], i) => {
    k.add(drum(0.006, 0.005, h + 0.006, 3), colour, { x, z });
    const next = points[i + 1];
    if (next) k.add(sweep([{ at: [x, h * 0.75, z], w: 0.0045 }, { at: [next[0], h * 0.75, next[1]], w: 0.0045 }], { sides: 3, ends: ["open", "open"], side: Math.abs(next[0] - x) > Math.abs(next[1] - z) ? [0, 0, 1] : [1, 0, 0] }), shade(colour, 1.12));
  });
}

export interface HouseLook {
  w?: number;
  d?: number;
  /** Height of the walls. */
  h?: number;
  roof: number;
  wall?: number;
  /** Height of the roof over the walls. */
  rise?: number;
  chimney?: boolean;
  /** Rows of windows. */
  floors?: number;
  /** 0 a house among many, 1 with open gables, 2 seen from close by: a timber frame, a plinth and a ridge. */
  fine?: 0 | 1 | 2;
  /** Walls hide its foot: no door and no windows on the ground. */
  hidden?: boolean;
  timber?: number;
}

/** A house with its door to +z. About 35 triangles, or 55 and 120 if it is finer. */
export function cottage(k: Kit, at: Placed, { w = 0.14, d = 0.105, h = 0.075, roof, wall = 0xf0e4c8, rise = 0.075, chimney = false, floors = 1, fine = 0, hidden = false, timber = 0x7d5531 }: HouseLook): void {
  k.group(at, () => {
    k.add(block(w, h, d), (_x, y) => (y > h / 2 ? shade(wall, 1.04) : shade(wall, 0.9)));
    const [rows, high, wide] = [fine === 2 ? 3 : 2, rise * 1.12, d * (fine ? 1.42 : 1.34)];
    k.group({ y: h - rise * 0.12 }, () => {
      k.add(pitched(w * (fine ? 1.2 : 1.1), high, wide, rows, fine > 0, fine === 2 ? 0.013 : 0.01), tiles(roof, high, rows, fine ? shade(timber, 1.25) : shade(wall, 0.96)), { crisp: true });
      if (fine === 2) k.add(gable(w * 1.25, 0.011, 0.02), shade(roof, 0.78), { y: high - 0.004 });
    });
    if (fine) k.add(faces([1, -1].map((e): V3[] => { const f: V3[] = [[(e * w) / 2, h, d / 2], [(e * w) / 2, h, -d / 2], [(e * w) / 2, h + rise * 0.84, 0]]; return e > 0 ? f : f.reverse(); })), wall);
    if (chimney) {
      k.add(block(0.022, 0.056, 0.024), 0xb39f8e, { x: w * 0.28, y: h + rise * 0.5, z: -d * 0.16 });
      if (fine === 2) k.add(block(0.029, 0.01, 0.031), 0xcbbcab, { x: w * 0.28, y: h + rise * 0.5 + 0.052, z: -d * 0.16 });
    }
    if (!hidden) k.add(panel(0.027, 0.046), 0x6b4426, { z: d / 2 + 0.0016 });
    for (let f = hidden ? 1 : 0; f < floors; f++) {
      const y = 0.028 + f * 0.042;
      for (const x of f === 0 ? [-0.33, 0.33] : [-0.3, 0, 0.3]) k.add(panel(0.021, 0.023), LIGHT, { x: x * w, y, z: d / 2 + 0.0016, glow: true });
      if (f > 0) k.add(panel(w, 0.007), timber, { y: f * 0.042 + 0.015, z: d / 2 + 0.0008 });
    }
    if (fine === 0) return;
    // The other three sides have a window each.
    k.add(panel(0.02, 0.024), LIGHT, { y: h - 0.044, z: -d / 2 - 0.0016, ry: Math.PI, x: w * 0.2, glow: true });
    for (const e of [1, -1]) k.add(panel(0.02, 0.024), LIGHT, { x: (e * w) / 2 + e * 0.0016, y: h - 0.044, ry: e * HALF, glow: true });
    if (fine === 1) return;
    k.add(block(w + 0.01, 0.014, d + 0.01), 0xa9a294);
    for (const e of [1, -1]) {
      for (const x of [-0.47, 0.47]) k.add(panel(0.011, h), timber, { x: x * w, z: e * (d / 2 + 0.001), ry: e > 0 ? 0 : Math.PI });
      k.add(panel(d, 0.01), timber, { x: e * (w / 2 + 0.001), y: h - 0.006, ry: e * HALF });
      k.add(panel(0.01, rise * 0.72), timber, { x: e * (w / 2 + 0.001), y: h, ry: e * HALF });
      for (const z of [-0.46, 0.46]) k.add(panel(0.011, h), timber, { x: e * (w / 2 + 0.001), z: z * d, ry: e * HALF });
    }
  });
}

/** A round tower: walls, a wider crown and a pointed roof in the owner's colour, broad at its eaves. About 75 triangles. */
export function tower(k: Kit, x: number, z: number, r: number, h: number, roof: number, { wall = STONE, sides = 8, peak = 2.4, y = 0 }: { wall?: number; sides?: number; peak?: number; y?: number } = {}): void {
  k.group({ x, y, z }, () => {
    k.add(lathe([[r * 1.14, 0], [r * 0.94, h * 0.84], [r * 1.24, h * 0.9], [r * 1.24, h]], sides, { ends: ["open", 0] }), (_x, py) => (py > h * 0.87 ? shade(wall, 1.1) : blend(shade(wall, 0.84), wall, py / h)));
    const up = r * peak;
    k.add(lathe([[r * 1.46, 0], [r * 0.72, up * 0.4]], sides, { ends: ["open", up * 0.6] }), (_x, py) => blend(shade(roof, 0.84), shade(roof, 1.2), py / up), { y: h - 0.002 });
    k.add(panel(r * 0.42, r * 0.7), LIGHT, { y: h * 0.62, z: r * 1.02, glow: true });
  });
}

/** The ground a place stands on: a low, uneven mound that rounds off into the earth, so that no edge ever floats. A plain colour darkens to its rim. */
export function ground(k: Kit, r: number, colour: Paint, { sides = 26, top = 0.03, seed = 1, wild = 0.06 }: { sides?: number; top?: number; seed?: number; wild?: number } = {}): void {
  // Slow waves in and out: a soft outline, not a jagged one.
  const wave = (a: number): number => 1 - wild * (1 + 0.55 * Math.sin(a * 2 + seed) + 0.45 * Math.sin(a * 3 + seed * 2.7));
  const rings: readonly (readonly [number, number])[] = [[0.8, top], [0.97, top * 0.72], [1.06, -0.09]];
  const points: number[] = [0, top, 0];
  const index: number[] = [];
  rings.forEach(([f, y], j) => {
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU;
      points.push(Math.cos(a) * r * f * wave(a), y, Math.sin(a) * r * f * wave(a));
      const [p, q] = [1 + j * sides + i, 1 + j * sides + ((i + 1) % sides)];
      if (j === 0) index.push(0, q, p);
      else index.push(p - sides, q - sides, p, q - sides, q, p);
    }
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  k.add(g, typeof colour === "function" ? colour : (x, y, z) => shade(colour, y < top * 0.5 ? 0.7 : 1.05 - 0.17 * (Math.hypot(x, z) / r) ** 2));
}

/**
 * A clump of leaves round its middle: `rows` rings between two poles, uneven like foliage, with soft light. Triangles:
 * `sides` × 2 × `rows`.
 */
export function leafage(r: number, sides: number, rows: number, seed: number, rough = 0.2): BufferGeometry {
  const points: number[] = [];
  const index: number[] = [];
  const put = (elevation: number, a: number, k: number): void => void points.push(Math.cos(a) * Math.cos(elevation) * r * k, Math.sin(elevation) * r * k, Math.sin(a) * Math.cos(elevation) * r * k);
  put(-HALF, 0, 0.72);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < sides; i++) put(rows === 2 ? (j ? 0.5 : -0.4) : ((j + 1) / (rows + 1) - 0.5) * Math.PI, ((i + (j % 2) / 2) / sides) * TAU, 1 + (rnd(i + j * 31, seed) - 0.5) * rough * 2);
  put(HALF, 0, 1.06);
  const last = points.length / 3 - 1;
  const at = (j: number, i: number): number => 1 + j * sides + (i % sides);
  for (let i = 0; i < sides; i++) {
    index.push(0, at(0, i), at(0, i + 1), last, at(rows - 1, i + 1), at(rows - 1, i));
    for (let j = 1; j < rows; j++) {
      const [a, b, c, d] = [at(j - 1, i), at(j - 1, i + 1), at(j, i), at(j, i + 1)];
      if (j % 2) index.push(a, c, b, b, c, d);
      else index.push(a, c, d, a, d, b);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * A stone of about radius `r`: a round lump cut by a few planes, so it has broad faces with worn edges between them. What
 * lies deeper than `sunk` × r in the ground is left out.
 */
export function boulder(r: number, seed: number, detail = 1, { sunk = 0.35, size = [1, 1, 1] as V3 } = {}): BufferGeometry {
  const cuts = Array.from({ length: 9 }, (_, i) => {
    const [y, a] = [rnd(i, seed + 5) * 1.5 - 0.5, i * 2.4 + rnd(i, seed + 6)];
    const w = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y)));
    return { n: new Vector3(Math.cos(a) * w, y, Math.sin(a) * w).normalize(), d: 0.7 + rnd(i, seed + 7) * 0.2 };
  });
  const ball = new IcosahedronGeometry(1, detail);
  const position = ball.getAttribute("position");
  const out: Vector3[] = [];
  for (let t = 0; t < position.count; t += 3) {
    const tri = [0, 1, 2].map((c) => {
      const p = new Vector3().fromBufferAttribute(position, t + c);
      const [i, j] = [Math.round(p.x * 40) + Math.round(p.y * 40) * 83, Math.round(p.z * 40) + 200];
      p.multiplyScalar(0.96 + rnd(i + 9000, j + seed * 211) * 0.1);
      for (const { n, d } of cuts) p.addScaledVector(n, -Math.max(0, p.dot(n) - d) * 0.92);
      return p.set(p.x * size[0] * r, Math.max(p.y * size[1], -sunk) * r, p.z * size[2] * r);
    });
    if (tri.some((p) => p.y > -sunk * r + 1e-6)) out.push(...tri);
  }
  ball.dispose();
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(out.flatMap((p) => [p.x, p.y, p.z])), 3));
  g.computeVertexNormals();
  // The edges are worn: the light goes a little way round them.
  const normal = g.getAttribute("normal");
  const sums = new Map<string, Vector3>();
  const key = (p: Vector3): string => `${Math.round((p.x / r) * 200)},${Math.round((p.y / r) * 200)},${Math.round((p.z / r) * 200)}`;
  out.forEach((p, i) => { const n = new Vector3().fromBufferAttribute(normal, i); const sum = sums.get(key(p)); if (sum) sum.add(n); else sums.set(key(p), n); });
  out.forEach((p, i) => { const n = new Vector3().fromBufferAttribute(normal, i).lerp(sums.get(key(p))!.clone().normalize(), 0.45).normalize(); normal.setXYZ(i, n.x, n.y, n.z); });
  return g;
}
/** Stone: light above, dark at its foot, and what grows on its level faces. */
export const stony = (low: number, high: number, r: number, cover?: number): Paint => (_x, y, _z, n) => (cover !== undefined && n.y > 0.86 ? cover : blend(low, high, 0.3 + (y / r) * 0.35 + n.y * 0.4));

/** The same shape with a flat face for each triangle, so that a paint can tell the faces apart by their normal. */
export function cut(g: BufferGeometry): BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g;
  if (flat !== g) g.dispose();
  flat.computeVertexNormals();
  return flat;
}
/** For glowing crystals, which take no shade: some faces are a little darker than others. */
export const gleam = (paint: Paint, depth = 0.3): Paint => (x, y, z, n) => shade(typeof paint === "number" ? paint : paint(x, y, z, n), 1.02 - depth * (0.5 - 0.5 * (n.x * 0.55 + n.y * 0.6 + n.z * 0.58)));
