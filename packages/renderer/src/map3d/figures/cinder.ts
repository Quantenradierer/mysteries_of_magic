// Cinder, the magician (docs/art/models-3d.md, F): long and thin, a very tall stiff hat, a high collar, a dark blue robe
// with gold stars, a staff of gold with a violet light.
import { type Kit, shape } from "../kit";
import { lathe, plate, type Ring, sheet, sweep, type V3 } from "../shapes";
import { inHead } from "./body";
import type { Finished } from "./finished";
import { CREST } from "./hero-form";
import { flowing } from "./hero-kit-14";
import { cape, cloak, face, gown, type GownLook, gownPoint, hoop, person, sleeve, strand } from "./persons";
import { both, type EquipmentSet, fist, GOLD, type Measures, type Race, shade, soldier } from "./soldier";

const SKIN = 0xdcb294;
const WHITE = 0xe9e6e2;
const BLUE = 0x3d4f9e;
const NIGHT = 0x333f80;
const VIOLET = 0xb05cff;
const PLUM = 0x8a4fae;
const HALF = Math.PI / 2;

const star = (r: number): [number, number][] => Array.from({ length: 10 }, (_, i) => { const [a, q] = [HALF + (i * Math.PI) / 5, i % 2 ? r * 0.42 : r]; return [Math.cos(a) * q, Math.sin(a) * q]; });

export const BODY: Race = {
  m: person(1.23, { hip: { y: 0.212 }, shoulder: { x: 0.084, y: 0.386 }, chest: { y: 0.345, w: 0.078, h: 0.058 }, waist: { y: 0.272, w: 0.062, h: 0.05 }, head: { y: 0.492, z: 0.016, r: 0.0635 }, reach: 0.178, arm: 0.9 }),
  skin: SKIN,
  cloth: { legs: NIGHT, boots: NIGHT, belt: GOLD },
  head(k, m) {
    inHead(k, m, () => {
      face(k, SKIN, { jaw: 0.85, brows: WHITE, tilt: -0.24, thick: 1.4, nose: 1.35, eyes: 0x4a2470, ears: "round" });
      // A narrow beard to a point and a moustache that stands out to the sides.
      strand(k, [[0, -0.062, 0.046], [0, -0.1, 0.07], [0.004, -0.16, 0.08], [0, -0.23, 0.066]], [0.022, 0.022, 0.0135, 0.002], WHITE, { flat: 0.7, sides: 7 });
      both((s) => {
        strand(k, [[s * 0.003, -0.034, 0.073], [s * 0.034, -0.038, 0.071], [s * 0.07, -0.028, 0.062], [s * 0.092, 0.002, 0.056]], [0.0075, 0.0095, 0.006, 0.0015], WHITE, { flat: 0.9, side: [0, 1, 0] });
        strand(k, [[s * 0.056, 0.03, 0.012], [s * 0.068, -0.02, 0.004], [s * 0.066, -0.075, -0.006]], [0.018, 0.018, 0.005], WHITE, { side: [0, 0, 1] });
      });
      k.add(sweep([{ at: [0, -0.09, -0.034], w: 0.05, h: 0.026 }, { at: [0, -0.01, -0.022], w: 0.068, h: 0.05 }, { at: [0, 0.04, -0.012], w: 0.07, h: 0.06 }], { sides: 10, ends: [0.004, "open"] }), shade(WHITE, 0.95));
      // The hat: a stiff cone nearly as tall as the rest of him, its brim turned up at the sides.
      k.group({ y: 0.032, z: -0.004, rx: -0.1 }, () => {
        k.add(lathe([[0.078, 0], [0.066, 0.05], [0.054, 0.13], [0.041, 0.215], [0.026, 0.3], [0.006, 0.39]], 14, { ends: ["open", 0.006] }), NIGHT);
        const brim = (r: number, up: number, y: number): V3[] => Array.from({ length: 21 }, (_, i) => { const a = (i / 20) * Math.PI * 2; return [Math.sin(a) * r, y + Math.sin(a) ** 2 * up - Math.cos(a) * 0.006, Math.cos(a) * r * 1.06]; });
        k.add(sheet([brim(0.074, 0, 0.004), brim(0.108, 0.008, 0), brim(0.142, 0.036, 0.002)], 0.005), NIGHT);
        k.add(sweep(brim(0.142, 0.036, 0.002).map((at): Ring => ({ at, w: 0.0055 })), { sides: 4, ends: ["open", "open"], side: [0, 1, 0] }), GOLD, { shine: 0.8 });
        k.add(lathe([[0.0795, 0.004], [0.0725, 0.036]], 14, { ends: ["open", "open"] }), PLUM);
        // A gold ribbon that winds up to the tip, and a moon in front.
        const spiral = Array.from({ length: 26 }, (_, i): Ring => { const t = i / 25; const a = 0.9 + t * 15; const r = 0.0725 - t * 0.055; return { at: [Math.sin(a) * r, 0.055 + t * 0.29, Math.cos(a) * r], w: 0.0062 - t * 0.0025 }; });
        k.add(sweep(spiral, { sides: 4, ends: [0.002, 0.002], side: [0, 1, 0] }), GOLD, { shine: 0.8 });
        const moon: [number, number][] = [...Array.from({ length: 9 }, (_, i): [number, number] => { const a = -2.2 + (i / 8) * 4.4 + Math.PI; return [Math.cos(a) * 0.027, Math.sin(a) * 0.027]; }), ...Array.from({ length: 7 }, (_, i): [number, number] => { const a = 2.0 - (i / 6) * 4.0 + Math.PI; return [0.0095 + Math.cos(a) * 0.022, Math.sin(a) * 0.022]; })];
        k.add(plate(moon, 0.008), GOLD, { y: 0.082, z: 0.068, rx: -0.14, shine: 0.85 });
        k.add(shape.ball(0.012, 8), GOLD, { y: 0.4, shine: 0.85 });
      });
    });
  },
  trunk(k, m) {
    const { waist, chest, shoulder, unit: u } = m;
    k.add(sweep([{ at: [0, waist.y - 0.02, 0], w: waist.w, h: waist.h }, { at: [0, waist.y + 0.02, 0], w: waist.w * 0.99, h: waist.h }, { at: [0, chest.y, 0.003], w: chest.w, h: chest.h }, { at: [0, shoulder.y, 0], w: chest.w * 0.95, h: chest.h * 0.9 }, { at: [0, shoulder.y + 0.04 * u, 0], w: 0.04 * u, h: 0.038 * u }], { sides: 14, ends: ["open", "open"], square: 2.2 }), (x, _y, z) => (z > 0 && Math.abs(x) < 0.018 ? PLUM : BLUE));
    // A broad sash with gold edges.
    k.add(lathe([[1.03, -0.024], [1.07, -0.018], [1.07, 0.018], [1.03, 0.024]], 14, { ends: ["open", "open"] }), (_x, y) => (Math.abs(y) > 0.017 ? GOLD : PLUM), { y: waist.y, s: [waist.w * 1.05, 1, waist.h * 1.06], crisp: true });
    k.add(plate(star(0.024), 0.008), GOLD, { y: waist.y, z: waist.h * 1.17, shine: 0.85 });
  },
  hand(k, m, at, from) {
    sleeve(k, m, at, from, BLUE, GOLD, { wide: 0.064, drop: 0.1, to: 0.8 });
    fist(k, SKIN, 0.029 * m.unit, at, 8);
  },
  foot(k, _m, [x, y, z]) {
    k.add(sweep([{ at: [x, y - 0.026, z], w: 0.026, h: 0.02 }, { at: [x * 1.08, y - 0.028, z + 0.065], w: 0.026, h: 0.018 }, { at: [x * 1.14, y - 0.022, z + 0.115], w: 0.006, h: 0.007 }], { sides: 7, ends: [0.01, 0.006] }), PLUM);
  },
};

export const GOWN: GownLook = { wide: 1.95, deep: 2.0, bell: 0.75, fold: 0.07, colour: (t, a) => (t > 0.94 ? GOLD : a < 0.36 ? PLUM : BLUE) };
/** Gold stars on the cloth of the gown. */
function stars(k: Kit, m: Measures, side: 1 | -1): void {
  for (const [t, a, r] of [[0.42, 0.95, 0.017], [0.66, 0.62, 0.021], [0.72, 1.3, 0.016], [0.84, 0.95, 0.014], [0.5, 1.75, 0.018], [0.8, 1.9, 0.018]] as const) {
    const at = gownPoint(m, GOWN, side, t, a, 3);
    k.add(plate(star(r), 0.005), GOLD, { x: at[0], y: at[1], z: at[2], ry: Math.atan2(at[0] / m.waist.w, at[2] / m.waist.h), rx: -0.22, rz: a, shine: 0.6 });
  }
}

export const KIT: EquipmentSet = {
  gait: { walk: "march", strike: "thrust", shoot: "cast", stride: 0.45 },
  stance: { twist: -0.08, handR: [-0.5, -0.26, 0.55], handL: [0.36, -0.12, 0.6], elbowR: [-0.8, -0.6, -0.4], elbowL: [0.8, -1, -0.2], feet: { left: 0.025, right: -0.02 } },
  dress: () => ({ sleeve: BLUE, cuff: BLUE }),
  covers: "hair",
  robe: true,
  wide: true,
  chest(k, f) {
    const { m, banner } = f;
    cloak(k, m, { colour: banner, trim: GOLD, edge: 0.05, lining: PLUM, crest: { outline: CREST.moon, colour: GOLD, at: 0.48, size: 0.06 }, top: 1.1, wide: 1.8, foot: 0.045, out: 0.12 });
    cape(k, m, banner, GOLD, { low: 0.03 });
    // The collar stands behind the head like a fan, kept clear of the hat brim.
    const fan = (r: number, up: number): V3[] => Array.from({ length: 11 }, (_, i): V3 => { const a = ((i / 10) * 2 - 1) * 1.75; return [Math.sin(a) * (0.05 + r) * m.unit, m.shoulder.y + (0.03 + up * (0.6 + 0.4 * Math.cos(a))) * m.unit, -Math.cos(a) * (0.042 + r * 0.8) * m.unit + 0.002]; });
    k.add(sheet([fan(0, 0), fan(0.022, 0.033), fan(0.045, 0.068)], 0.006), banner);
    k.add(sweep(fan(0.046, 0.07).map((at): Ring => ({ at, w: 0.0065 })), { sides: 5, ends: [0.004, 0.004], side: [0, 1, 0] }), GOLD, { shine: 0.8 });
    k.add(shape.gem(0.02), VIOLET, { y: m.shoulder.y + 0.012, z: m.chest.h * 1.28, s: [0.8, 1.15, 0.6], glow: true });
    hoop(k, 0.021, 0.006, GOLD, { y: m.shoulder.y + 0.012, z: m.chest.h * 1.24 });
  },
  leg(k, f, side) {
    gown(k, f, side, GOWN);
    k.soft((x) => Math.min(1, Math.abs(x) / 0.05) * 0.6, () => stars(k, f.m, side));
  },
  weapon(k, f) {
    const foot = -f.handR[1] / f.m.unit + 0.012;
    k.add(lathe([[0.017, foot], [0.017, foot + 0.02], [0.0105, foot + 0.034], [0.0115, 0.32]], 8), 0x6d5488, { shine: 0.2 });
    for (const y of [-0.2, -0.06, 0.07, 0.2]) k.add(lathe([[0.013, y - 0.012], [0.0185, y], [0.013, y + 0.012]], 8, { ends: ["open", "open"] }), GOLD, { shine: 0.85 });
    k.add(lathe([[0.012, 0.29], [0.026, 0.312], [0.018, 0.33], [0.006, 0.345]], 9, { ends: ["open", 0.002] }), GOLD, { shine: 0.85 });
    k.group({ y: 0.408 }, () => {
      // Two gold rings, one in the other, round the light; a crown of points on them.
      k.add(shape.ring(0.066, 0.0085), GOLD, { shine: 0.85 });
      k.add(shape.ring(0.054, 0.006), GOLD, { ry: HALF, rz: 0.4, shine: 0.85 });
      for (const a of [-0.75, 0, 0.75]) k.group({ rz: a }, () => k.add(shape.cone(0.011, a === 0 ? 0.06 : 0.042, 5), GOLD, { y: a === 0 ? 0.1 : 0.09, shine: 0.85 }));
      both((s) => k.add(shape.cone(0.009, 0.034, 5), GOLD, { x: s * 0.085, rz: -s * HALF, shine: 0.85 }));
      k.part("spark", [0, 0, 0], () => k.add(shape.rock(0.036, 1), VIOLET, { glow: true }));
    });
  },
};

export const cinder: Finished = { gait: { ...KIT.gait, own: { walk: flowing(KIT.gait, 0.18) } }, build: (k, banner) => soldier(k, BODY, KIT, banner) };
