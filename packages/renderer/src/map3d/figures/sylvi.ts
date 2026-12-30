// Sylvi, the thief (docs/art/models-3d.md, F): slender and low on her feet, a deep green hood with a black mask under it, a
// long scarf that flies behind, purses at her belt and a dagger in each hand.
import { type Kit, shape } from "../kit";
import { add, curve, envelope, TAU } from "../motion";
import type { Gait, Pose } from "../rig";
import { lathe, sheet, smooth, sweep, type V3 } from "../shapes";
import { inHead, mix, ragged } from "./body";
import { drape } from "./hero-form";
import { bracer, common, face, hand, person, strand } from "./hero-kit-14";
import { both, type EquipmentSet, GOLD, type Race, shade, soldier } from "./soldier";
import type { Finished } from "./finished";

const SKIN = 0xf0c39c;
const HAIR = 0xd8893a;
const GREEN = 0x3f7f5e;
const HOOD = 0x4a8f69;
const LEATHER = 0x8a6248;
const DARK = 0x5e4c4a;

const BODY: Race = {
  m: person({ s: 1.14, legs: 1.12, torso: 0.98, shoulder: 0.077, chest: [0.069, 0.055], waist: [0.05, 0.042], hip: 0.042, head: 0.068, headZ: 0.03, arm: 0.82, leg: 0.92, reach: 1.02, lean: 0.012, neck: 0.1 }),
  skin: SKIN,
  cloth: { legs: 0x6e6168, boots: DARK, belt: LEATHER },
  head(k, m) {
    inHead(k, m, () => {
      face(k, { skin: SKIN, hair: shade(HAIR, 0.8), iris: 0x2f8a6a, jaw: 0.8, woman: true, nose: 0.75, frown: 0.45, ears: false });
      // A mask over the eyes, open where they look out.
      const row = (y: number, w: number, out: number): V3[] => [-1, -0.55, 0, 0.55, 1].map((a) => [a * w, y + Math.abs(a) * 0.008, 0.0705 * Math.sqrt(1 - (a * w) ** 2 / 0.0053) + out - 0.003]);
      k.add(sheet([row(-0.0245, 0.05, 0.0), row(-0.016, 0.062, 0.001)], 0.004), 0x3a3440);
      k.add(sheet([row(0.0155, 0.062, 0.001), row(0.029, 0.057, 0.0)], 0.004), 0x3a3440);
      both((s) => k.add(shape.box(0.012, 0.036, 0.006), 0x3a3440, { x: s * 0.0545, y: 0.004, z: 0.0465, ry: s * 0.9 }));
      k.add(shape.box(0.012, 0.03, 0.008), 0x3a3440, { y: 0.004, z: 0.069 });
      // Copper-blond hair falls out of the hood on one side.
      strand(k, [[-0.03, 0.056, 0.056], [0.012, 0.048, 0.069], [0.046, 0.024, 0.06], [0.062, -0.03, 0.044], [0.058, -0.085, 0.046], [0.066, -0.125, 0.05]], [0.01, 0.0165, 0.015, 0.0135, 0.014, 0.002], HAIR, { side: [0, 1, 0.3], sides: 8, flat: 0.7 });
      strand(k, [[-0.02, 0.052, 0.062], [-0.046, 0.026, 0.056], [-0.06, -0.014, 0.044]], [0.012, 0.012, 0.002], shade(HAIR, 1.12), { side: [0, 1, 0.3] });
    });
  },
  trunk(k, m, dress) {
    const { waist: w, chest: c, shoulder: s, unit: u, lean = 0 } = m;
    k.add(sweep([{ at: [0, w.y - 0.045 * u, 0], w: w.w * 1.36, h: w.h * 1.36 }, { at: [0, w.y - 0.02 * u, 0], w: w.w * 1.2, h: w.h * 1.2 }, { at: [0, w.y + 0.01, 0], w: w.w, h: w.h }, { at: [0, c.y - 0.02 * u, lean * 0.6 + 0.002], w: c.w * 0.86, h: c.h * 0.88 }, { at: [0, c.y + 0.006 * u, lean + 0.006], w: c.w, h: c.h * 1.1 }, { at: [0, s.y - 0.002, lean], w: c.w * 0.96, h: c.h * 0.84 }, { at: [0, s.y + 0.032 * u, lean * 1.3], w: 0.036 * u, h: 0.034 * u }], { sides: 14, ends: ["open", "open"], square: 2.15 }), dress.tunic);
    // A leather corset with gold studs, and the tails of the coat at the sides and behind.
    k.add(sweep([{ at: [0, w.y - 0.012 * u, 0], w: w.w * 1.15, h: w.h * 1.17 }, { at: [0, w.y + 0.012 * u, 0], w: w.w * 1.05, h: w.h * 1.06 }, { at: [0, c.y - 0.018 * u, lean * 0.6 + 0.003], w: c.w * 0.92, h: c.h * 0.97 }], { sides: 14, ends: ["open", 0], square: 2.15 }), LEATHER);
    for (let i = 0; i < 3; i++) both((x) => k.add(shape.gem(0.0065), GOLD, { x: x * (0.012 + i * 0.003) * u, y: w.y + (0.01 + i * 0.018) * u, z: w.h * (1.1 + i * 0.09), shine: 0.7 }));
    const n = 14;
    const hem = w.y - 0.12 * u;
    k.add(ragged(sweep([{ at: [0, hem, -0.014], w: w.w * 1.86, h: w.h * 1.84 }, { at: [0, w.y - 0.06 * u, -0.01], w: w.w * 1.62, h: w.h * 1.6 }, { at: [0, w.y - 0.004, 0], w: w.w * 1.12, h: w.h * 1.12 }], { sides: n, ends: ["open", "open"], square: 2.15 }), n, 0.03), GREEN);
    k.add(lathe([[1, -0.012 * u], [1.06, 0], [1, 0.012 * u]], 14, { ends: ["open", "open"], square: 2.15 }), DARK, { y: w.y - 0.014, rz: -0.14, s: [w.w * 1.22, 1, w.h * 1.24] });
    k.add(shape.box(0.028, 0.026, 0.01), GOLD, { y: w.y - 0.014, z: w.h * 1.33, s: u, shine: 0.8 });
    // Two fat purses and a ring of keys.
    for (const [x, y, z, r] of [[-1.42, -0.055, 0.034, 0.026], [-1.5, -0.066, -0.016, 0.022]] as const) k.group({ x: x * w.w, y: w.y + y, z, s: u }, () => {
      k.add(lathe([[r * 0.7, -r], [r, -r * 0.35], [r * 0.85, r * 0.35], [r * 0.35, r * 0.8], [r * 0.6, r * 1.15]], 9, { ends: [0.003, 0] }), 0xb98a58);
      k.add(lathe([[r * 0.45, r * 0.68], [r * 0.45, r * 0.92]], 8, { ends: ["open", "open"] }), GOLD, { shine: 0.7 });
    });
    k.add(shape.ring(0.018 * u, 0.003), GOLD, { x: w.w * 1.45, y: w.y - 0.05, z: 0.03, ry: 1.1, shine: 0.8 });
    for (const i of [0, 1]) k.add(shape.box(0.005, 0.036, 0.008), GOLD, { x: w.w * 1.5, y: w.y - 0.08, z: 0.024 + i * 0.014, rx: 0.3 - i * 0.6, shine: 0.8 });
  },
  hand(k, m, at, from) {
    hand(k, 0x6b5752, 0.0255 * m.unit, at, Math.sign(at[0]));
    bracer(k, at, from, 0.24, 0.86, 0.0275 * m.arm, LEATHER, 0, 1.06);
    bracer(k, at, from, 0.5, 0.57, 0.031 * m.arm, GOLD, 0.7, 0.88);
  },
  foot(k, m, ankle, knee, dress) {
    const [x, y, z] = ankle;
    // Soft boots, folded at the knee.
    k.add(sweep([{ at: [x, y - 0.012, z], w: 0.0225 }, { at: mix(ankle, knee, 0.5), w: 0.032 }, { at: mix(ankle, knee, 1.02), w: 0.032 }], { sides: 10, ends: ["open", 0.01] }), dress.boots);
    k.add(sweep([{ at: mix(ankle, knee, 0.76), w: 0.041 }, { at: mix(ankle, knee, 0.98), w: 0.037 }], { sides: 10, ends: ["open", 0] }), LEATHER);
    k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.16, s: m.unit }, () => k.add(sweep([{ at: [0, 0.022, -0.026], w: 0.018, h: 0.018 }, { at: [0, 0.023, 0.004], w: 0.022, h: 0.021 }, { at: [0, 0.012, 0.052], w: 0.018, h: 0.012 }], { sides: 9, ends: [0.008, 0.016] }), shade(dress.boots, 0.92)));
  },
};

/** A dagger; `under` holds it with the blade below the fist. */
function dagger(k: Kit, under: boolean): void {
  k.group(under ? { rx: Math.PI - 0.55, rz: 0.12 } : { rx: 0.75, rz: 0.1 }, () => {
    k.add(sweep([{ at: [0, 0.036, 0], w: 0.0205, h: 0.008 }, { at: [0, 0.14, 0], w: 0.0185, h: 0.007 }, { at: [0, 0.215, 0], w: 0.0015, h: 0.0015 }], { sides: 4 }), 0xe0e8ee, { facet: true, shine: 0.95 });
    k.add(sweep([{ at: [-0.042, 0.042, 0], w: 0.0065 }, { at: [0, 0.033, 0], w: 0.0095 }, { at: [0.042, 0.042, 0], w: 0.0065 }], { sides: 6, ends: [0.004, 0.004], side: [0, 1, 0] }), GOLD, { shine: 0.8 });
    k.add(lathe([[0.0105, -0.034], [0.0105, 0.03]], 7), DARK);
    k.add(shape.ball(0.0135, 8), GOLD, { y: -0.042, shine: 0.8 });
  });
}

const GAIT: Gait = { walk: "march", strike: "slash" };
const KIT: EquipmentSet = {
  gait: GAIT,
  stance: { twist: -0.35, handR: [-0.55, -0.5, 0.4], handL: [0.1, -0.24, 0.76], elbowR: [-0.8, 0.2, -0.9], elbowL: [1, -0.4, -0.1], feet: { left: 0.075, right: -0.07 } },
  dress: () => ({ tunic: GREEN, sleeve: shade(GREEN, 1.1), cuff: shade(GREEN, 1.1) }),
  covers: "hair",
  head(k, f) {
    // The hood stands forward over the brow and ends in a long tip behind.
    inHead(k, f.m, () => {
      k.add(sweep(smooth([{ at: [0, -0.1, -0.03], w: 0.07, h: 0.052 }, { at: [0, -0.04, -0.03], w: 0.075, h: 0.055 }, { at: [0, 0.01, -0.02], w: 0.081, h: 0.068 }, { at: [0, 0.052, -0.008], w: 0.076, h: 0.081 }, { at: [0, 0.096, -0.016], w: 0.056, h: 0.072 }, { at: [0, 0.114, -0.062], w: 0.028, h: 0.036 }, { at: [0, 0.084, -0.12], w: 0.013, h: 0.014 }, { at: [0, 0.05, -0.16], w: 0.003, h: 0.003 }], 11), { sides: 16, ends: ["open", 0.004] }), HOOD);
      // Its edge round the face, in a lighter green.
      const rim: V3[] = [[-0.05, -0.088, 0.024], [-0.074, -0.04, 0.032], [-0.077, 0.01, 0.04], [-0.062, 0.056, 0.056], [-0.032, 0.076, 0.07], [0, 0.074, 0.083], [0.032, 0.076, 0.07], [0.062, 0.056, 0.056], [0.077, 0.01, 0.04], [0.074, -0.04, 0.032], [0.05, -0.088, 0.024]];
      k.add(sheet([rim, rim.map(([x, y, z]): V3 => [x * 1.04, y * 1.0 + 0.004, z - 0.06])].map((r) => [...r]), 0.006), shade(HOOD, 1.08));
      k.add(sweep(rim.map((at) => ({ at, w: 0.0075 })), { sides: 6, ends: [0.004, 0.004], side: [0, 0, 1] }), shade(HOOD, 1.35));
    });
  },
  chest(k, f) {
    const { m, banner } = f;
    const u = m.unit;
    // A short cape of the hood's cloth, edged with gold.
    drape(k, { y: m.shoulder.y + 0.034 * u, end: m.waist.y - 0.01, top: m.shoulder.x * 0.92, hem: m.shoulder.x * 1.55, z: m.chest.h * 0.92, back: 0.05, wrap: [m.chest.h * 0.9, m.chest.h * 0.9], folds: 5, depth: 0.011, torn: 0.02, colour: HOOD, trim: GOLD, edge: 0.09, lining: DARK });
    // The scarf in the owner's colour, wound twice, its two ends flying from the nape.
    const top = m.shoulder.y + 0.03 * u;
    for (const [y, r, tilt] of [[-0.008, 0.066, 0.12], [0.014, 0.057, -0.1]] as const) k.group({ y: top + y * u, z: 0.008, rz: tilt, rx: 0.14 }, () => k.add(sweep(Array.from({ length: 15 }, (_, i) => { const a = (i / 14) * TAU; return { at: [Math.sin(a) * r * u, 0, Math.cos(a) * r * 0.95 * u] as V3, w: 0.017 * u, h: 0.014 * u }; }), { sides: 7, ends: ["open", "open"], side: [0, 1, 0] }), banner));
    const back = -0.056 * u;
    k.part("tail", [0, top, back], () => k.soft((_x, _y, z) => (back + 0.01 - z) / 0.1, () => {
      for (const [x, long, drop, w] of [[0.022, 0.27, 0.12, 0.03], [-0.02, 0.21, 0.17, 0.027]] as const) {
        const rows = [0, 0.2, 0.45, 0.72, 0.97, 1].map((t): V3[] => [-1, 0, 1].map((a) => [x * (1 + t * 1.6) + a * w * (0.7 + t * 0.5), top - drop * t ** 1.5 + Math.sin(t * 5.2) * 0.02 - (a === 0 ? 0.005 : 0), back - 0.004 - long * t * 0.92 - (t === 1 && a !== 0 ? 0.022 : 0)]));
        k.add(sheet(rows, 0.006), (_x, _y, z) => (z < back - long * 0.84 ? GOLD : z < back - long * 0.76 ? shade(banner, 0.8) : banner), { crisp: true });
      }
    }));
    // A band with throwing knives across the breast.
    k.add(sweep([{ at: [m.chest.w * 0.7, m.shoulder.y + 0.012, 0.01], w: 0.015, h: 0.005 }, { at: [m.chest.w * 0.5, m.chest.y + 0.03, m.chest.h * 1.06], w: 0.015, h: 0.005 }, { at: [0, m.chest.y - 0.018 * u, m.chest.h * 1.16], w: 0.015, h: 0.005 }, { at: [-m.waist.w * 0.95, m.waist.y + 0.014, m.waist.h * 0.7], w: 0.015, h: 0.005 }], { sides: 6, side: [0.6, 0.8, 0] }), LEATHER);
    for (const [x, y, z] of [[0.42, 0.024, 1.13], [0.14, 0.0, 1.2], [-0.16, -0.026, 1.17]] as const) k.group({ x: x * m.chest.w, y: m.chest.y + y * u, z: z * m.chest.h, rz: -0.25 }, () => k.add(sweep([{ at: [0, -0.03, 0], w: 0.001 }, { at: [0, -0.004, 0], w: 0.007, h: 0.004 }], { sides: 4 }), 0xd8e0e6, { shine: 0.9 }).add(lathe([[0.0055, 0], [0.0055, 0.022]], 5), GOLD, { shine: 0.7 }));
  },
  weapon: (k) => dagger(k, false),
  left: (k) => dagger(k, true),
};

/** On tiptoe: knees high, the body low and level, the scarf streaming. */
function sneak(at: number, cells: number, offset: number): Pose {
  const k = envelope(at, cells, 0.25);
  const a = (at * 1.5 + offset * 0.18) * TAU;
  const s = Math.sin(a) * k;
  const up = (phase: number): number => Math.max(0, Math.cos(phase)) * k;
  return {
    body: { y: (-0.02 + Math.abs(Math.cos(a)) * 0.012) * k, rx: 0.24 * k },
    head: { rx: -0.2 * k, ry: -s * 0.08 },
    chest: { ry: s * 0.12 },
    legL: { rx: -s * 0.75 - 0.18 * k - up(a) * 0.45 },
    legR: { rx: s * 0.75 - 0.18 * k - up(a + Math.PI) * 0.45 },
    shinL: { rx: 0.22 * k + up(a) * 1.15 },
    shinR: { rx: 0.22 * k + up(a + Math.PI) * 1.15 },
    armL: { rx: 0.12 * k + s * 0.1 },
    armR: { rx: 0.35 * k - s * 0.1 },
    tail: { rx: k * (0.16 + Math.sin(a * 2) * 0.12), ry: Math.sin(a) * 0.2 * k },
  };
}
/** Two stabs: the left dagger opens, the right one lands. */
function stabs(p: number): Pose {
  const first = curve(p, [[0, 0], [0.1, -0.3], [0.26, 1], [0.4, 0.2], [1, 0]]);
  return add(common(GAIT, "strike", p), {
    body: { y: curve(p, [[0, 0], [0.3, -0.018], [0.55, 0.012], [1, 0]]), z: first * 0.03 },
    chest: { ry: -first * 0.3 },
    armL: { rx: -first * 0.7, ry: -first * 0.3 },
    foreL: { rx: first * 0.55 },
    tail: { rx: curve(p, [[0, 0], [0.3, 0.25], [0.55, -0.2], [1, 0]]), ry: curve(p, [[0, 0], [0.35, 0.4], [0.6, -0.5], [1, 0]]) },
  });
}

export const SYLVI: Finished = { gait: { ...GAIT, own: { walk: sneak, strike: stabs } }, build: (k: Kit, banner) => soldier(k, BODY, KIT, banner) };
