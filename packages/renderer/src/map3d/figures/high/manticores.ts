// High-detail Manticores (docs/art/high-detail.md): muscular lion body with flank stripes, shoulder/spine fur and
// wing-root fur mantle, 4-tier smooth fluted mane, sculpted roaring lion head with nostrils, ear tufts, incisors,
// fangs, tongue and glowing slit eyes, seamless muscled legs with 4-toed clawed paws, veined scalloped bat wings
// with physical membrane ribs and propatagium, and articulated chitin scorpion tail with lateral plates, ivory
// spikes and barbed stinger.
import { BufferAttribute, SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { TAU } from "../../motion";
import { sheet, smooth, sweep, type V3 } from "../../shapes";
import { spike } from "../chaos";
import type { Finished } from "../finished";
import { manticores as ordinaryManticores } from "../manticores";
import { followsFinger, hide, lock, nearBone, pelt, tone } from "../pelt";
import { both, shade } from "../soldier";

const COAT = 0xd6913f;
const BACK = 0xa8622e;
const BELLY = 0xeec58a;
const STRIPE = 0x7c3e1e;
const MANE = 0x8a3a22;
const MANE_DEEP = 0x5c2314;
const MANE_TIP = 0xb8552a;
const SHELL = 0x8c3b30;
const SHELL_PALE = 0xae5438;
const SHELL_DARK = 0x59211b;
const IVORY = 0xf4e8cf;
const CLAW_TIP = 0x4b382a;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const baseCoat = hide(BACK, COAT, BELLY);
const torsoCoat: Paint = (x, y, z, n) => {
  const c = baseCoat(x, y, z, n);
  // Crisp manticore flank stripes along the ribs and haunches (matching the unit's panel look).
  const inBand = z > -0.22 && z < 0.12 && n.y > -0.35 && Math.abs(x) > 0.042;
  if (inBand) {
    const stripe = Math.pow(Math.max(0, Math.cos(z * 56 + Math.abs(x) * 7)), 5) * 0.55;
    return tone(c, STRIPE, stripe);
  }
  // Pale chest brisket below the mane.
  if (z > 0.15 && y < 0.45 && n.z > 0.35) return tone(c, BELLY, 0.72);
  return c;
};
const limbCoat = hide(COAT, COAT, shade(COAT, 0.86));

/** The line of the scorpion tail, from the rump back and up, over, and forward to the sting. */
const TAIL: readonly V3[] = [
  [0, 0.47, -0.25],
  [0, 0.45, -0.34],
  [0, 0.48, -0.43],
  [0, 0.56, -0.495],
  [0, 0.66, -0.52],
  [0, 0.765, -0.505],
  [0, 0.86, -0.455],
  [0, 0.925, -0.375],
  [0, 0.95, -0.28],
];

function scorpionTail(k: Kit): void {
  const ringSeg = (i: number): void => {
    const [a, b] = [TAIL[i]!, TAIL[i + 1]!];
    const w = 0.052 - i * 0.0022;
    const segCol = i % 2 ? SHELL_PALE : SHELL;
    // Articulated chitinous segment: ball socket, dorsal keel, lateral plates, flared collar.
    const g = sweep([
      { at: lerp(a, b, -0.08), w: w * 0.58, h: w * 0.58 },
      { at: lerp(a, b, 0.16), w: w * 0.94, h: w * 0.9 },
      { at: lerp(a, b, 0.48), w: w * 1.05, h: w * 0.97 },
      { at: lerp(a, b, 0.82), w: w * 1.11, h: w * 1.04 },
      { at: lerp(a, b, 0.95), w: w * 0.98, h: w * 0.92 },
      { at: lerp(a, b, 1.04), w: w * 0.66, h: w * 0.64 },
    ], { sides: 16, ends: ["open", 0.006], square: 2.2 });
    const pos = g.getAttribute("position") as BufferAttribute;
    for (let j = 1; j <= 4; j++) {
      for (let c = 0; c < 16; c++) {
        if (c === 0 || c === 4 || c === 8 || c === 12) {
          const idx = j * 16 + c;
          pos.setXYZ(idx, pos.getX(idx) * 1.06, pos.getY(idx) * 1.04, pos.getZ(idx) * 1.04);
        }
      }
    }
    g.computeVertexNormals();
    k.add(g, (x, y, z) => {
      const d = Math.hypot(x - a[0], y - a[1], z - a[2]) / (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1);
      return d < 0.18 || d > 0.91 ? SHELL_DARK : segCol;
    }, { shine: 0.58 });

    // Bright ivory curved dorsal venom spike + twin lateral chitin spurs on segments 2..7.
    if (i > 1) {
      const m = lerp(a, b, 0.68);
      const [dy, dz] = [b[1] - a[1], b[2] - a[2]];
      const n = Math.hypot(dy, dz) || 1;
      const [oy, oz] = [-dz / n, dy / n];
      const out = oz * -1 > 0 || oy > 0.5 ? 1 : -1;
      const [ny, nz] = [oy * out, oz * out];
      const root: V3 = [0, m[1] + ny * w * 0.85, m[2] + nz * w * 0.85];
      const mid: V3 = [0, m[1] + ny * (w + 0.024) + (dy / n) * 0.01, m[2] + nz * (w + 0.024) + (dz / n) * 0.01];
      const tip: V3 = [0, m[1] + ny * (w + 0.048) + (dy / n) * 0.025, m[2] + nz * (w + 0.048) + (dz / n) * 0.025];
      k.add(sweep([
        { at: root, w: 0.014, h: 0.01 },
        { at: mid, w: 0.009, h: 0.007 },
        { at: tip, w: 0.001, h: 0.001 },
      ], { sides: 7, ends: ["open", "open"], side: [1, 0, 0] }), (x, y, z) => {
        const t = Math.hypot(x - root[0], y - root[1], z - root[2]) / 0.05;
        return t < 0.18 ? SHELL : IVORY;
      }, { shine: 0.4 });
      both((s) => k.add(shape.cone(0.009, 0.024, 5), SHELL_DARK, { x: s * w * 0.96, y: m[1], z: m[2], rz: -s * 1.45, shine: 0.45 }));
    }
  };

  k.part("tail", TAIL[0]!, () => {
    for (let i = 0; i < 4; i++) ringSeg(i);
    k.part("tailEnd", TAIL[4]!, () => {
      for (let i = 4; i < 7; i++) ringSeg(i);
      k.part("x1", TAIL[7]!, () => {
        ringSeg(7);
        // Sculpted venomous telson bulb with dorsal keel and striations.
        k.add(sweep(smooth([
          { at: [0, 0.952, -0.285], w: 0.03, h: 0.028 },
          { at: [0, 0.96, -0.246], w: 0.062, h: 0.058 },
          { at: [0, 0.952, -0.205], w: 0.066, h: 0.06 },
          { at: [0, 0.935, -0.168], w: 0.05, h: 0.046 },
          { at: [0, 0.905, -0.135], w: 0.026, h: 0.025 },
        ], 10), { sides: 18, ends: ["open", "open"] }), (_x, y, z, n) => {
          if (n.y > 0.72) return SHELL_DARK;
          return Math.sin(z * 110 + y * 40) > 0.3 ? SHELL_PALE : SHELL;
        }, { shine: 0.58 });
        // Curved barbed stinger.
        k.add(sweep(smooth([
          { at: [0, 0.915, -0.147], w: 0.03 },
          { at: [0, 0.88, -0.105], w: 0.022 },
          { at: [0, 0.83, -0.081], w: 0.013 },
          { at: [0, 0.78, -0.078], w: 0.007 },
          { at: [0, 0.742, -0.084], w: 0.001 },
        ], 10), { sides: 12, ends: ["open", "open"] }), (_x, y) => (y < 0.8 ? CLAW_TIP : IVORY), { shine: 0.55 });
        both((s) => spike(k, [s * 0.004, 0.79, -0.082], [s * 0.016, 0.808, -0.095], 0.0045, CLAW_TIP, 4));
      });
    });
  });
}

function finePaw(k: Kit, [x, y, z]: V3): void {
  k.add(sweep([
    { at: [x, y, z - 0.03], w: 0.039, h: 0.03 },
    { at: [x, y + 0.005, z + 0.02], w: 0.05, h: 0.034 },
    { at: [x, y - 0.001, z + 0.054], w: 0.045, h: 0.026 },
  ], { sides: 12, ends: [0.012, 0.014], square: 2.5 }), COAT);
  for (const [tx, len] of [[-0.64, 0.94], [-0.22, 1.08], [0.22, 1.08], [0.64, 0.94]] as const) {
    const start: V3 = [x + tx * 0.042, y + 0.002, z + 0.048];
    const knuckle: V3 = [x + tx * 0.044, y + 0.007, z + 0.048 + 0.018 * len];
    const tip: V3 = [x + tx * 0.045, y - 0.005, z + 0.048 + 0.036 * len];
    k.add(sweep([
      { at: start, w: 0.012, h: 0.015 },
      { at: knuckle, w: 0.0145, h: 0.018 },
      { at: tip, w: 0.01, h: 0.012 },
    ], { sides: 8, ends: ["open", 0.005] }), COAT);
    k.add(sweep([
      { at: tip, w: 0.009, h: 0.0105 },
      { at: [tip[0], tip[1] - 0.003, tip[2] + 0.015], w: 0.006, h: 0.0075 },
      { at: [tip[0], tip[1] - 0.02, tip[2] + 0.028], w: 0.001, h: 0.001 },
    ], { sides: 6, ends: ["open", "open"] }), (_px, _py, pz) => (pz > tip[2] + 0.015 ? CLAW_TIP : IVORY), { shine: 0.35 });
  }
}

function legs(k: Kit, s: 1 | -1): void {
  const shoulder: V3 = [s * 0.09, 0.44, 0.14];
  const knee: V3 = [s * 0.105, 0.235, 0.16 + s * 0.02];
  const wrist: V3 = [s * 0.108, 0.075, 0.19 + s * 0.045];
  k.part(s > 0 ? "legL" : "legR", shoulder, () => {
    const upperEnd = lerp(knee, wrist, 0.06);
    k.add(sweep(smooth([
      { at: [s * 0.075, 0.51, 0.13], w: 0.036, h: 0.06 },
      { at: [s * 0.1, 0.42, 0.145], w: 0.063, h: 0.084 },
      { at: lerp(shoulder, knee, 0.56), w: 0.048, h: 0.056 },
      { at: lerp(shoulder, knee, 0.88), w: 0.039, h: 0.042 },
      { at: knee, w: 0.034, h: 0.037 },
      { at: upperEnd, w: 0.025, h: 0.027 },
    ], 11), { sides: 16, ends: [0.02, "open"] }), limbCoat);
    // Elbow fur tufts.
    lock(k, { at: [knee[0] + s * 0.02, knee[1] + 0.03, knee[2] - 0.025], out: [s * 0.4, -0.2, -1] }, { long: 0.06, w: 0.02, flow: [0, -1, -0.35], lift: 0.22, colour: BACK, tip: COAT });
    k.part(s > 0 ? "shinL" : "shinR", knee, () => {
      const lowerStart = lerp(knee, shoulder, 0.08);
      k.add(sweep(smooth([
        { at: lowerStart, w: 0.031, h: 0.034 },
        { at: knee, w: 0.038, h: 0.041 },
        { at: lerp(knee, wrist, 0.36), w: 0.04, h: 0.044 },
        { at: lerp(knee, wrist, 0.78), w: 0.031 },
        { at: wrist, w: 0.033 },
      ], 10), { sides: 14, ends: ["open", 0.012] }), limbCoat);
      spike(k, [wrist[0] - s * 0.026, wrist[1] + 0.016, wrist[2] + 0.004], [wrist[0] - s * 0.038, wrist[1] + 0.002, wrist[2] + 0.02], 0.006, CLAW_TIP, 5);
      finePaw(k, [wrist[0], 0.042, wrist[2] + 0.018]);
    });
  });

  const hip: V3 = [s * 0.075, 0.43, -0.19];
  const stifle: V3 = [s * 0.112, 0.27, -0.135 - s * 0.02];
  const hock: V3 = [s * 0.112, 0.155, -0.245 - s * 0.02];
  k.part(s > 0 ? "legBL" : "legBR", hip, () => {
    const upperEnd = lerp(stifle, hock, 0.06);
    k.add(sweep(smooth([
      { at: [s * 0.055, 0.49, -0.2], w: 0.034, h: 0.058 },
      { at: [s * 0.088, 0.41, -0.185], w: 0.065, h: 0.1 },
      { at: lerp(hip, stifle, 0.62), w: 0.054, h: 0.074 },
      { at: stifle, w: 0.035, h: 0.04 },
      { at: upperEnd, w: 0.026, h: 0.03 },
    ], 11), { sides: 16, ends: [0.02, "open"] }), limbCoat);
    lock(k, { at: [hip[0] + s * 0.045, hip[1] - 0.03, hip[2] - 0.045], out: [s * 0.4, 0, -1] }, { long: 0.062, w: 0.021, flow: [0, -1, -0.35], lift: 0.22, colour: BACK, tip: COAT });
    k.part(s > 0 ? "shinBL" : "shinBR", stifle, () => {
      const heel: V3 = [hock[0], 0.06, hock[2] + 0.02];
      const lowerStart = lerp(stifle, hip, 0.08);
      k.add(sweep(smooth([
        { at: lowerStart, w: 0.032, h: 0.037 },
        { at: stifle, w: 0.038, h: 0.044 },
        { at: lerp(stifle, hock, 0.48), w: 0.033, h: 0.039 },
        { at: hock, w: 0.025, h: 0.031 },
        { at: heel, w: 0.028 },
      ], 11), { sides: 14, ends: ["open", 0.01] }), limbCoat);
      finePaw(k, [heel[0], 0.04, heel[2] + 0.03]);
    });
  });
}

/** Smoothly curved fluted mane lock tapering back onto the lion's shoulders. */
function maneLock(k: Kit, a: number, r0: number, r1: number, z0: number, z1: number, y0: number, w: number, baseCol: number, tipCol: number): void {
  const [x, y] = [Math.sin(a), Math.cos(a)];
  const long = y < -0.4 ? 1.24 : 1;
  const p0: V3 = [x * r0, y0 + y * r0, z0];
  const p1: V3 = [x * (r0 + r1) * 0.56 * long, y0 + y * (r0 + r1) * 0.56 * long, (z0 + z1) / 2 + 0.014];
  const p2: V3 = [x * r1 * long, y0 + y * r1 * long, z1];
  const curveRings = smooth([
    { at: p0, w, h: w * 0.65 },
    { at: p1, w: w * 0.94, h: w * 0.54 },
    { at: p2, w: 0.002, h: 0.002 },
  ], 5);
  const g = sweep(curveRings, { sides: 8, ends: ["open", "open"], side: [y, -x, 0] });
  k.add(g, (_px, _py, pz) => {
    const t = Math.min(1, Math.max(0, (z0 - pz) / Math.max(0.02, z0 - z1)));
    return tone(baseCol, tipCol, t);
  });
}

function head(k: Kit): void {
  k.part("neck", [0, 0.5, 0.18], () => {
    k.soft((_x, _y, z) => (z - 0.1) / 0.12, () => {
      // Inner mane core.
      k.add(sweep([
        { at: [0, 0.49, 0.08], w: 0.12, h: 0.125 },
        { at: [0, 0.56, 0.15], w: 0.142, h: 0.142 },
        { at: [0, 0.63, 0.22], w: 0.142, h: 0.142 },
        { at: [0, 0.665, 0.275], w: 0.115, h: 0.115 },
      ], { sides: 10, ends: ["open", "open"] }), MANE);
      // Four overlapping tiers of smooth, sculpted curved mane locks.
      for (const i of [-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5]) {
        maneLock(k, ((i + 0.5) / 10) * TAU, 0.12, 0.23, 0.155, -0.015, 0.595, 0.052, MANE_DEEP, MANE);
      }
      for (let i = 0; i < 14; i++) {
        maneLock(k, ((i + 0.5) / 14) * TAU, 0.112, 0.238, 0.21, 0.095, 0.648, 0.046, MANE_DEEP, MANE);
      }
      for (let i = 0; i < 14; i++) {
        maneLock(k, (i / 14) * TAU, 0.098, 0.205, 0.252, 0.165, 0.665, 0.04, MANE, MANE_TIP);
      }
      for (let i = 0; i < 14; i++) {
        maneLock(k, ((i + 0.5) / 14) * TAU, 0.082, 0.168, 0.282, 0.215, 0.672, 0.034, MANE, MANE_TIP);
      }
    });

    k.part("head", [0, 0.655, 0.27], () => k.group({ y: 0.672, z: 0.315, rx: 0.12, s: 1.18 }, () => {
      // Sculpted feline cranium and cheeks.
      k.add(sweep(smooth([
        { at: [0, 0, -0.062], w: 0.075, h: 0.076 },
        { at: [0, 0.005, -0.014], w: 0.089, h: 0.087 },
        { at: [0, 0.003, 0.03], w: 0.076, h: 0.071 },
        { at: [0, -0.008, 0.058], w: 0.052, h: 0.049 },
      ], 11), { sides: 18, ends: ["open", 0.008] }), COAT);

      // Broad muzzle with sculpted whisker pads.
      k.add(sweep(smooth([
        { at: [0, -0.012, 0.035], w: 0.05, h: 0.036 },
        { at: [0, -0.018, 0.076], w: 0.048, h: 0.032 },
        { at: [0, -0.022, 0.108], w: 0.036, h: 0.024 },
      ], 8), { sides: 16, ends: ["open", 0.008], square: 2.5 }), BELLY);
      both((s) => k.add(new SphereGeometry(0.016, 8, 6), BELLY, { x: s * 0.02, y: -0.026, z: 0.098, s: [1.15, 0.85, 0.9] }));

      // Nasal bridge, nose leather and nostrils.
      k.add(sweep([
        { at: [0, 0.052, 0.04], w: 0.022, h: 0.012 },
        { at: [0, 0.02, 0.09], w: 0.019, h: 0.01 },
        { at: [0, 0.004, 0.118], w: 0.022, h: 0.011 },
      ], { sides: 9, ends: [0.004, 0.006] }), (_x, _y, z) => (z > 0.1 ? 0x4a2620 : COAT));
      both((s) => k.add(shape.gem(0.0045), 0x26120e, { x: s * 0.011, y: 0.002, z: 0.12 }));

      // Dark palate and upper incisors.
      k.add(sweep([{ at: [0, -0.035, 0.028], w: 0.038, h: 0.012 }, { at: [0, -0.036, 0.094], w: 0.026, h: 0.008 }], { sides: 8 }), 0x6a1c19);
      for (const x of [-0.014, -0.005, 0.005, 0.014]) {
        spike(k, [x, -0.036, 0.102], [x, -0.052, 0.104], 0.004, IVORY, 4);
      }

      both((s) => {
        // Large vivid glowing amber eyes with dark vertical slit pupil.
        k.add(new SphereGeometry(0.018, 10, 7), 0xffd23a, { x: s * 0.043, y: 0.026, z: 0.053, s: [0.95, 0.88, 0.65], glow: true });
        k.add(shape.box(0.0058, 0.021, 0.006), 0x24120c, { x: s * 0.043, y: 0.026, z: 0.064 });
        // Furred tiger-striped brow ridge.
        k.add(sweep(smooth([
          { at: [s * 0.014, 0.041, 0.072], w: 0.008, h: 0.006 },
          { at: [s * 0.042, 0.052, 0.063], w: 0.012, h: 0.008 },
          { at: [s * 0.07, 0.055, 0.04], w: 0.007, h: 0.006 },
        ], 8), { sides: 8, ends: [0.003, 0.003], side: [0, 1, 0] }), STRIPE);
        // Fangs and cheek teeth.
        k.add(sweep([
          { at: [s * 0.027, -0.028, 0.092], w: 0.0105 },
          { at: [s * 0.028, -0.056, 0.095], w: 0.0055 },
          { at: [s * 0.028, -0.078, 0.096], w: 0.001 },
        ], { sides: 6, ends: ["open", "open"] }), IVORY, { shine: 0.35 });
        spike(k, [s * 0.03, -0.032, 0.068], [s * 0.03, -0.052, 0.07], 0.0055, IVORY, 4);
        spike(k, [s * 0.032, -0.032, 0.048], [s * 0.032, -0.048, 0.05], 0.005, IVORY, 4);
        // Sculpted rounded ears with inner ear tuft.
        k.add(sweep([
          { at: [s * 0.058, 0.07, -0.02], w: 0.03, h: 0.014 },
          { at: [s * 0.074, 0.105, -0.022], w: 0.031, h: 0.013 },
          { at: [s * 0.08, 0.128, -0.026], w: 0.015, h: 0.008 },
        ], { sides: 10, ends: ["open", 0.004] }), (_px, _py, pz) => (pz > -0.015 ? 0x5c3622 : COAT));
        k.add(shape.cone(0.01, 0.026, 5), BELLY, { x: s * 0.068, y: 0.096, z: -0.012, rz: -s * 0.55 });
      });

      k.part("jaw", [0, -0.03, 0.01], () => k.group({ rx: 0.24, y: -0.004 }, () => {
        k.add(sweep(smooth([
          { at: [0, -0.044, 0.0], w: 0.05, h: 0.022 },
          { at: [0, -0.048, 0.058], w: 0.042, h: 0.018 },
          { at: [0, -0.044, 0.098], w: 0.028, h: 0.013 },
        ], 8), { sides: 14, ends: ["open", 0.006] }), (_x, y) => (y > -0.036 ? 0x9a3a34 : BELLY));
        k.add(sweep([{ at: [0, -0.032, 0.02], w: 0.024, h: 0.007 }, { at: [0, -0.035, 0.078], w: 0.016, h: 0.005 }], { sides: 7, ends: [0.004, 0.004] }), 0xbd4642);
        for (const x of [-0.01, 0, 0.01]) {
          spike(k, [x, -0.033, 0.088], [x, -0.019, 0.091], 0.0032, IVORY, 4);
        }
        both((s) => spike(k, [s * 0.022, -0.034, 0.08], [s * 0.022, -0.01, 0.084], 0.0068, IVORY, 4));
        // Smooth layered chin beard.
        for (const [bx, w, drop] of [[-0.014, 0.014, 0.052], [0, 0.022, 0.072], [0.014, 0.014, 0.052]] as const) {
          k.add(sweep([
            { at: [bx, -0.055, 0.068], w, h: 0.012 },
            { at: [bx * 0.5, -0.055 - drop * 0.55, 0.07], w: w * 0.68, h: 0.009 },
            { at: [0, -0.055 - drop, 0.072], w: 0.002, h: 0.002 },
          ], { sides: 7, ends: ["open", "open"] }), (_x, y) => (y < -0.098 ? MANE_TIP : MANE));
        }
      }));
    }));
  });
}

/** High-detail bat wing with propatagium flap, jointed fingers with tip claws, membrane tendon ribs, and scalloped web. */
function fineBatWing(k: Kit, s: 1 | -1): void {
  const m = ([x, y, z]: V3): V3 => [s * x, y, z];
  const root = m([0.085, 0.545, 0.03]);
  const elbow = m([0.25, 0.765, -0.06]);
  const wrist = m([0.4, 0.95, 0.04]);
  const foot = m([0.085, 0.49, -0.17]);
  const tips = ([
    [0.8, 1.03, -0.06],
    [0.83, 0.75, -0.2],
    [0.62, 0.52, -0.3],
  ] as const).map(m);
  const arm = 0.044;
  const thick = 0.0155;
  const bone = 0xa85a3a;
  const cut = 0.24;
  const bow = 0.055;
  const reach = Math.max(...tips.map((t) => Math.hypot(t[0] - wrist[0], t[1] - wrist[1], t[2] - wrist[2])));
  const finger = (i: number, t: number): V3 => {
    const p = lerp(wrist, tips[i]!, t);
    const b = Math.sin(t * Math.PI) * bow * (1 - (i / tips.length) * 0.5);
    return [p[0] + s * b * 0.35, p[1] + b, p[2] - b * 0.3];
  };
  const near = nearBone([...tips.map((t) => [wrist, t] as const), [root, elbow], [elbow, wrist]], reach * 0.16);
  const paint: Paint = (x, y, z) => {
    const far = Math.hypot(x - wrist[0], y - wrist[1], z - wrist[2]) / reach;
    const vein = Math.pow(Math.abs(Math.sin(far * 24 + (x - wrist[0]) * 16)), 8) * 0.16;
    return tone(tone(0x8c3430, 0xd87048, (far - 0.15) * 1.15 + vein), bone, near(x, y, z) * 0.65);
  };
  const rows = 10;
  const cols = 12;
  const steps = (n: number): number[] => Array.from({ length: n }, (_, i) => i / (n - 1));
  const put = (all: V3[][], turn: boolean): void => {
    if (turn) for (const r of all) r.reverse();
    k.add(sheet(all, 0.004), paint, { thin: 0.45 });
  };

  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    k.add(sweep(smooth([
      { at: lerp(root, elbow, -0.12), w: arm * 1.18 },
      { at: lerp(root, elbow, 0.48), w: arm * 0.88 },
      { at: elbow, w: arm * 0.6 },
    ], 8), { sides: 12, ends: ["open", arm * 0.3], side: [0, 0, 1] }), bone);
    k.add(sweep(smooth([
      { at: elbow, w: arm * 0.6 },
      { at: lerp(elbow, wrist, 0.48), w: arm * 0.56 },
      { at: wrist, w: arm * 0.46 },
    ], 8), { sides: 12, ends: ["open", arm * 0.3], side: [0, 0, 1] }), bone);
    // Leading-edge propatagium flap between shoulder and wrist.
    const prop = [0, 0.33, 0.67, 1].map((t) => [0, 0.5, 1].map((u): V3 => {
      const top = lerp(root, wrist, u);
      const mid = u < 0.5 ? lerp(root, elbow, u * 2) : lerp(elbow, wrist, u * 2 - 1);
      return lerp(mid, [top[0], top[1] + 0.016 * Math.sin(u * Math.PI), top[2] + 0.028 * Math.sin(u * Math.PI)], t);
    }));
    put(prop, s < 0);
    // Elbow spur.
    spike(k, elbow, [elbow[0] - s * 0.02, elbow[1] - 0.026, elbow[2] - 0.048], arm * 0.38, bone, 5);

    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      tips.forEach((tip, i) => {
        const fingerRings = [0, 0.16, 0.34, 0.52, 0.68, 0.85, 1].map((t) => {
          const knuckle = Math.abs(t - 0.34) < 0.05 || Math.abs(t - 0.68) < 0.05 ? 1.24 : 1;
          return { at: finger(i, t), w: thick * (1 - t * 0.72) * knuckle };
        });
        k.add(sweep(fingerRings, { sides: 8, ends: ["open", thick * 0.55], side: [0, 0, 1] }), bone);
        spike(k, tip, [tip[0] + s * 0.018, tip[1] - 0.012, tip[2] - 0.018], thick * 0.65, IVORY, 4);
      });
      // Wrist thumb claw.
      k.add(sweep([
        { at: wrist, w: arm * 0.36 },
        { at: [wrist[0], wrist[1] + arm * 1.1, wrist[2] + arm * 0.8], w: arm * 0.24 },
        { at: [wrist[0] - s * arm * 0.3, wrist[1] + arm * 1.7, wrist[2] + arm * 1.9], w: 0.002 },
      ], { sides: 7, ends: ["open", "open"] }), (_x, y) => (y > wrist[1] + arm * 0.85 ? IVORY : bone), { shine: 0.3 });

      for (let i = 0; i < tips.length - 1; i++) {
        const panelAt = (t: number, u: number): V3 => {
          const arc = Math.sin(u * Math.PI);
          const [a, b] = [finger(i, t * (1 - cut * arc)), finger(i + 1, t * (1 - cut * arc))];
          const p = lerp(a, b, u);
          return [p[0], p[1] - 0.016 * arc * t, p[2] - 0.04 * arc * t];
        };
        put(steps(rows).map((t) => steps(cols).map((u) => panelAt(t, u))), s < 0);
        // Physical membrane vein rib fanning across each wing panel.
        k.add(sweep(steps(5).map((t) => ({ at: panelAt(0.15 + t * 0.72, 0.5), w: 0.0055 * (1 - t * 0.55) })), { sides: 5, ends: ["open", 0.002] }), shade(bone, 0.92));
      }

      const last = tips.length - 1;
      k.soft(followsFinger([foot, root, elbow, wrist], (t) => finger(last, t)), () => {
        const along = (u: number): V3 => (u < 0.5 ? lerp(root, elbow, u * 2) : lerp(elbow, wrist, u * 2 - 1));
        const rowsArr = steps(rows).map((t) => steps(cols).map((u): V3 => {
          const arc = Math.sin(u * Math.PI);
          const p = u === 1 ? finger(last, t) : lerp(along(u), lerp(foot, tips[last]!, u), t * (1 - cut * arc));
          return [p[0], p[1], p[2] - 0.03 * arc * t];
        }));
        put(rowsArr, s > 0);
      });
    });
  });
}

function build(k: Kit): void {
  const trunkRings = smooth([
    { at: [0, 0.45, -0.275] as V3, w: 0.05, h: 0.055 },
    { at: [0, 0.445, -0.22] as V3, w: 0.098, h: 0.102 },
    { at: [0, 0.435, -0.12] as V3, w: 0.105, h: 0.102 },
    { at: [0, 0.44, -0.02] as V3, w: 0.093, h: 0.095 },
    { at: [0, 0.455, 0.08] as V3, w: 0.122, h: 0.132 },
    { at: [0, 0.48, 0.16] as V3, w: 0.124, h: 0.134 },
    { at: [0, 0.51, 0.215] as V3, w: 0.092, h: 0.102 },
  ], 20);
  k.add(sweep(trunkRings, { sides: 24, ends: [0.02, 0.02] }), torsoCoat);

  // Dorsal spine fur ridge & flank/shoulder fur tufts where the camera sees them.
  pelt(k, trunkRings, [
    { t: 0.14, from: -2.3, to: -0.85, n: 7 },
    { t: 0.28, from: -2.45, to: -0.7, n: 8 },
    { t: 0.44, from: -2.55, to: -0.6, n: 9 },
    { t: 0.62, from: -2.6, to: -0.55, n: 9 },
    { t: 0.78, from: -2.5, to: -0.65, n: 8 },
  ], (_t, turn) => ({
    long: 0.068,
    w: 0.022,
    flow: [0, -0.25, -1],
    lift: 0.26,
    colour: Math.sin(turn) < -0.5 ? BACK : COAT,
    tip: shade(COAT, 1.08),
    flat: true,
  }));

  scorpionTail(k);
  head(k);
  both((s) => {
    legs(k, s);
    fineBatWing(k, s);
  });
}

export const manticores: Finished = {
  ...ordinaryManticores,
  build,
};
