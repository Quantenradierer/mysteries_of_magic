// Very-high-detail Cinder, the magician: sculpted elder face with detailed eyes, nose, brows,
// layered beard and moustache; tall wizard hat with clean upturned gold-piped brim, pleated band, spiral ribbon, stars and
// crescent moon; pleated fan collar and folded shoulder cape with jewel brooch; draped cloak with crescent crest; pleated
// star-embroidered gown with hanging sash stole; brocade wide sleeves with ringed fingers; and an ornate armillary staff.
import { SphereGeometry, TorusGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, neck, rosy } from "../body";
import type { Finished } from "../finished";
import { byCell, CREST, hair, visage } from "../hero-form";
import { BODY, GOWN, KIT, cinder as ordinary } from "../cinder";
import { gownPoint, strand } from "../persons";
import { both, type EquipmentSet, GOLD, type Measures, type Race, shade, soldier } from "../soldier";

const SKIN = 0xdcb294;
const WHITE = 0xe9e6e2;
const BLUE = 0x3d4f9e;
const NIGHT = 0x333f80;
const VIOLET = 0xb05cff;
const PLUM = 0x8a4fae;
const WOOD_PURPLE = 0x6d5488;
const TAU = Math.PI * 2;
const HALF = Math.PI / 2;

const starOutline = (r: number): [number, number][] =>
  Array.from({ length: 10 }, (_, i) => {
    const [a, q] = [HALF + (i * Math.PI) / 5, i % 2 ? r * 0.42 : r];
    return [Math.cos(a) * q, Math.sin(a) * q];
  });

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    // Sculpted elder face with warm cheeks and neck.
    visage(k, SKIN, 0.85);
    neck(k, SKIN, 0.031);
    // Aquiline wizard nose with bridge, tip and nostril wings.
    k.add(sweep(smooth([
      { at: [0, 0.016, 0.059], w: 0.006, h: 0.006 },
      { at: [0, -0.007, 0.072], w: 0.009, h: 0.0095 },
      { at: [0, -0.022, 0.078], w: 0.0125, h: 0.0105 },
      { at: [0, -0.03, 0.068], w: 0.008, h: 0.007 },
    ], 22), { sides: 26, ends: ["open", 0.004] }), rosy(SKIN));
    // Subtle mouth peeking between moustache and beard.
    k.add(sweep(smooth([
      { at: [-0.014, -0.047, 0.054], w: 0.0022 },
      { at: [0, -0.048, 0.061], w: 0.0045, h: 0.0038 },
      { at: [0.014, -0.047, 0.054], w: 0.0022 },
    ], 10), { sides: 12, ends: [0.001, 0.001], side: [0, 1, 0] }), 0xb57564);

    both((s) => {
      k.add(new SphereGeometry(0.0055, 16, 12), shade(SKIN, 0.94), { x: s * 0.011, y: -0.024, z: 0.07 });
      // Sculpted eye: sclera, deep arcane violet iris, dark pupil, bright spark, and upper/lower lids.
      k.add(new SphereGeometry(0.013, 24, 16), 0xf4eee4, { x: s * 0.0275, y: 0, z: 0.057, s: [1.02, 1.05, 0.56] });
      k.add(new SphereGeometry(0.0092, 20, 14), 0x4a2470, { x: s * 0.027, y: 0, z: 0.0612, s: [0.92, 1.08, 0.5] });
      k.add(new SphereGeometry(0.0056, 16, 12), 0x160c22, { x: s * 0.027, y: 0, z: 0.0636, s: [0.9, 1.06, 0.45] });
      k.add(new SphereGeometry(0.0034, 10, 8), 0xffffff, { x: s * 0.027 + 0.0038, y: 0.0045, z: 0.0652 });
      k.add(sweep(smooth([-1, 0, 1].map((t): Ring => ({
        at: [s * 0.0275 + t * 0.013, 0.01 - Math.abs(t) * 0.005, 0.061 - Math.abs(t) * 0.006],
        w: 0.0034,
        h: 0.0036,
      })), 10), { sides: 12, ends: ["open", "open"], side: [0, 1, 0] }), shade(SKIN, 0.87));
      // Thick bushy silver-white brows angled in stern concentration.
      k.add(sweep(smooth([
        { at: [s * 0.007, 0.026, 0.071], w: 0.0075, h: 0.0068 },
        { at: [s * 0.03, 0.027, 0.067], w: 0.0092, h: 0.0072 },
        { at: [s * 0.055, 0.016, 0.049], w: 0.004, h: 0.004 },
      ], 22), { sides: 20, ends: [0.003, 0.003], side: [0, 1, 0] }), WHITE);
      // Ear with outer helix contour.
      k.add(new SphereGeometry(0.0165, 22, 16), shade(SKIN, 0.94), { x: s * 0.067, y: -0.006, z: -0.004, s: [0.5, 1.05, 0.8] });
      k.add(new SphereGeometry(0.009, 14, 10), shade(SKIN, 0.82), { x: s * 0.071, y: -0.006, z: -0.002, s: [0.3, 0.75, 0.55] });
    });

    // Layered long wizard beard with combed locks down the center and flanking curls.
    k.add(sweep(smooth([
      { at: [0, -0.058, 0.046], w: 0.026, h: 0.02 },
      { at: [0, -0.102, 0.071], w: 0.025, h: 0.018 },
      { at: [0.003, -0.162, 0.081], w: 0.015, h: 0.012 },
      { at: [0, -0.232, 0.066], w: 0.0025, h: 0.0025 },
    ], 38), { sides: 36, ends: [0.005, 0.003] }), (x, y) => shade(WHITE, Math.sin(x * 200 + y * 24) > 0 ? 1.02 : 0.9));
    both((s) => {
      // Flanking beard strands framing the chin.
      strand(k, [[s * 0.016, -0.062, 0.046], [s * 0.024, -0.108, 0.066], [s * 0.015, -0.164, 0.075], [s * 0.005, -0.21, 0.067]], [0.0115, 0.012, 0.008, 0.002], shade(WHITE, 0.95), { flat: 0.75, sides: 20 });
      strand(k, [[s * 0.032, -0.054, 0.034], [s * 0.038, -0.095, 0.048], [s * 0.028, -0.142, 0.055], [s * 0.016, -0.175, 0.056]], [0.009, 0.01, 0.007, 0.002], shade(WHITE, 0.9), { flat: 0.75, sides: 18 });
      // Lush curling handlebar moustache (two layered strands per side).
      strand(k, [[s * 0.002, -0.032, 0.074], [s * 0.032, -0.036, 0.072], [s * 0.07, -0.025, 0.062], [s * 0.094, 0.008, 0.056]], [0.008, 0.0105, 0.0065, 0.002], WHITE, { flat: 0.85, sides: 22, side: [0, 1, 0] });
      strand(k, [[s * 0.008, -0.037, 0.071], [s * 0.03, -0.044, 0.068], [s * 0.058, -0.039, 0.06]], [0.006, 0.0075, 0.0025], shade(WHITE, 0.92), { flat: 0.85, sides: 18, side: [0, 1, 0] });
      // Side locks framing the face from beneath the hat.
      strand(k, [[s * 0.056, 0.032, 0.012], [s * 0.069, -0.018, 0.005], [s * 0.068, -0.08, -0.006]], [0.019, 0.019, 0.005], WHITE, { sides: 22, side: [0, 0, 1] });
      strand(k, [[s * 0.058, 0.02, -0.008], [s * 0.066, -0.036, -0.016], [s * 0.062, -0.09, -0.024]], [0.014, 0.014, 0.004], shade(WHITE, 0.91), { sides: 18, side: [0, 0, 1] });
    });
    // Combed back hair under the hat.
    hair(k, [
      { at: [0, -0.092, -0.034], w: 0.052, h: 0.026 },
      { at: [0, -0.015, -0.023], w: 0.069, h: 0.05 },
      { at: [0, 0.04, -0.012], w: 0.071, h: 0.06 },
    ], shade(WHITE, 0.96), { sides: 54, steps: 20, depth: 0.1, tips: 0.016, light: 1.05 });

    // Tall stiff wizard hat: smooth curved cone, clean upturned brim with gold rim, pleated band, gold spiral, stars, moon & finial.
    k.group({ y: 0.032, z: -0.004, rx: -0.1 }, () => {
      const coneProfile = smooth([
        { at: [0, 0, 0], w: 0.079 },
        { at: [0, 0.05, 0], w: 0.067 },
        { at: [0, 0.13, 0], w: 0.0545 },
        { at: [0, 0.215, 0], w: 0.0415 },
        { at: [0, 0.3, 0], w: 0.0265 },
        { at: [0, 0.39, 0], w: 0.0065 },
      ], 46).map(({ at, w }) => [w, at[1]] as const);
      k.add(lathe(coneProfile, 96, { ends: ["open", 0.006] }), (x, y, z) => {
        const fold = Math.sin(Math.atan2(z, x) * 7) * (y < 0.14 ? 0.05 : 0.02);
        return shade(NIGHT, 1 + fold);
      });

      // Sweeping upturned brim.
      const brimCols = 160;
      const brim = (r: number, up: number, y: number): V3[] =>
        Array.from({ length: brimCols + 1 }, (_, i) => {
          const a = (i / brimCols) * TAU;
          return [Math.sin(a) * r, y + Math.sin(a) ** 2 * up - Math.cos(a) * 0.006, Math.cos(a) * r * 1.06];
        });
      k.add(sheet([
        brim(0.074, 0, 0.004),
        brim(0.082, 0.001, 0.0025),
        brim(0.09, 0.003, 0.001),
        brim(0.099, 0.006, 0.0005),
        brim(0.108, 0.01, 0),
        brim(0.116, 0.016, 0.0005),
        brim(0.125, 0.022, 0.001),
        brim(0.132, 0.028, 0.0015),
        brim(0.139, 0.034, 0.002),
      ], 0.0045), NIGHT);
      const rimPts = brim(0.143, 0.037, 0.002);
      k.add(sweep(rimPts.map((at): Ring => ({ at, w: 0.0062, h: 0.0062 })), { sides: 20, ends: ["open", "open"], side: [0, 1, 0] }), GOLD, { shine: 0.85 });

      // Pleated plum hatband with gold borders and a small gold clasp on the left side.
      k.add(lathe([[0.0835, 0.004], [0.0825, 0.009], [0.0805, 0.02], [0.078, 0.032], [0.0765, 0.037]], 72, { ends: ["open", "open"] }), (_x, y) => (y < 0.0085 || y > 0.0325 ? GOLD : PLUM), { crisp: true, shine: 0.35 });
      k.add(plate([[-0.01, -0.011], [0.01, -0.011], [0.01, 0.011], [-0.01, 0.011]], 0.006, 0.0015), GOLD, { x: 0.081, y: 0.02, ry: HALF, shine: 0.85 });

      // Smooth gold ribbon spiralling up the cone.
      const spiral = Array.from({ length: 180 }, (_, i): Ring => {
        const t = i / 179;
        const a = 0.9 + t * 15;
        const r = 0.0725 - t * 0.055;
        return { at: [Math.sin(a) * r, 0.055 + t * 0.29, Math.cos(a) * r], w: 0.0062 - t * 0.0025, h: 0.0035 };
      });
      k.add(sweep(spiral, { sides: 20, ends: [0.002, 0.002], side: [0, 1, 0] }), GOLD, { shine: 0.85 });

      for (const [y, a, r] of [
        [0.14, 0.8, 0.011],
        [0.18, -0.9, 0.011],
        [0.24, 2.2, 0.01],
        [0.27, -2.5, 0.01],
        [0.31, 0.3, 0.009],
      ] as const) {
        const rad = 0.075 - y * 0.165;
        k.add(plate(starOutline(r), 0.005, 0.0012), GOLD, { x: Math.sin(a) * rad, y, z: Math.cos(a) * rad, ry: a, rx: -0.17, shine: 0.85 });
      }

      // Bevelled gold crescent moon on the front of the hat with a glowing violet gem.
      const moon: [number, number][] = [
        ...Array.from({ length: 36 }, (_, i): [number, number] => {
          const a = -2.2 + (i / 35) * 4.4 + Math.PI;
          return [Math.cos(a) * 0.0285, Math.sin(a) * 0.0285];
        }),
        ...Array.from({ length: 28 }, (_, i): [number, number] => {
          const a = 2.0 - (i / 27) * 4.0 + Math.PI;
          return [0.01 + Math.cos(a) * 0.0225, Math.sin(a) * 0.0225];
        }),
      ];
      k.add(plate(moon, 0.0095, 0.0022), GOLD, { y: 0.082, z: 0.068, rx: -0.14, shine: 0.88 });
      k.add(new SphereGeometry(0.0068, 12, 8), VIOLET, { y: 0.082, z: 0.074, rx: -0.14, s: [0.9, 0.9, 0.6], glow: true });

      // Ornate finial at the tip of the hat.
      k.add(lathe([[0.011, 0.382], [0.0145, 0.388], [0.008, 0.394]], 36, { ends: ["open", "open"] }), GOLD, { shine: 0.85 });
      k.add(new SphereGeometry(0.013, 30, 22), GOLD, { y: 0.402, shine: 0.88 });
      k.add(shape.cone(0.006, 0.019, 20), GOLD, { y: 0.418, shine: 0.88 });
    });
  });
}

function buildTrunk(k: Kit, m: Measures): void {
  const { waist, chest, shoulder, unit: u } = m;
  k.add(sweep(smooth([
    { at: [0, waist.y - 0.02, 0], w: waist.w, h: waist.h },
    { at: [0, waist.y + 0.02, 0], w: waist.w * 0.99, h: waist.h },
    { at: [0, chest.y, 0.003], w: chest.w, h: chest.h },
    { at: [0, shoulder.y, 0], w: chest.w * 0.95, h: chest.h * 0.9 },
    { at: [0, shoulder.y + 0.04 * u, 0], w: 0.04 * u, h: 0.038 * u },
  ], 30), { sides: 64, ends: ["open", "open"], square: 2.2 }), (x, _y, z) => {
    if (z > 0 && Math.abs(x) < 0.018) return PLUM;
    if (z > 0 && Math.abs(x) < 0.0225) return GOLD;
    return BLUE;
  }, { crisp: true });

  // Broad pleated plum sash with rolled gold borders, rivets and a bevelled star buckle + violet gem.
  k.add(lathe([[1.02, -0.025], [1.08, -0.02], [1.06, -0.008], [1.085, 0], [1.06, 0.008], [1.08, 0.02], [1.02, 0.025]], 68, { ends: ["open", "open"] }), (_x, y) => (Math.abs(y) > 0.018 ? GOLD : PLUM), { y: waist.y, s: [waist.w * 1.05, 1, waist.h * 1.06], crisp: true, shine: 0.25 });
  k.add(plate(starOutline(0.026), 0.009, 0.0022), GOLD, { y: waist.y, z: waist.h * 1.17, shine: 0.85 });
  k.add(new SphereGeometry(0.0078, 12, 8), VIOLET, { y: waist.y, z: waist.h * 1.24, s: [0.85, 0.85, 0.55], glow: true });
}

function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const u = m.unit;
  const way: V3 = [at[0] - from[0], at[1] - from[1], at[2] - from[2]];
  const long = Math.hypot(...way);
  const [tx, ty, tz] = way.map((v) => v / long) as unknown as V3;
  const flat = Math.hypot(tx, tz) || 1;
  const [sx, sz] = [tz / flat, -tx / flat];
  const up: V3 = [ty * sz, tz * sx - tx * sz, -ty * sx];
  const sides = 76;
  const ring = (t: number, w: number, hang: number): V3[] =>
    Array.from({ length: sides + 1 }, (_, i): V3 => {
      const a = -HALF + (i / sides) * TAU;
      const under = Math.max(0, -Math.sin(a)) * hang;
      const pleat = 1 + Math.sin(a * 6) * 0.038 * hang;
      const [x, y] = [Math.cos(a) * w * pleat * (1 - 0.32 * hang - 0.28 * under), Math.sin(a) * w * pleat];
      const along = t * long - under * 0.1 * u * 0.35;
      return [from[0] + tx * along + sx * x + up[0] * y, from[1] + ty * along + up[1] * y - under ** 1.3 * 0.1 * u, from[2] + tz * along + sz * x + up[2] * y];
    });
  const rim = ring(0.8, 0.064 * u, 1);
  k.add(sheet([ring(-0.14, 0.033 * m.arm, 0), ring(0.0, 0.037 * u, 0.08), ring(0.14, 0.041 * u, 0.18), ring(0.28, 0.046 * u, 0.32), ring(0.4, 0.05 * u, 0.48), ring(0.52, 0.054 * u, 0.64), ring(0.62, 0.058 * u, 0.8), ring(0.71, 0.061 * u, 0.91), rim], 0), BLUE);
  k.add(sheet([rim, ring(0.72, 0.048 * u, 0.8), ring(0.66, 0.038 * u, 0.65), ring(0.54, 0.03 * u, 0.46), ring(0.42, 0.024 * u, 0.3)], 0), shade(PLUM, 0.72));
  k.add(sweep(rim.map((p): Ring => ({ at: p, w: 0.0062 * u })), { sides: 16, ends: ["open", "open"], side: [tx, ty, tz] }), GOLD, { shine: 0.7 });

  // Sculpted hand with palm, 4 articulated fingers, thumb, and a gold wizard ring.
  const size = 0.029 * u;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  const side = at[0] > 0 ? 1 : -1;
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.8, 22, 16), SKIN, { x: c * 0.28, z: d * 0.28, s: [1, 1.05, 0.9] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0, ringed = false): void => {
      const pts = [0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.85, 1].map((t): Ring => {
        const e = wrist + a + (b - a) * t;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.22) * (1 + 0.08 * Math.cos(t * 14)) };
      });
      k.add(sweep(pts, { sides: 16, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(SKIN, 1.03));
      if (ringed) {
        const p = pts[2]!.at;
        k.add(new SphereGeometry(w * 1.18, 16, 12), GOLD, { x: p[0], y: p[1], z: p[2], shine: 0.85 });
      }
    };
    if (side < 0) {
      [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.7, 3.9 - Math.abs(i - 1.5) * 0.14, 0.84, 0.24, 0, i === 1));
      finger(0.54, -0.35, -2.05, 0.9, 0.25, 0.15);
    } else {
      [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.7, 2.35 - Math.abs(i - 1.5) * 0.16, 0.92, 0.23, 0.12, i === 1));
      finger(0.54, -0.35, -1.65, 0.96, 0.24, 0.25);
    }
  });
}

function buildFoot(k: Kit, _m: Measures, [x, y, z]: V3): void {
  k.add(sweep(smooth([
    { at: [x, y - 0.025, z - 0.008], w: 0.026, h: 0.02 },
    { at: [x * 1.06, y - 0.028, z + 0.045], w: 0.027, h: 0.019 },
    { at: [x * 1.11, y - 0.026, z + 0.088], w: 0.018, h: 0.014 },
    { at: [x * 1.15, y - 0.015, z + 0.12], w: 0.0045, h: 0.005 },
  ], 24), { sides: 36, ends: [0.01, 0.004] }), (_px, py) => (py < y - 0.036 ? shade(GOLD, 0.75) : PLUM));
}

function buildCloak(k: Kit, m: Measures, banner: number): void {
  const y0 = m.shoulder.y + 0.026 * m.unit;
  const end = 0.045;
  const top = m.shoulder.x * 1.1;
  const hem = m.shoulder.x * 1.8;
  const z0 = m.chest.h * 1.12;
  const back = 0.12;
  const wrap: readonly [number, number] = [m.chest.h * 0.95, m.chest.h * 0.95 + back * 0.35];
  const folds = 7;
  const depth = 0.016;
  const edge = 0.05;
  const long = y0 - end;
  const ease = (v: number): number => {
    const t = Math.min(1, Math.max(0, v));
    return t * t * (3 - 2 * t);
  };
  const at = (a: number, t: number, fold: number): V3 => {
    const w = top * (0.94 + 0.06 * Math.min(1, t * 8)) + (hem - top) * t ** 1.3;
    const behind = z0 + back * t ** 1.6 + 0.011 * Math.sin(Math.PI * Math.min(1, t * 2.2));
    return [a * w, y0 - t * long - Math.abs(a) ** 3 * 0.014 * (1 - t) + a * a * t ** 4 * 0.022, -behind + a * a * (wrap[0] + (wrap[1] - wrap[0]) * t) + fold];
  };
  const cols = folds * 24;
  const down = Array.from({ length: 26 }, (_, i) => (i === 24 ? 1 - edge : i / 25));
  const deep = (a: number, t: number): number => -Math.cos(a * Math.PI * folds) * depth * ease((t - 0.08) / 0.55);
  const across = (i: number): number => (i / cols) * 2 - 1;

  k.part("tail", [0, y0, -z0], () => k.soft((_x, y) => Math.max(0, (y0 - y) / (y0 - end)) ** 1.3, () => {
    const rows = down.map((t) => Array.from({ length: cols + 1 }, (_, i) => at(across(i), t, deep(across(i), t))));
    k.add(sheet(rows, 0), byCell(cols, (j, i) => (j === down.length - 2 || i <= 4 || i >= cols - 5 ? GOLD : banner)));
    k.add(sheet([1 - edge * 0.4, 0.85, 0.72, 0.58, 0.44, 0.3, 0.18, 0.08, 0].map((t) => Array.from({ length: 25 }, (_, i) => at(i / 12 - 1, t, depth * ease((t - 0.08) / 0.55) + 0.008))), 0), PLUM);
    const down0 = 0.48;
    const reach = (0.06 * 1.15) / long;
    const [p, q] = [down0 - reach, down0 + reach].map((t) => at(0, t, deep(0, t))) as [V3, V3];
    k.group({ x: p[0], y: (p[1] + q[1]) / 2, z: (p[2] + q[2]) / 2 - 0.007, ry: Math.PI }, () =>
      k.group({ rx: -(Math.atan2(p[2] - q[2], p[1] - q[1])), s: 0.064 }, () => {
        k.add(plate(CREST.moon[0]!, 0.13, 0.03), GOLD, { shine: 0.8 });
        k.add(plate(starOutline(0.28), 0.11, 0.02), GOLD, { x: 0.36, y: 0.08, shine: 0.8 });
      }),
    );
  }));
}

function buildChest(k: Kit, f: { m: Measures; banner: number }): void {
  const { m, banner } = f;
  const u = m.unit;
  buildCloak(k, m, banner);

  // Pleated shoulder mantle/cape with rolled gold border and subtle shoulder folds.
  const y = m.shoulder.y;
  const w = m.shoulder.x + 0.036 * m.arm;
  const z = (m.shoulder.z ?? 0) / 2;
  const deep = m.chest.h + Math.abs(z);
  const capeSides = 96;
  const capeG = sweep(smooth([
    { at: [0, y - 0.03 * u, z], w: w * 1.09, h: deep * 1.52 },
    { at: [0, y - 0.016 * u, z], w: w * 1.06, h: deep * 1.44 },
    { at: [0, y + 0.006 * u, z], w: w * 0.94, h: deep * 1.22 },
    { at: [0, y + 0.026 * u, z], w: w * 0.72, h: deep * 1.02 },
    { at: [0, y + 0.046 * u, z * 1.2], w: 0.048 * u, h: 0.045 * u },
  ], 24), { sides: capeSides, ends: ["open", "open"], square: 2.2 });
  const cp = capeG.getAttribute("position");
  for (let i = 0; i < cp.count; i++) {
    const [cx, cy, cz] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
    const a = Math.atan2(cz - z, cx);
    const fold = 1 + Math.sin(a * 8) * 0.045 * Math.max(0, 1 - (cy - (y - 0.03 * u)) / (0.07 * u));
    cp.setXYZ(i, cx * fold, cy, z + (cz - z) * fold);
  }
  capeG.computeVertexNormals();
  k.add(capeG, (_x, h) => (h < y - 0.017 * u ? GOLD : banner), { crisp: true, shine: 0.12 });

  // Pleated standing fan collar behind the head with plum inner lining and rolled gold rim.
  const cols = 96;
  const fan = (r: number, up: number, pleats = 0): V3[] =>
    Array.from({ length: cols + 1 }, (_, i): V3 => {
      const a = ((i / cols) * 2 - 1) * 1.75;
      const wave = Math.sin((i / cols) * 28 * Math.PI * 0.5) * pleats;
      return [
        Math.sin(a) * (0.05 + r + wave) * u,
        m.shoulder.y + (0.03 + up * (0.6 + 0.4 * Math.cos(a))) * u,
        -Math.cos(a) * (0.042 + (r + wave) * 0.8) * u + 0.002,
      ];
    });
  k.add(sheet([fan(0, 0), fan(0.007, 0.01, 0.001), fan(0.014, 0.021, 0.002), fan(0.022, 0.033, 0.0025), fan(0.03, 0.045, 0.003), fan(0.038, 0.057, 0.003), fan(0.045, 0.068, 0.003)], 0.0065), (x, py, pz) => (pz > 0 && Math.abs(x) > 0.04 ? shade(PLUM, 0.9) : py < m.shoulder.y + 0.04 * u ? shade(banner, 0.9) : banner));
  k.add(sweep(fan(0.046, 0.07, 0.0025).map((at): Ring => ({ at, w: 0.0068 })), { sides: 18, ends: [0.004, 0.004], side: [0, 1, 0] }), GOLD, { shine: 0.85 });

  // Ornate brooch at the throat: sculpted gold ring + 4 prongs + faceted glowing violet crystal.
  const [by, bz] = [m.shoulder.y + 0.012, m.chest.h * 1.24];
  k.add(new TorusGeometry(0.021, 0.0055, 20, 56), GOLD, { y: by, z: bz, shine: 0.85 });
  k.add(shape.rock(0.02, 2), VIOLET, { y: by, z: bz + 0.005, s: [0.85, 1.15, 0.58], glow: true });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    k.add(new SphereGeometry(0.0048, 10, 8), GOLD, { x: Math.cos(a) * 0.021, y: by + Math.sin(a) * 0.021, z: bz + 0.006, shine: 0.85 });
  }
}

function buildGown(k: Kit, f: { m: Measures }, side: 1 | -1): void {
  const { m } = f;
  const { waist } = m;
  const long = waist.y - 0.018;
  const cols = 108;
  const down = Array.from({ length: 42 }, (_, i) => 1 - i / 41);

  k.soft((x, y) => Math.min(1, Math.abs(x) / (waist.w * 0.8)) * Math.min(1, Math.max(0, (waist.y - y) / long)) * 0.85, () => {
    const rows = down.map((t) =>
      Array.from({ length: cols }, (_, i) => {
        const a = (i / (cols - 1)) * Math.PI;
        const p = gownPoint(m, GOWN, side, t, a, 0);
        const mask = Math.min(1, Math.max(0, (a - 0.34) / 0.45));
        const fold = 1 - Math.cos(a * 6) * 0.055 * t * mask;
        return [p[0] * fold, p[1], p[2] * fold] as V3;
      }),
    );
    const colour = (t: number, a: number): number => {
      if (t > 0.94) return GOLD;
      if (a < 0.32) return PLUM;
      if (a < 0.38) return GOLD;
      return BLUE;
    };
    k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0), byCell(cols - 1, (j, i) => colour((down[j]! + down[j + 1]!) / 2, (((side > 0 ? i : cols - 2 - i) + 0.5) / (cols - 1)) * Math.PI)));
  });

  // Bevelled gold stars embroidered onto the gown folds.
  k.soft((x) => Math.min(1, Math.abs(x) / 0.05) * 0.6, () => {
    for (const [t, a, r] of [
      [0.38, 0.92, 0.017],
      [0.64, 0.62, 0.021],
      [0.7, 1.32, 0.016],
      [0.84, 0.95, 0.014],
      [0.48, 1.78, 0.018],
      [0.78, 1.92, 0.018],
      [0.56, 2.32, 0.015],
    ] as const) {
      const p = gownPoint(m, GOWN, side, t, a, 0);
      const mask = Math.min(1, Math.max(0, (a - 0.34) / 0.45));
      const fold = 1 - Math.cos(a * 6) * 0.055 * t * mask;
      const at: V3 = [p[0] * fold, p[1], p[2] * fold];
      k.add(plate(starOutline(r), 0.0055, 0.0014), GOLD, { x: at[0], y: at[1], z: at[2], ry: Math.atan2(at[0] / m.waist.w, at[2] / m.waist.h), rx: -0.22, rz: a, shine: 0.72 });
    }
  });
}

function buildWeapon(k: Kit, f: { m: Measures; handR: V3 }): void {
  const foot = -f.handR[1] / f.m.unit + 0.012;
  // Fluted purple-wood arcane staff shaft with shod gold ferrule at the foot.
  const shaftRings = smooth([
    { at: [0, foot, 0], w: 0.0175 },
    { at: [0, foot + 0.022, 0], w: 0.0175 },
    { at: [0, foot + 0.038, 0], w: 0.0112 },
    { at: [0, 0.1, 0], w: 0.0116 },
    { at: [0, 0.32, 0], w: 0.0122 },
  ], 44).map(({ at, w }) => [w, at[1]] as const);
  k.add(lathe(shaftRings, 40), (x, y, z) => {
    if (y < foot + 0.032) return GOLD;
    const groove = Math.sin(Math.atan2(z, x) * 8 + y * 14) > 0.3 ? 1.06 : 0.88;
    return shade(WOOD_PURPLE, groove);
  }, { shine: 0.25 });

  // Spiral gold wire inlay around the upper shaft.
  const inlay = Array.from({ length: 84 }, (_, i): Ring => {
    const t = i / 83;
    const a = t * TAU * 3;
    return { at: [Math.sin(a) * 0.0128, 0.08 + t * 0.2, Math.cos(a) * 0.0128], w: 0.0022 };
  });
  k.add(sweep(inlay, { sides: 12, ends: [0.001, 0.001], side: [0, 1, 0] }), GOLD, { shine: 0.85 });

  // Four ornate gold collars with raised beaded rims along the shaft.
  for (const y of [-0.2, -0.06, 0.07, 0.2]) {
    k.add(lathe([[0.0125, y - 0.014], [0.0185, y - 0.004], [0.0195, y], [0.0185, y + 0.004], [0.0125, y + 0.014]], 40, { ends: ["open", "open"] }), GOLD, { shine: 0.85 });
  }
  // Ornate lotus/chalice collar supporting the armillary head.
  k.add(lathe([[0.012, 0.285], [0.02, 0.3], [0.029, 0.314], [0.023, 0.332], [0.008, 0.346]], 40, { ends: ["open", 0.003] }), GOLD, { shine: 0.88 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    k.add(sweep(smooth([
      { at: [Math.cos(a) * 0.02, 0.312, Math.sin(a) * 0.02], w: 0.006, h: 0.0035 },
      { at: [Math.cos(a) * 0.032, 0.332, Math.sin(a) * 0.032], w: 0.007, h: 0.0035 },
      { at: [Math.cos(a) * 0.026, 0.352, Math.sin(a) * 0.026], w: 0.002, h: 0.002 },
    ], 10), { sides: 12, ends: ["open", 0.002], side: [0, 1, 0] }), GOLD, { shine: 0.88 });
  }

  k.group({ y: 0.408 }, () => {
    // Smooth high-res armillary rings + decorative gold collar studs.
    k.add(new TorusGeometry(0.066, 0.0085, 24, 96), GOLD, { shine: 0.88 });
    k.add(new TorusGeometry(0.054, 0.006, 20, 80), GOLD, { ry: HALF, rz: 0.4, shine: 0.88 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      k.add(new SphereGeometry(0.0048, 16, 12), shade(GOLD, 1.12), { x: Math.cos(a) * 0.066, y: Math.sin(a) * 0.066, z: 0.008, shine: 0.9 });
    }
    // Sculpted bevelled sun-points around the outer ring.
    for (const a of [-0.75, 0, 0.75]) {
      const h = a === 0 ? 0.064 : 0.044;
      const yBase = a === 0 ? 0.072 : 0.07;
      k.group({ rz: a }, () =>
        k.add(sweep([
          { at: [0, yBase, 0], w: 0.012, h: 0.008 },
          { at: [0, yBase + h * 0.4, 0], w: 0.008, h: 0.006 },
          { at: [0, yBase + h, 0], w: 0.0015, h: 0.0015 },
        ], { sides: 8, ends: ["open", 0.002] }), GOLD, { facet: true, shine: 0.88 }),
      );
    }
    both((s) =>
      k.add(sweep([
        { at: [s * 0.068, 0, 0], w: 0.009, h: 0.007 },
        { at: [s * 0.102, 0, 0], w: 0.0015, h: 0.0015 },
      ], { sides: 8, ends: ["open", 0.002], side: [0, 1, 0] }), GOLD, { facet: true, shine: 0.88 }),
    );
    // Glowing multifaceted arcane violet crystal core + inner bright shards (`spark`).
    const sparkDye: Paint = (_x, y) => (y > 0.01 ? shade(VIOLET, 1.28) : VIOLET);
    k.part("spark", [0, 0, 0], () => {
      k.add(shape.rock(0.036, 2), sparkDye, { glow: true });
      k.add(shape.gem(0.039), shade(VIOLET, 1.35), { s: [0.55, 1.15, 0.55], glow: true });
    });
  });
}

const VERY_HIGH_BODY: Race = {
  ...BODY,
  head: buildHead,
  trunk: buildTrunk,
  hand: buildHand,
  foot: buildFoot,
};

const VERY_HIGH_KIT: EquipmentSet = {
  ...KIT,
  chest: buildChest,
  leg: buildGown,
  weapon: buildWeapon,
};

export const cinder: Finished = {
  gait: ordinary.gait,
  build: (k, banner) => soldier(k, VERY_HIGH_BODY, VERY_HIGH_KIT, banner),
};
