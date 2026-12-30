// Pieces that several race bodies share (docs/art/models-3d.md, A). Heads are built in the space of a human head: its middle
// at 0, half its width 0.07, the face at z = 0.066.
import { BufferAttribute, BufferGeometry } from "three";
import { type Kit, type Paint, shape } from "../kit";
import { lathe, oval, type Ring, sheet, sweep, type V3 } from "../shapes";
import { strapped } from "./sets";
import { both, CREAM, DARK_LEATHER, DARK_STEEL, type Dress, type EquipmentSet, type Fit, GOLD, type Measures, shade, spike, STEEL, withLeg } from "./soldier";

/** Leaves out a piece of a set. */
export const NONE = (): void => {};
/** A set worn without headgear. */
export const BARE_HEAD: Partial<EquipmentSet> = { covers: "none", head: NONE };

export const inHead = (k: Kit, m: Measures, build: () => void): void => void k.group({ y: m.head.y, z: m.head.z, s: m.head.r / 0.07 }, build);
export const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Presses every second point of a sweep of `sides` towards its axis (at `z`) by `deep` at its height: folds, locks of hair. Costs no triangles. */
export function fluted(g: BufferGeometry, sides: number, deep: (y: number) => number, z = 0): BufferGeometry {
  const p = g.getAttribute("position") as BufferAttribute;
  const rings = Math.floor(p.count / sides) * sides;
  for (let i = 0; i < rings; i++) {
    const f = 1 + deep(p.getY(i)) * (i % sides % 2 ? -1 : 0.35);
    p.setX(i, p.getX(i) * f);
    p.setZ(i, z + (p.getZ(i) - z) * f);
  }
  g.computeVertexNormals();
  return g;
}
/** Hair, a mane or a beard through `rings`: locks side by side, darker in the furrows between them. `sides` is even. */
export function hair(k: Kit, rings: readonly Ring[], colour: number, sides: number, ends: readonly [number | "open", number | "open"], deep = 0.1, tufts = 0): void {
  const g = sweep(rings, { sides, ends });
  const p = g.getAttribute("position") as BufferAttribute;
  const furrows = new Set<string>();
  rings.forEach(({ at: [x, , z] }, j) => {
    for (let i = 0; i < sides; i++) {
      const n = j * sides + i;
      const f = i % 2 ? 1 - deep : 1 + deep * 0.3;
      p.setX(n, x + (p.getX(n) - x) * f);
      p.setZ(n, z + (p.getZ(n) - z) * f);
      if (j === 0) p.setY(n, p.getY(n) + (i % 2 ? tufts : -tufts));
      if (i % 2) furrows.add([p.getX(n), p.getY(n), p.getZ(n)].join());
    }
  });
  g.computeVertexNormals();
  const [light, dark] = [shade(colour, 1.08), shade(colour, 0.74)];
  k.add(g, (x, y, z) => (furrows.has([x, y, z].join()) ? dark : light));
}
/**
 * A mane that stands up along `line`: [height, depth, how high it stands, which way in radians from the front over the top].
 * Every second lock is short; the roots are lighter than the tips.
 */
export function ridge(k: Kit, line: readonly (readonly [number, number, number, number])[], half: number, colour: number): void {
  const base = (s: number): V3[] => line.map(([y, z], i) => [s * half * (i === 0 || i === line.length - 1 ? 0.3 : 1), y, z]);
  const tips = line.map(([y, z, high, turn], i): V3 => { const h = high * (i % 2 ? 1 : 0.5); return [0, y + Math.sin(turn) * h, z + Math.cos(turn) * h]; });
  const paint = (x: number): number => (x === 0 ? shade(colour, 0.85) : shade(colour, 1.4));
  k.add(sheet([tips, base(1)], 0), paint).add(sheet([base(-1), tips], 0), paint);
}
/** Living skin: warm cheeks, and a little shade under the chin. */
export const rosy = (skin: number) => (x: number, y: number, z: number): number => (z > 0.02 && Math.abs(x) > 0.03 && y > -0.05 && y < 0 ? (shade(skin, 1.04) & 0xff0000) | (shade(skin, 0.9) & 0xff00) | (shade(skin, 0.88) & 0xff) : y < -0.075 ? shade(skin, 0.92) : skin);

/** A person's head without face or hair. `jaw` widens the chin. */
export function skull(k: Kit, skin: Paint, sides: number, jaw = 1): void {
  k.add(sweep([{ at: [0, -0.082, 0.016], w: 0.022 * jaw, h: 0.02 }, { at: [0, -0.064, 0.01], w: 0.044 * jaw, h: 0.044 }, { at: [0, -0.026, 0.004], w: 0.062, h: 0.062 }, { at: [0, 0.02, 0], w: 0.067, h: 0.066 }, { at: [0, 0.058, -0.004], w: 0.052, h: 0.054 }], { sides, ends: [0.006, 0.016] }), skin);
}

/** The neck of a head that shows it. */
export const neck = (k: Kit, skin: number, w = 0.032): void => void k.add(sweep([{ at: [0, -0.12, -0.01], w: w * 1.1 }, { at: [0, -0.05, -0.004], w }], { sides: 6, ends: ["open", "open"] }), shade(skin, 0.86));

/** An eye; `plain` saves triangles where a helmet shades it. */
export const eye = (k: Kit, s: number, at: V3, colour = 0x221a18, r = 0.0115, plain = false): void => void k.add(plain ? shape.gem(r * 1.1) : shape.rock(r), colour, { x: s * at[0], y: at[1], z: at[2], s: [0.85, 1.3, 0.6] });
export const brow = (k: Kit, s: number, colour: number, tilt = 0.14, at: V3 = [0.028, 0.024, 0.06]): void => void k.add(shape.box(0.028, 0.008, 0.012), colour, { x: s * at[0], y: at[1], z: at[2], rz: s * tilt, ry: s * 0.35 });

/** A pointed piece bent once: an ear, a tusk, a horn. `flat` is its thickness against its width. */
export const point = (from: V3, mid: V3, tip: V3, w: number, { flat = 1, sides = 4, side = [0, 1, 0] as V3, full = 0.8 } = {}): BufferGeometry =>
  sweep([{ at: from, w, h: w * flat }, { at: mid, w: w * full, h: w * full * flat }, { at: tip, w: 0.002, h: 0.002 }], { sides, ends: ["open", "open"], side });

/** Lifts every second point of the lower edge of a sweep: torn cloth, fur. */
export function ragged(g: BufferGeometry, sides: number, by: number): BufferGeometry {
  const p = g.getAttribute("position") as BufferAttribute;
  for (let i = 1; i < sides; i += 2) p.setY(i, p.getY(i) + by);
  g.computeVertexNormals();
  return g;
}

/** The halves of a shape at +x and at -x, for cloth that hangs on two legs. It has corners at x = 0. */
function halves(g: BufferGeometry): readonly [BufferGeometry, BufferGeometry] {
  const flat = g.toNonIndexed();
  g.dispose();
  const [p, n] = [flat.getAttribute("position"), flat.getAttribute("normal")];
  const half = (side: 1 | -1): BufferGeometry => {
    const [points, normals]: [number[], number[]] = [[], []];
    for (let i = 0; i < p.count; i += 3) {
      if ((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) * side < 0) continue;
      for (let j = i; j < i + 3; j++) {
        points.push(p.getX(j), p.getY(j), p.getZ(j));
        normals.push(n.getX(j), n.getY(j), n.getZ(j));
      }
    }
    return new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(points), 3)).setAttribute("normal", new BufferAttribute(new Float32Array(normals), 3));
  };
  return [half(1), half(-1)];
}

export interface TunicLook {
  /** From the waist to the hem, in human tiles. */
  drop?: number;
  flare?: number;
  /** The colour of the lowest edge. */
  trim?: number;
  buckle?: number;
  /** A torn hem. */
  torn?: number;
  sides?: number;
  neck?: number;
  paint?(x: number, y: number, z: number): number | undefined;
}
/** A belted tunic. */
export function tunic(k: Kit, m: Measures, dress: Dress, mounted: boolean, { drop = 0.1, flare = 1.4, trim = CREAM, buckle = GOLD, torn = 0, sides = 10, neck: open = 0.04, paint }: TunicLook = {}): void {
  const { waist, chest, shoulder, unit, lean = 0 } = m;
  const hem = mounted ? waist.y - 0.045 * unit : waist.y - drop * unit;
  const edge = 0.015 * unit;
  // A long one is wide enough before and behind for the thighs of a walk.
  const deep = drop > 0.1 ? 0.45 : 0;
  // A torn hem takes only the lower triangles of the last band, a straight one the whole band.
  const trimmed = hem + (torn > 0 ? edge / 2 + (torn * 2) / 3 : edge);
  const middle: Ring = { at: [0, waist.y, 0], w: waist.w, h: waist.h };
  const hips: Ring = { at: [0, waist.y - 0.035 * unit, 0], w: waist.w * (deep > 0 && !mounted ? 1.34 : 1.16), h: waist.h * (1.16 + (mounted ? 0 : deep * 0.8)) };
  const colour = (x: number, y: number, z: number): number => paint?.(x, y, z) ?? (!mounted && y < trimmed ? trim : dress.tunic);
  const upper: Ring[] = [
    ...(mounted ? [hips] : []),
    middle,
    { at: [0, chest.y, 0.003 + lean], w: chest.w, h: chest.h },
    { at: [0, shoulder.y + 0.004, lean], w: chest.w * 0.96, h: chest.h * 0.86 },
    { at: [0, shoulder.y + 0.036 * unit, lean * 1.3], w: open * unit, h: open * unit * 0.9 },
  ];
  k.add(sweep(upper, { sides, ends: ["open", "open"], square: 2.3 }), colour, { crisp: true });
  if (!mounted) {
    // The skirt falls in folds from the belt, half of it on each thigh, so that no knee comes through it in a step.
    const g = sweep([{ at: [0, hem, 0], w: waist.w * flare, h: waist.h * (flare + 0.05 + deep) }, { at: [0, hem + edge + torn, 0], w: waist.w * (flare - 0.03), h: waist.h * (flare + 0.01 + deep) }, { ...hips, w: hips.w * 1.05, h: hips.h! * 1.05 }, { ...middle, at: [0, waist.y - 0.012 * unit, 0] }], { sides, ends: ["open", "open"], square: 2.3, turn: sides % 4 === 0 ? 0 : Math.PI / sides });
    fluted(g, sides, (y) => (deep > 0 ? 0.07 : 0.1) * Math.min(1, Math.max(0, (waist.y - 0.012 * unit - y) / (waist.y - hem))));
    if (torn > 0) ragged(g, sides, torn);
    halves(g).forEach((half, right) => k.follow(right ? "legR" : "legL", withLeg(m), () => k.add(half, colour, { crisp: true })));
  }
  belt(k, m, dress.belt, sides, mounted ? undefined : buckle);
}

export function belt(k: Kit, { waist, unit }: Measures, colour: number, sides: number, buckle?: number): void {
  k.add(lathe([[1.03, -0.013 * unit], [1.03, 0.013 * unit]], sides, { square: 2.3, ends: ["open", "open"] }), colour, { y: waist.y, s: [waist.w * 1.05, 1, waist.h * 1.05] });
  if (buckle !== undefined) k.add(shape.box(0.03, 0.03, 0.012), buckle, { y: waist.y, z: waist.h * 1.1, s: unit, shine: 0.6 });
}

/** Fur or cloth over the shoulders, its edge torn. */
export function mantle(k: Kit, m: Measures, colour: number, { drop = 0.05, wide = 1.36, torn = 0.022, sides = 10, up = 0.05 } = {}): void {
  const { chest, shoulder, unit, lean = 0 } = m;
  k.add(ragged(sweep([{ at: [0, shoulder.y - drop * unit, lean], w: chest.w * wide, h: chest.h * 1.34 }, { at: [0, shoulder.y + 0.016 * unit, lean], w: chest.w * (wide - 0.14), h: chest.h * 1.2 }, { at: [0, shoulder.y + up * unit, lean * 1.4], w: 0.046 * unit, h: 0.044 * unit }], { sides, ends: ["open", "open"] }), sides, torn * unit), (_x, y) => (y < shoulder.y - drop * unit * 0.6 ? shade(colour, 0.86) : colour), { facet: true });
}

/** A boot with a turned-down top. */
export function boot(k: Kit, m: Measures, ankle: V3, knee: V3, colour: number, mounted: boolean, cuff = colour): void {
  const [x, y, z] = ankle;
  const top: V3 = [knee[0], knee[1] - 0.004, knee[2]];
  k.add(sweep([{ at: [x, y - 0.012 * m.unit, z], w: 0.027 * m.leg }, ...(mounted ? [] : [{ at: mix(ankle, top, 0.55), w: 0.033 * m.leg }]), { at: top, w: 0.04 * m.leg }], { sides: 6, ends: ["open", 0] }), (_x, py) => (py > y + (top[1] - y) * 0.7 ? cuff : colour));
  sole(k, m, ankle, shade(colour, 0.85));
}
function sole(k: Kit, { unit, leg }: Measures, [x, y, z]: V3, colour: number, wide = 1, long = 1): void {
  k.group({ x, y: y - 0.04 * unit, z, ry: Math.sign(x) * 0.22, s: unit }, () => k.add(sweep([{ at: [0, 0.022, -0.03 * long], w: 0.02 * wide * leg, h: 0.02 }, { at: [0, 0.025, 0.004], w: 0.027 * wide * leg, h: 0.025 }, { at: [0, 0.015, 0.05 * long], w: 0.027 * wide * leg, h: 0.015 }], { sides: 6, ends: [0.008, 0.012], square: 2.6, turn: Math.PI / 6 }), colour));
}
/** A bare foot; with `claw`, three toes that end in one. */
export function bareFoot(k: Kit, m: Measures, ankle: V3, knee: V3, colour: Paint, { claw, wide = 1.15, long = 1.1 }: { claw?: number; wide?: number; long?: number } = {}): void {
  const [x, y, z] = ankle;
  k.add(sweep([{ at: [x, y - 0.014 * m.unit, z], w: 0.021 * m.leg }, { at: [mix(ankle, knee, 0.6)[0], mix(ankle, knee, 0.6)[1], mix(ankle, knee, 0.6)[2] - 0.004 * m.unit], w: 0.035 * m.leg }, { at: [knee[0], knee[1] + 0.004, knee[2]], w: 0.0315 * m.leg }], { sides: 6, ends: ["open", 0.015 * m.leg] }), colour);
  const plain = typeof colour === "number" ? colour : colour(0, 0, 0, undefined as never);
  if (claw === undefined) return sole(k, m, ankle, plain, wide, long);
  k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.22, s: m.unit }, () => {
    k.add(sweep([{ at: [0, 0.022, -0.028], w: 0.017 * m.leg, h: 0.018 }, { at: [0, 0.024, 0.004], w: 0.025 * m.leg, h: 0.023 }, { at: [0, 0.012, 0.045 * long], w: 0.036 * wide * m.leg, h: 0.012 }], { sides: 6, ends: [0.008, 0.008], square: 2.6, turn: Math.PI / 6 }), plain);
    for (const i of [-1, 0, 1]) k.add(spike(0.0095, 0.036, 3), claw, { x: i * 0.024 * m.leg * wide, y: 0.009, z: 0.045 * long + 0.02 - Math.abs(i) * 0.006, rx: Math.PI / 2 + 0.15, ry: i * 0.25 });
  });
}
/** A goat's lower leg: the heel high behind, a cloven hoof below. */
export function hoof(k: Kit, m: Measures, ankle: V3, knee: V3, colour: number, horn: number): void {
  const [x, y, z] = ankle;
  const u = m.unit;
  k.add(sweep([{ at: [x, y - 0.012 * u, z + 0.008 * u], w: 0.021 * m.leg }, { at: [x, y + 0.028 * u, z - 0.024 * u], w: 0.024 * m.leg }, { at: mix(ankle, knee, 0.75), w: 0.037 * m.leg }, { at: [knee[0], knee[1] + 0.006, knee[2]], w: 0.033 * m.leg }], { sides: 6, ends: ["open", 0.01] }), colour);
  k.add(lathe([[0.034 * m.leg, 0], [0.026 * m.leg, 0.034 * u]], 6, { ends: [0, 0], turn: Math.PI / 6 }), horn, { x, y: y - 0.0395 * u, z: z + 0.014 * u, s: [0.9, 1, 1.15], shine: 0.2 });
}

/** A tail in two parts along `line` (from the hips backwards), `w` thick at its root. */
export function tail(k: Kit, line: readonly V3[], w: number, colour: Paint, sides = 6): void {
  const n = line.length;
  const at = (i: number): Ring => ({ at: line[i]!, w: w * (1 - (i / (n - 1)) ** 1.2 * 0.94) });
  const half = Math.floor((n - 1) / 2);
  const root = line[0]!;
  const middle = line[half]!;
  k.part("tail", root, () => {
    k.soft((_x, _y, z) => (root[2] - z) / 0.06 + 0.2, () => k.add(sweep(line.slice(0, half + 1).map((_, i) => at(i)), { sides, ends: ["open", "open"] }), colour));
    k.part("tailEnd", middle, () => k.soft((_x, y, z) => Math.hypot(y - middle[1], z - middle[2]) / 0.05, () => k.add(sweep(line.slice(half).map((_, i) => at(half + i)), { sides, ends: ["open", 0.004] }), colour)));
  });
}

/** A round shield, strapped to the left forearm. */
export function roundShield(k: Kit, f: Fit, r: number, { face, rim, boss, spikes = 0 }: { face: Paint; rim: number; boss: number; spikes?: number }): void {
  strapped(k, f, 0.42, -0.12, () => {
    const n = 12;
    const edge = oval(r, r, n);
    // A shallow cone with a dark back.
    k.add(sheet([edge.concat([edge[0]!]).map(([x, y]) => [x, y, 0] as V3), edge.concat([edge[0]!]).map(([x, y]) => [x * 0.45, y * 0.45, 0.026] as V3)].reverse(), 0.008), face);
    k.add(sweep(edge.concat([edge[0]!]).map(([x, y]) => ({ at: [x, y, 0] as V3, w: 0.01 })), { sides: 4, ends: ["open", "open"], side: [0, 0, 1] }), rim, { shine: 0.6 });
    k.add(lathe([[r * 0.52, 0], [r * 0.42, 0.012], [r * 0.18, spikes ? 0.022 : 0.026], [0.004, spikes ? 0.075 : 0.031]], 8, { ends: ["open", 0.002] }), boss, { z: 0.02, rx: Math.PI / 2, shine: 0.85 });
    for (let i = 0; i < spikes; i++) {
      const a = ((i + 0.5) / spikes) * Math.PI * 2;
      k.add(shape.cone(0.016, 0.05, 4), rim, { x: Math.cos(a) * r * 0.8, y: Math.sin(a) * r * 0.8, z: 0.024, rx: Math.PI / 2, shine: 0.6 });
    }
  });
}

/** A tall helm that ends in a point; `back` tilts the point backwards. */
export function tallHelm(k: Kit, f: Fit, { high = 0.17, back = 0.02, guard = true, sides = 9 } = {}): void {
  inHead(k, f.m, () => {
    k.add(sweep([{ at: [0, 0.01, -0.004], w: 0.074, h: 0.074 }, { at: [0, 0.05, -0.006], w: 0.068, h: 0.07 }, { at: [0, 0.092, -0.01 - back * 0.4], w: 0.038, h: 0.042 }, { at: [0, high, -0.01 - back], w: 0.004, h: 0.004 }], { sides, ends: ["open", 0.004] }), STEEL, { shine: 0.9 });
    k.add(lathe([[0.076, 0.002], [0.081, 0.013], [0.075, 0.026]], sides, { ends: ["open", "open"] }), GOLD, { z: -0.004, shine: 0.8 });
    if (guard) k.add(shape.box(0.014, 0.05, 0.01), GOLD, { y: 0.004, z: 0.08, rx: 0.06, shine: 0.8 });
    both((s) => k.add(sheet([[[s * 0.073, 0.008, 0.03], [s * 0.076, 0.008, -0.012]], [[s * 0.056, -0.075, 0.036], [s * 0.066, -0.05, -0.012]]], 0.006), STEEL, { shine: 0.8 }));
  });
}

/** A curved blade with a plain guard. `wide` is its broadest place, near the tip. */
export function curvedBlade(k: Kit, { wide = 0.026, bend = 0.06, long = 0.33, notch = false } = {}): void {
  // Turned so that the curve shows from the front as well as from the side.
  k.group({ rx: 0.3, rz: 0.1, ry: -1.1 }, () => {
    const at = (t: number): V3 => [0, 0.045 + t * (long - 0.045), -bend * t * t + bend * 0.35 * t];
    const width = notch ? [0.019, 0.024, wide * 1.15, wide * 0.92, wide] : [0.018, 0.02, wide * 0.95, wide, wide * 0.7];
    k.add(sweep([...[0, 0.3, 0.55, 0.62, 0.84].map((t, i) => ({ at: at(t), w: 0.0065, h: width[i]! })), { at: at(1), w: 0.002, h: 0.002 }], { sides: 4 }), 0xc6cfd8, { facet: true, shine: 0.95 });
    k.add(shape.box(0.03, 0.016, 0.08), GOLD, { y: 0.04, shine: 0.7 });
    k.add(lathe([[0.013, -0.042], [0.011, 0.034]], 6), DARK_LEATHER);
    if (!notch) k.add(shape.rock(0.016), DARK_STEEL, { y: -0.048, shine: 0.6 });
  });
}
