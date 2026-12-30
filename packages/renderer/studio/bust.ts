// Head and shoulders of a person for the wizards' portraits: a sculpted face, eyes, hair and beard in locks, robes and
// jewellery. The head's middle is at 0, it is about 0.8 wide to each side, the face looks to +z, the crown is at y = 1.1.
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, Group, type Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { sweep, type V3 } from "../src/map3d/shapes";
import { ball, blend, both, type Carving, carve, cut, egg, type Field, limb, melt, relief, rope, spot, step } from "./sculpt";
import { dice, put, solid, surface } from "./stage";

const SKIN = surface("sculpt", { sheen: 0.25 });
const CLOTH = surface("sculpt", { sheen: 0.6 });
const HAIR = surface("sculpt");
const METAL = surface("sculpt", { metal: 0.95 });
const GEM = surface("sculpt", { coat: 1 });
const SPARK = new MeshBasicMaterial({ color: 0xffffff });
const EYE = surface("sculpt", { coat: 1 });
export const MATERIAL = { SKIN, CLOTH, HAIR, METAL, GEM };

export const GOLD = 0xe8b04a;
export const SILVER = 0xcfd8e4;

type Tint = number | ((x: number, y: number, z: number) => number);

/** Colours any geometry for the sculpt material. */
export function tinted(g: BufferGeometry, paint: Tint, gloss = 0.3): BufferGeometry {
  const p = g.getAttribute("position");
  const c = new Color();
  const colours = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    c.set(typeof paint === "number" ? paint : paint(p.getX(i), p.getY(i), p.getZ(i)));
    colours.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new BufferAttribute(colours, 3));
  g.setAttribute("aGloss", new BufferAttribute(new Float32Array(p.count).fill(gloss), 1));
  return g;
}

/** A smooth cord through points; `w` its half width along the way (0 to 1), `flat` its thickness against its width. */
export function cord(points: readonly V3[], w: number | ((t: number) => number), paint: Tint | ((x: number, y: number, z: number, t: number, strand: number) => number), { gloss = 0.3, rings = 22, sides = 10, flat = 1, side = [1, 0, 0] as V3 } = {}): BufferGeometry {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, "centripetal");
  const width = typeof w === "number" ? () => w : w;
  const g = sweep(Array.from({ length: rings + 1 }, (_, i) => { const t = i / rings; const p = curve.getPoint(t); return { at: [p.x, p.y, p.z] as V3, w: Math.max(0.0015, width(t)), h: Math.max(0.0015, width(t) * flat) }; }), { sides, ends: [0.004, 0.004], side });
  // The cord's own `t` for colours: rings come first in the sweep, `sides` points each.
  const count = g.getAttribute("position").count;
  const ts = Array.from({ length: count }, (_, i) => Math.min(1, Math.floor(i / sides) / rings));
  let i = 0;
  return tinted(g, typeof paint === "number" ? paint : (x, y, z) => (paint as (x: number, y: number, z: number, t: number, strand: number) => number)(x, y, z, ts[i]!, i++ % sides), gloss);
}

export const cloth = (g: BufferGeometry): Mesh => solid(g, CLOTH);
export const metal = (g: BufferGeometry): Mesh => solid(g, METAL);
export const hair = (g: BufferGeometry): Mesh => solid(g, HAIR);
export const skin = (g: BufferGeometry): Mesh => solid(g, SKIN);
export const jewel = (at: V3, r: number, colour: number, size: V3 = [1, 1, 0.6]): Mesh => put(solid(tinted(new SphereGeometry(r, 24, 16), (_x, y) => blend(colour, 0xffffff, step(-r, r, y) * 0.35), 1), GEM), { at, size });

export interface Face {
  skin: number;
  /** Narrow and soft (a woman's) 0 to broad and square 1. */
  heavy?: number;
  /** Lines of age, 0 to 1. */
  age?: number;
  lips?: number;
  full?: number;
  iris: number;
  glow?: boolean;
  /** Colour of the eyelids. */
  lid?: number;
  brows: number;
  thick?: number;
  /** Raises the outer ends of brows (stern) or lowers them (kind). */
  stern?: number;
  open?: number;
  nose?: number;
  hook?: number;
  ears?: "round" | "pointed" | "none";
  blush?: number;
  smile?: number;
  /** Changes the finished colour of a point of the skin: war paint, scales. */
  marks?(c: number, x: number, y: number, z: number): number;
  extra?(f: Field): Field;
}

const EYES: V3 = [0.29, 0.05, 0.56];

export function face(f: Face): Group {
  const { heavy = 0.5, age = 0, open = 0.5, nose = 1, hook = 0, full = 0.5, smile = 0.2, stern = 0.3, thick = 1 } = f;
  const jaw = 0.5 + heavy * 0.12;
  const skull = melt(0.3,
    egg([0, 0.3, -0.14], [0.76, 0.82, 0.88]),
    egg([0, -0.34, 0.14], [jaw, 0.56, 0.58]),
    egg([0, -0.1, 0.24], [0.6, 0.5, 0.52]));
  const chin = egg([0, -0.84 - heavy * 0.03, 0.46], [0.14 + heavy * 0.09, 0.12, 0.15]);
  const cheeks = both(egg([0.4, -0.16, 0.5], [0.19, 0.14, 0.17]));
  const brow = both(limb([0.1, 0.24, 0.72], [0.48, 0.24 + stern * 0.02, 0.54], 0.045 + heavy * 0.045, 0.05));
  const muzzle = egg([0, -0.5, 0.52], [0.27, 0.24, 0.24]);
  const base = melt(0.17, melt(0.26, skull, chin), cheeks, brow, muzzle);
  const hollow = both(egg([0.29, 0.06, 0.82], [0.2, 0.13, 0.19]));
  const lids = both(ball(EYES, 0.196));
  const bridge = limb([0, 0.16, 0.7], [0, -0.17, 0.86 + 0.05 * nose + hook * 0.06], 0.05, 0.07);
  const tip = egg([0, -0.235 - hook * 0.05, 0.9 + 0.06 * nose], [0.085 + heavy * 0.02, 0.075, 0.085]);
  const wings = both(egg([0.088 + heavy * 0.015, -0.255, 0.82], [0.058, 0.052, 0.08]));
  const noseF = melt(0.09, bridge, tip, wings);
  const lift = smile * 0.075;
  const broad = 0.235 + smile * 0.02;
  const upper = both(rope([[0, -0.485, 0.79], [0.075, -0.47, 0.778], [broad, -0.505 + lift, 0.66]], [0.032 + full * 0.01, 0.031 + full * 0.01, 0.008]));
  const lower = both(rope([[0, -0.575, 0.765], [0.11, -0.562, 0.745], [broad - 0.02, -0.512 + lift, 0.665]], [0.038 + full * 0.018, 0.034 + full * 0.014, 0.008]));
  const line = both(rope([[0, -0.527, 0.85], [0.1, -0.522, 0.82], [broad, -0.508 + lift, 0.69]], [0.012, 0.01, 0.003]));
  let field = cut(0.13, base, hollow);
  field = melt(0.07, field, lids);
  field = melt(0.1, field, noseF);
  field = melt(0.035, field, upper, lower);
  field = cut(0.03, field, line);
  field = cut(0.03, field, both(egg([0.045, -0.295, 0.87], [0.026, 0.02, 0.034])));
  // The almond of the open eye.
  const [w, h] = [0.16, 0.04 + open * 0.045];
  const tilt = 0.06 + stern * 0.1;
  const almond = both((x, y, z) => { const [u, v] = [x - EYES[0], y - EYES[1] - (x - EYES[0]) * tilt]; return Math.max((Math.hypot(u / w, v / (v > 0 ? h : h * 0.8)) - 1) * h * 0.9, 0.42 - z); });
  field = cut(0.012, field, almond);
  if (age > 0) {
    const lines = both((x, y, z) => Math.min(
      rope([[0.14, -0.27, 0.83], [0.24, -0.4, 0.75], [0.28, -0.56, 0.62]], [0.012, 0.014, 0.004])(x, y, z),
      rope([[0.12, -0.035, 0.76], [0.25, -0.13, 0.76], [0.4, -0.06, 0.66]], [0.006, 0.01, 0.003])(x, y, z)));
    const forehead: Field = (x, y, z) => (z < 0.3 ? 1 : Math.min(...[0.44, 0.55, 0.66].map((h2, i) => Math.hypot(y - h2 - Math.sin(x * 7 + i) * 0.012, Math.max(0, Math.abs(x) - 0.34 + i * 0.05) * 0.4) - 0.004)));
    field = cut(0.05 * age, field, lines);
    const was = field;
    field = (x, y, z) => { const d = was(x, y, z); return Math.abs(d) > 0.08 ? d : d + 0.013 * age * (1 - step(0, 0.035, forehead(x, y, z))); };
  }
  if (f.ears !== "none") {
    const ear = both(f.ears === "pointed"
      ? cut(0.05, melt(0.08, egg([0.8, -0.02, -0.06], [0.06, 0.2, 0.13]), limb([0.81, 0.08, -0.08], [1.06, 0.5, -0.26], 0.085, 0.012)), egg([0.87, 0.04, 0.0], [0.045, 0.16, 0.07]))
      : cut(0.05, melt(0.05, egg([0.79, 0, -0.06], [0.06, 0.2, 0.14]), egg([0.76, -0.17, -0.02], [0.05, 0.08, 0.07])), egg([0.86, 0.01, 0.0], [0.045, 0.12, 0.075])));
    field = melt(0.05, field, ear);
  }
  const neck = limb([0, -0.5, -0.12], [0, -1.7, -0.2], 0.32 + heavy * 0.1, 0.38 + heavy * 0.1);
  field = melt(0.14, field, neck);
  if (f.extra) field = f.extra(field);

  const red = blend(f.skin, 0xc83a28, 0.45);
  const lipColour = f.lips ?? blend(f.skin, 0x9a3a34, 0.5);
  const paint = (x: number, y: number, z: number): number => {
    const a = Math.abs(x);
    let c = f.skin;
    if (z > 0) {
      const warm = f.blush ?? 0.4;
      c = blend(c, red, warm * Math.max(spot(a, y, [0.42, -0.2], 0.3, 0.24) * 0.9, spot(a, y, [0, -0.24], 0.16, 0.14) * 0.75));
      if (f.lid !== undefined) c = blend(c, f.lid, spot(a, y, [0.3, 0.14], 0.24, 0.15) * 0.85);
      const m = Math.min(upper(x, y, z), lower(x, y, z));
      c = blend(lipColour, c, step(0.0, 0.028, m));
      c = blend(c, blend(f.skin, 0x1a0c0a, 0.75), 1 - step(0.0, 0.016, line(x, y, z)));
      // A dark edge round the open eye: lashes.
      const e = almond(x, y, 0.8);
      if (y > EYES[1] - 0.03) c = blend(c, 0x22140f, (1 - step(0.0, 0.034, e)) * 0.95);
      else c = blend(c, blend(f.skin, 0x5a2018, 0.6), (1 - step(0.0, 0.018, e)) * 0.7);
    } else if (a > 0.7) c = blend(c, red, 0.25);
    return f.marks ? f.marks(c, x, y, z) : c;
  };
  const out = new Group();
  out.name = "face";
  const headSkin = skin(carve({ field, min: [-1.2, -1.75, -1.15], max: [1.2, 1.3, 1.15], cell: 0.0165, paint, gloss: (x, y, z) => (z > 0 && upper(x, y, z) < 0.01 || lower(x, y, z) < 0.01 ? 0.62 : 0.36), shade: 0.55 }));
  headSkin.name = "head-skin";
  out.add(headSkin);
  const lidColour = f.lid ?? blend(f.skin, 0x000000, 0.14);
  for (const s of [-1, 1]) {
    const sideName = s < 0 ? "left" : "right";
    // Looking at the viewer, slightly towards the camera.
    const iris = (x: number, y: number, z: number): number => {
      const r = Math.hypot(x + s * 0.008, y - 0.004) / 0.172;
      if (z < 0) return 0xf3ece4;
      if (f.glow) return blend(0xffffff, f.iris, step(0.1, 0.62, r));
      if (r < 0.26) return 0x080608;
      if (r < 0.62) return blend(blend(f.iris, 0xffffff, 0.28 * step(0.05, -0.08, y)), 0x0a0608, step(0.5, 0.62, r) * 0.85 + step(0.02, 0.09, y) * 0.35);
      return blend(0xf6f1ea, 0xd8b8ac, step(0.75, 1, r));
    };
    const eye = solid(tinted(new SphereGeometry(0.172, 96, 72), iris, 0.85), EYE);
    eye.name = `eye-${sideName}`;
    if (f.glow) { eye.material = EYE.clone(); (eye.material as typeof EYE).emissive = new Color(f.iris); (eye.material as typeof EYE).emissiveIntensity = 0.9; }
    out.add(put(eye, { at: [s * EYES[0], EYES[1], EYES[2]] }));
    // Articulated upper and lower eyelids tucked inside the eye socket, rotated during blinks.
    const upperLid = put(skin(tinted(new SphereGeometry(0.1755, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.54), lidColour, 0.34)), { at: [s * EYES[0], EYES[1], EYES[2]], turn: [-0.92, 0, 0] });
    upperLid.name = `lid-upper-${sideName}`;
    upperLid.castShadow = false;
    out.add(upperLid);
    const lowerLid = put(skin(tinted(new SphereGeometry(0.1745, 24, 12, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.44), blend(f.skin, 0x000000, 0.08), 0.32)), { at: [s * EYES[0], EYES[1], EYES[2]], turn: [0.85, 0, 0] });
    lowerLid.name = `lid-lower-${sideName}`;
    lowerLid.castShadow = false;
    out.add(lowerLid);
    // The light in the eye, always in the same place: it makes a small picture look alive.
    if (!f.glow) out.add(put(solid(tinted(new SphereGeometry(0.017, 12, 10), 0xffffff, 1), SPARK), { at: [s * EYES[0] - 0.035, EYES[1] + 0.035, EYES[2] + 0.166] }));
    if (thick > 0) {
      const browGroup = new Group();
      browGroup.name = `brow-${sideName}`;
      for (let i = 0; i < 3; i++) {
        const o = (i - 1) * 0.022 * thick;
        browGroup.add(hair(cord([[s * 0.1, 0.268 - stern * 0.1 + o * 0.6, 0.775], [s * 0.27, 0.3 + o, 0.745], [s * 0.42, 0.285 + stern * 0.06 + o * 0.5, 0.635], [s * 0.5, 0.225 + stern * 0.07, 0.53]], (t) => 0.034 * thick * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.17)) ** 0.7, i % 2 ? blend(f.brows, 0xffffff, 0.12) : f.brows, { flat: 0.7 })));
      }
      out.add(browGroup);
    }
  }
  return out;
}

export interface HairLook {
  colour: number;
  light?: number;
  /** Where the hair ends: y of the tips. */
  long: number;
  /** Height of the hairline on the forehead. */
  line?: number;
  volume?: number;
  wave?: number;
  seed?: number;
  /** Combed back instead of parted. */
  back?: boolean;
  /** Locks lie in front of the shoulders. */
  front?: number;
  /** Worn under a hat: no locks on the crown. */
  under?: boolean;
}

const streaked = (dark: number, light: number, seed: number) => {
  const d = dice(seed);
  const deep = blend(dark, 0x000000, 0.45);
  return (): ((x: number, y: number, z: number, t: number, strand: number) => number) => {
    const m = d();
    // Each lock has strands of its own, light and dark side by side.
    const strands = Array.from({ length: 24 }, () => d());
    return (_x, _y, _z, t, strand) => {
      const k = strands[strand % 24]!;
      const c = blend(dark, light, m * 0.45 + k * 0.55);
      return blend(c, deep, Math.min(0.8, (k < 0.28 ? 0.55 : 0) + step(0.75, 0, t * 2.2) * 0.3 + (t > 0.7 ? (t - 0.7) * 0.8 : 0)));
    };
  };
};

/** Hair: a cap in fine strands, and locks that fall from the parting over the sides and the back. */
export function locks({ colour, light = blend(colour, 0xffffff, 0.3), long, line = 0.62, volume = 1, wave = 0.05, seed = 1, back = false, front = 0, under = false }: HairLook): Group {
  const out = new Group();
  out.name = "locks";
  const v = volume;
  const strand: Field = (x, y, z) => { const a = Math.atan2(x, back ? y - 0.1 : z * 0.6 + 0.3); return 0.014 * Math.sin(a * 34 + Math.sin(y * 5 + z * 4) * 1.4) + 0.008 * Math.sin(a * 71 + y * 9); };
  // Free of hair: the face under the hairline, which rises to the middle and falls to the temples.
  const bare: Field = (x, y, z) => Math.max(y - (line - 0.95 * Math.max(0, Math.abs(x) - 0.36)), 0.12 - z + Math.max(0, Math.abs(x) - 0.62) * 0.4);
  const cap = cut(0.06, relief(egg([0, 0.31, -0.18], [0.81 * v, 0.87 * v, 0.95 * v]), strand), bare);
  const capMesh = hair(carve({ field: cut(0.05, cap, (_x, y) => y + 0.45), min: [-1.1, -0.6, -1.4], max: [1.1, 1.4, 1.1], cell: 0.018, paint: (x, y, z) => blend(colour, light, 0.35 + 0.35 * Math.sin(Math.atan2(x, z * 0.6 + 0.3) * 19 + y * 3)), gloss: 0.5 }));
  capMesh.name = "hair-cap";
  out.add(capMesh);
  const paint = streaked(colour, light, seed);
  const d = dice(seed + 7);
  if (long < -0.2) for (const s of [-1, 1]) for (let layer = 0; layer < 2; layer++) for (let i = 0; i < 13; i++) {
    const a = 0.98 + (i / 12) * 2.1 + d() * 0.08; // from the temple (0 is ahead) to the back
    const [sx, cz] = [Math.sin(a) * s, Math.cos(a)];
    const r = (0.83 + layer * 0.06 + d() * 0.04) * v;
    const end = long + d() * 0.3 + (i > 8 ? 0.1 : 0);
    const w = wave * (0.5 + d());
    const forward = i < 4 ? front : 0;
    const p: V3[] = [[s * 0.07, 1.1 * v - 0.02 + layer * 0.03, back ? 0.35 - i * 0.06 : 0.42 - i * 0.085], [sx * r * 0.72, 0.86 * v, cz * r * 0.8 - 0.1], [sx * r * 1.02, 0.35, cz * r * 0.95 - 0.12], [sx * (r + 0.03 + w), -0.2, cz * r * 0.9 - 0.12 + forward * 0.12]];
    for (let y = -0.65, n = 1; y > end; y -= 0.42, n++) p.push([sx * (r + 0.04 + (n % 2 ? -w : w)) + s * 0.04 * n, y, cz * r * 0.8 - 0.1 + forward * (0.25 + n * 0.12)]);
    p.push([sx * (r + 0.02) + s * 0.03, end, cz * r * 0.72 - 0.08 + forward * 0.5]);
    if (under) p.splice(0, 2, [sx * r * 0.86, 0.62, cz * r * 0.86 - 0.12]);
    const rootPt = p[0]!;
    const g = cord(p, (t) => 0.1 * v * (t < 0.12 ? 0.35 + t * 5.4 : 1) * (1 - Math.max(0, t - 0.72) * 3.3), paint(), { rings: 40, gloss: 0.42, flat: 0.72, sides: 22 });
    g.translate(-rootPt[0], -rootPt[1], -rootPt[2]);
    const strandMesh = put(hair(g), { at: rootPt });
    strandMesh.name = "hair-strand";
    strandMesh.userData = { side: s, index: i, layer };
    out.add(strandMesh);
  }
  return out;
}

export interface BeardLook {
  colour: number;
  light?: number;
  /** y of its tip. */
  tip: number;
  /** Half its width at the chin. */
  wide?: number;
  moustache?: number;
  /** Long thin ends of the moustache. */
  droop?: number;
  cheeks?: boolean;
  seed?: number;
  forks?: number;
  curl?: number;
}

/** A beard in locks from the jaw to its tip, and a moustache. */
export function beard({ colour, light = blend(colour, 0xffffff, 0.3), tip, wide = 0.42, moustache = 1, droop = 0, cheeks = true, seed = 3, forks = 1, curl = 0.03 }: BeardLook): Group {
  const out = new Group();
  out.name = "beard";
  const paint = streaked(colour, light, seed);
  const d = dice(seed);
  const n = cheeks ? 15 : 7;
  for (let layer = 0; layer < 3; layer++) for (let i = 0; i < n; i++) {
    const u = (i / (n - 1)) * 2 - 1 + (d() - 0.5) * 0.05;
    const a = u * (cheeks ? 1.42 : 0.55);
    // Along the jaw from ear to ear; the inner layers start under the lip.
    const root: V3 = [Math.sin(a) * (0.62 - layer * 0.13), -0.74 + Math.abs(u) ** 1.6 * (cheeks ? 0.62 : 0.1) - layer * 0.02 + (layer === 2 ? 0.02 : 0), Math.cos(a) * (0.58 + layer * 0.08) + 0.08];
    const fork = forks > 1 ? Math.sign(u || 1) * 0.17 : 0;
    const end = tip + Math.abs(u) * (-0.72 - tip) * 0.62 + d() * 0.14 * Math.min(1, -tip - 0.8);
    const mid = (root[1] + end) / 2;
    const p: V3[] = [root, [root[0] * 1.02 + u * 0.04, root[1] - 0.16, root[2] + 0.06], [u * wide * 0.95 + fork * 0.6 + (d() - 0.5) * curl * 2, mid, 0.62 + layer * 0.07 - Math.abs(u) * 0.12], [u * wide * 0.3 + fork + (d() - 0.5) * curl, end, 0.72 + layer * 0.03]];
    const g = cord(p, (t) => 0.082 * (0.7 + t * 0.7) * (1 - Math.max(0, t - 0.55) * 2.15), paint(), { rings: 26, gloss: 0.32, sides: 20 });
    g.translate(-root[0], -root[1], -root[2]);
    const strandMesh = put(hair(g), { at: root });
    strandMesh.name = "beard-strand";
    strandMesh.userData = { u, index: i, layer };
    out.add(strandMesh);
  }
  // Under the lip.
  for (let i = -2; i <= 2; i++) {
    const p: V3[] = [[i * 0.055, -0.655, 0.735], [i * 0.07, -0.76, 0.75], [i * 0.075, -0.93, 0.7]];
    const g = cord(p, (t) => 0.045 * (1 - t * 0.6), paint(), { sides: 18 });
    g.translate(-p[0]![0], -p[0]![1], -p[0]![2]);
    const strandMesh = put(hair(g), { at: p[0]! });
    strandMesh.name = "beard-strand";
    strandMesh.userData = { u: i * 0.2, index: i + 2, layer: 3 };
    out.add(strandMesh);
  }
  if (moustache > 0) for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const o = i * 0.026;
    const p: V3[] = [[s * 0.015, -0.385 - o * 0.7, 0.86], [s * 0.13, -0.41 - o, 0.845], [s * 0.27, -0.5 - o * 1.3 - droop * 0.05, 0.73], [s * (0.34 - droop * 0.03), -0.62 - o - droop * 0.55, 0.66 + droop * 0.06]];
    const g = cord(p, (t) => 0.044 * moustache * (0.6 + Math.sin(t * Math.PI) * 0.7) * (1 - Math.max(0, t - 0.7) * 2.8), paint(), { gloss: 0.35, sides: 20 });
    g.translate(-p[0]![0], -p[0]![1], -p[0]![2]);
    const strandMesh = put(hair(g), { at: p[0]! });
    strandMesh.name = "moustache-strand";
    strandMesh.userData = { side: s, index: i };
    out.add(strandMesh);
  }
  return out;
}

export interface RobeLook {
  colour: number;
  trim: number;
  /** The garment under it, seen in the neck. */
  under?: number;
  /** A high collar behind the head: its height. */
  collar?: number;
  inside?: number;
  /** Depth of the neckline. */
  open?: number;
  pattern?(x: number, y: number, z: number): number | undefined;
  fur?: number;
}

/** Shoulders in a robe with a trimmed neckline, and if wanted a standing collar. */
export function robe({ colour, trim, under = blend(colour, 0x000000, 0.45), collar = 0, inside = blend(colour, 0xffffff, 0.12), open = 0.5, pattern, fur }: RobeLook): Group {
  const out = new Group();
  out.name = "robe";
  const folds: Field = (x, y, z) => 0.022 * Math.sin(Math.atan2(x, 0.9 - y * 0.2) * 17 + Math.sin(z * 3 + y * 2) * 0.9) * step(0.5, 1.1, Math.abs(x) + (-1.6 - y) * 0.7);
  const body = melt(0.35, egg([0, -2.75, -0.2], [1.5, 1.35, 0.8]), both(egg([1.1, -2.1, -0.22], [0.55, 0.52, 0.55])), limb([0, -1.2, -0.2], [0, -1.9, -0.2], 0.52, 0.75));
  const neckline: Field = (x, y, z) => (z < -0.1 ? 1 : (Math.abs(x) - (y + 1.62 + open * 0.9) * 0.62) * 0.85);
  const outer = cut(0.05, cut(0.05, relief(body, folds), neckline), limb([0, -0.8, -0.18], [0, -1.6, -0.18], 0.5, 0.5));
  const box = { min: [-1.9, -3.0, -1.2] as V3, max: [1.9, -1.0, 1.0] as V3, cell: 0.024 };
  out.add(cloth(carve({ ...box, field: outer, paint: (x, y, z) => pattern?.(x, y, z) ?? blend(colour, blend(colour, 0xffffff, 0.2), step(-2.6, -1.4, y) * 0.4), gloss: 0.3 })));
  out.add(cloth(carve({ ...box, field: cut(0.04, (x, y, z) => body(x, y, z) + 0.07, limb([0, -0.8, -0.18], [0, -1.35, -0.18], 0.47, 0.47)), paint: under, gloss: 0.15 })));
  // The trim follows the edge of the neckline down the chest.
  const top = -1.32;
  const low = -1.62 - open * 0.9;
  for (const s of [-1, 1]) {
    const at = (y: number): V3 => { const x = Math.max(0, (y - low) * 0.62); let z = 1; while (z > -0.2 && body(x, y, z) > -0.01) z -= 0.01; return [s * x, y, z + 0.02]; };
    const ys = Array.from({ length: 7 }, (_, i) => top - 0.06 - ((top - 0.06 - low) * i) / 6);
    out.add(fur === undefined ? metal(cord([[s * 0.56, top + 0.02, -0.32], ...ys.map(at)], 0.045, trim, { gloss: 0.75, rings: 40 })) : hair(tuft([[s * 0.62, top + 0.02, -0.5], ...ys.map(at)], 0.17, fur, s + 5)));
    if (low > -2.5) out.add(metal(cord([at(low + 0.001), [s * 0.02, low - 0.3, at(low)[2] + 0.02], [s * 0.02, -2.9, at(low)[2] + 0.1]], 0.045, trim, { gloss: 0.75 })));
  }
  if (collar > 0) {
    // A standing collar: open in front, highest behind the ears.
    const wall: Field = (x, y, z) => {
      const flare = 0.62 + (y + 1.5) * 0.38;
      const [p, q] = [x / flare, (z + 0.24) / (flare * 0.92)];
      return (Math.abs(Math.hypot(p, q) - 1) * flare - 0.028) * 0.8;
    };
    const height: Field = (x, y, z) => y - (-1.5 + collar * (0.62 + 0.38 * step(0.5, -0.6, z)) - 0.14 * Math.cos(Math.atan2(x, -z - 0.2) * 3) * collar);
    const gap: Field = (x, _y, z) => (z < 0 ? 1 : Math.abs(x) - 0.42 - (z < 0.2 ? 0.3 : 0));
    const f = cut(0.03, (x, y, z) => Math.max(wall(x, y, z), height(x, y, z), -1.62 - y), gap);
    const edge = (x: number, y: number, z: number): number => { const h = height(x, y, z); return h > -0.075 ? trim : Math.hypot(x, z + 0.24) < 0.62 + (y + 1.5) * 0.38 ? inside : colour; };
    out.add(cloth(carve({ field: f, min: [-1.9, -1.7, -1.9], max: [1.9, -1.4 + collar, 0.9], cell: 0.021, paint: edge, gloss: (x, y, z) => (height(x, y, z) > -0.075 ? 0.7 : 0.3) })));
  }
  return out;
}

/** A roll of fur along a line: many short tufts. */
export function tuft(line: readonly V3[], r: number, colour: number, seed = 1): BufferGeometry {
  const curve = new CatmullRomCurve3(line.map((p) => new Vector3(...p)));
  const d = dice(seed);
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 230; i++) {
    const t = d();
    const p = curve.getPoint(t);
    const dir = new Vector3(d() - 0.5, d() - 0.65, d() - 0.25).normalize().multiplyScalar(r);
    const b = p.clone().add(dir);
    const c = p.clone().add(dir.multiplyScalar(1.5)).add(new Vector3(0, -r * 0.35, 0));
    parts.push(cord([[p.x, p.y, p.z], [b.x, b.y, b.z], [c.x, c.y, c.z]], (k) => r * 0.34 * (1 - k * 0.95), blend(colour, d() > 0.5 ? 0xffffff : 0x2a1a10, d() * 0.25), { rings: 5, sides: 5, gloss: 0.1 }));
  }
  return joined(parts);
}
export function joined(parts: BufferGeometry[]): BufferGeometry {
  return mergeGeometries(parts)!;
}

/** A pendant on a chain at the end of the neckline. */
export function pendant(colour: number, kind: "gem" | "star" | "sun" | "skull" | "leaf" | "eye" | "flame", { y = -1.72, z = 0.72, chain = GOLD, size = 1 } = {}): Group {
  const out = new Group();
  out.name = "pendant";
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
    const t = i / 9;
    out.add(put(metal(tinted(new SphereGeometry(0.026, 10, 8), chain, 0.85)), { at: [s * (0.06 + 0.42 * Math.sin((t * Math.PI) / 2)), y + 0.17 + t * 0.42, z - t * t * 0.36] }));
  }
  const g = new Group();
  const flat = (field: Field, paint: Carving["paint"], m: "metal" | "gem"): void => void g.add(solid(carve({ field, min: [-0.34, -0.34, -0.12], max: [0.34, 0.34, 0.16], cell: 0.009, paint, gloss: m === "metal" ? 0.8 : 0.95, shade: 0.5 }), m === "metal" ? METAL : GEM));
  if (kind === "gem" || kind === "eye" || kind === "sun") {
    if (kind === "sun") for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.add(metal(cord([[Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0], [Math.cos(a) * (i % 2 ? 0.23 : 0.3), Math.sin(a) * (i % 2 ? 0.23 : 0.3), 0]], (t) => 0.04 * (1 - t), chain, { gloss: 0.85, rings: 4 }))); }
    flat((x, y, zz) => Math.max(Math.hypot(Math.hypot(x, kind === "eye" ? y * 1.5 : y) - 0.17, zz) - 0.035, -1), chain, "metal");
    g.add(jewel([0, 0, 0], kind === "eye" ? 0.13 : 0.155, colour, kind === "eye" ? [1.2, 0.85, 0.6] : [1, 1, 0.6]));
    if (kind === "eye") g.add(jewel([0, 0, 0.065], 0.045, 0x101018, [0.6, 1.4, 0.5]));
  } else if (kind === "star") flat((x, y, zz) => { const a = Math.atan2(x, y); const k = Math.cos(((a * 5) / (Math.PI * 2) - Math.round((a * 5) / (Math.PI * 2))) * ((Math.PI * 2) / 5)); const r = Math.hypot(x, y); return Math.max(r * k * 0.8 - 0.105 - (1 - k) * -0.5, Math.abs(zz) - 0.06 + r * 0.18) * 0.7; }, colour, "metal");
  else if (kind === "leaf") flat((x, y, zz) => Math.max(Math.hypot(Math.abs(x) + 0.17, y) - 0.3, Math.abs(zz - x * x * 2) - 0.035 - 0.012 * Math.cos((y + Math.abs(x)) * 60)) * 0.8, colour, "gem");
  else if (kind === "flame") flat(melt(0.07, egg([0, -0.09, 0], [0.13, 0.13, 0.07]), limb([0, -0.05, 0], [0.03, 0.25, 0], 0.09, 0.008), limb([-0.07, -0.06, 0], [-0.13, 0.1, 0], 0.05, 0.006), limb([0.07, -0.06, 0], [0.13, 0.06, 0], 0.05, 0.006)), (_x, y) => blend(0xffd23a, colour, step(-0.14, 0.12, y)), "gem");
  else g.add(put(skullOf(colour), { size: 0.2, at: [0, 0.03, 0] }));
  g.name = "pendant-charm";
  out.add(put(g, { at: [0, y - 0.05, z + 0.05], size }));
  return out;
}

/** A bare skull, the size of a head. `glow` lights its eyes. */
export function skullOf(colour: number, glow?: number): Group {
  const cranium = melt(0.22, egg([0, 0.32, -0.12], [0.76, 0.76, 0.86]), egg([0, -0.12, 0.32], [0.5, 0.42, 0.42]), both(limb([0.32, -0.12, 0.6], [0.62, -0.02, 0.2], 0.1, 0.08)), both(limb([0.08, 0.27, 0.74], [0.5, 0.24, 0.52], 0.075, 0.07)));
  const jaw = melt(0.12, both(limb([0.12, -0.86, 0.5], [0.5, -0.6, 0.12], 0.1, 0.08)), both(limb([0.5, -0.6, 0.12], [0.56, -0.12, 0], 0.08, 0.05)), egg([0, -0.52, 0.5], [0.27, 0.26, 0.2]));
  let f = melt(0.06, cranium, jaw);
  f = cut(0.07, f, both(egg([0.27, 0.05, 0.74], [0.19, 0.17, 0.28])));
  f = cut(0.04, f, both(limb([0.03, -0.08, 0.8], [0.065, -0.22, 0.86], 0.03, 0.05)));
  f = cut(0.05, f, both(egg([0.5, -0.36, 0.5], [0.14, 0.17, 0.3])));
  const was = f;
  // Teeth: grooves, and the gap between the rows.
  f = (x, y, z) => { const d = was(x, y, z); return Math.abs(d) > 0.1 || z < 0.45 || y > -0.36 || y < -0.7 || Math.abs(x) > 0.27 ? d : d + 0.022 * Math.max(0, Math.cos(x * 62)) ** 6 + 0.03 * (1 - step(0, 0.02, Math.abs(y + 0.53))); };
  const g = new Group();
  g.name = "skull";
  const bone = skin(carve({ field: f, min: [-1, -1.1, -1.1], max: [1, 1.2, 1], cell: 0.018, paint: (x, y, z) => blend(colour, 0x5a4a38, (spot(Math.abs(x), y, [0.27, 0.05], 0.32, 0.3) * (z > 0.3 ? 0.55 : 0)) + (y < -0.36 && z > 0.4 ? 0.12 : 0)), gloss: 0.4, shade: 0.75 }));
  bone.name = "skull-bone";
  g.add(bone);
  if (glow !== undefined) for (const s of [-1, 1]) {
    const m = EYE.clone();
    m.emissive = new Color(glow);
    m.emissiveIntensity = 0.75;
    m.onBeforeCompile = EYE.onBeforeCompile;
    const eye = put(solid(tinted(new SphereGeometry(0.075, 20, 16), glow, 1), m), { at: [s * 0.27, 0.05, 0.58] });
    eye.name = "skull-eye";
    g.add(eye);
  }
  return g;
}

/** Horns, antlers: a tapering cord with rings. */
export const horn = (points: readonly V3[], w: number, colour: number, tip = blend(colour, 0x2a1a10, 0.6)): Mesh =>
  skin(cord(points, (t) => w * (1 - t * 0.93) * (1 + 0.07 * Math.sin(t * 60)), (_x, _y, _z, t) => blend(colour, tip, step(0.45, 1, t)), { rings: 60, sides: 14, gloss: 0.5 }));
