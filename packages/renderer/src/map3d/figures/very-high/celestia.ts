// Very-high-detail Celestia, the illusionist: slender elf with sculpted face, cupid's-bow lips, layered eyes,
// pointed ears with helix & gold ear-cuffs, deeply combed multi-strand rose-pink hair waves, filigree golden
// circlet with side scrolls & glowing lilac drop, star-crested draped owner-colour veil; gold-laced silk bodice
// with collarbone jewel, sash knot & tasseled ribbons; 3-tiered finely pleated scalloped petal-veil skirts;
// billowing gold-trimmed forearm silk veils, articulated 5-fingered hands, spiral-inlaid wand with crescent gold
// ring & faceted violet star; and a finely sculpted illusion twin with articulated hands & swirling mist ribbons.
import { SphereGeometry, TorusGeometry, Vector3 } from "three";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, point, rosy } from "../body";
import type { Finished } from "../finished";
import { byCell, combed, CREST, drape } from "../hero-form";
import { along, band, HALF, trunkOf } from "../heroes-16";
import { celestia as ordinary } from "../celestia";
import { both, GOLD, type Measures, shade } from "../soldier";

const SKIN = 0xf6d9c4;
const HAIR = 0xe893bd;
const WHITE = 0xf7f0f7;
const LILAC = 0xd3aee6;
const VIOLET = 0xa873c4;
const ECHO = 0xfff4ff;
const ECHO_DIM = 0xefd9f3;

const STAR = Array.from({ length: 8 }, (_, i): [number, number] => {
  const a = HALF + (i * Math.PI) / 4;
  const r = i % 2 ? 0.0135 : i % 4 ? 0.036 : 0.05;
  return [Math.cos(a) * r, Math.sin(a) * r];
});

const M: Measures = {
  unit: 1.14,
  hip: { x: 0.044, y: 0.25 },
  thigh: 0.105,
  shin: 0.099,
  shoulder: { x: 0.092, y: 0.45 },
  upper: 0.1,
  fore: 0.098,
  head: { y: 0.566, z: 0.014, r: 0.078 },
  chest: { y: 0.4, w: 0.08, h: 0.062 },
  waist: { y: 0.325, w: 0.056, h: 0.047 },
  arm: 0.86,
  leg: 0.95,
};

const STANCE = {
  twist: -0.12,
  handR: [-0.55, 0.1, 0.55] as V3,
  handL: [0.72, -0.3, 0.42] as V3,
  elbowR: [-0.8, -1, -0.2] as V3,
  elbowL: [0.5, -1, -0.4] as V3,
  feet: { left: 0.03, right: -0.015 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

function combedLock(k: Kit, line: readonly V3[], w: number, colour: number, { flat = 0.6, sides = 26, steps = 42, root = 0.8 } = {}): void {
  const n = line.length - 1;
  const rings = smooth(line.map((at, i) => {
    const r = w * (i === 0 ? root : i === n ? 0.12 : 1 - (i / n) ** 3 * 0.4);
    return { at, w: r, h: r * flat };
  }), steps);
  k.add(combed(sweep(rings, { sides, ends: [w * 0.2, w * 0.1] }), sides, steps, 0.12), byCell(sides, (_j, i) => (i % 4 < 2 ? colour : shade(colour, 1.09))));
}

function buildHead(k: Kit, banner: number): void {
  inHead(k, M, () => {
    k.add(sweep(smooth([
      { at: [0, -0.084, 0.018], w: 0.019, h: 0.018 },
      { at: [0, -0.064, 0.01], w: 0.039, h: 0.041 },
      { at: [0, -0.024, 0.004], w: 0.06, h: 0.062 },
      { at: [0, 0.024, 0], w: 0.065, h: 0.066 },
      { at: [0, 0.058, -0.004], w: 0.05, h: 0.052 },
    ], 34), { sides: 64, ends: [0.004, 0.014] }), rosy(SKIN));
    k.add(sweep(smooth([
      { at: [0, -0.135, -0.012], w: 0.031, h: 0.03 },
      { at: [0, -0.09, -0.008], w: 0.027, h: 0.026 },
      { at: [0, -0.05, -0.004], w: 0.025, h: 0.025 },
    ], 18), { sides: 36, ends: ["open", "open"] }), shade(SKIN, 0.88));

    // Sculpted nose bridge, tip and subtle nostrils.
    k.add(sweep(smooth([
      { at: [0, 0.012, 0.062], w: 0.0046, h: 0.0045 },
      { at: [0, -0.014, 0.072], w: 0.0072, h: 0.0078 },
      { at: [0, -0.024, 0.066], w: 0.0075, h: 0.005 },
    ], 18), { sides: 24, ends: ["open", 0.003] }), shade(SKIN, 0.96));
    both((s) => k.add(new SphereGeometry(0.0038, 12, 10), shade(SKIN, 0.92), { x: s * 0.0055, y: -0.022, z: 0.065, s: [0.9, 0.75, 0.8] }));

    // Cupid's-bow upper & lower lips.
    k.add(sweep(smooth([
      { at: [-0.016, -0.044, 0.054], w: 0.0024 },
      { at: [-0.006, -0.043, 0.06], w: 0.0042, h: 0.0032 },
      { at: [0, -0.044, 0.0605], w: 0.0038, h: 0.0028 },
      { at: [0.006, -0.043, 0.06], w: 0.0042, h: 0.0032 },
      { at: [0.016, -0.044, 0.054], w: 0.0024 },
    ], 14), { sides: 16, ends: [0.0015, 0.0015], side: [0, 1, 0] }), 0xc85474);
    k.add(sweep(smooth([
      { at: [-0.014, -0.047, 0.054], w: 0.0022 },
      { at: [0, -0.049, 0.06], w: 0.0046, h: 0.0035 },
      { at: [0.014, -0.047, 0.054], w: 0.0022 },
    ], 12), { sides: 16, ends: [0.0015, 0.0015], side: [0, 1, 0] }), 0xd66c88);

    both((s) => {
      k.group({ x: s * 0.0275, y: 0, z: 0.0595, ry: s * 0.3 }, () => {
        k.add(new SphereGeometry(0.0138, 28, 22), 0xf8f4fc, { s: [1.05, 1.14, 0.55] });
        k.add(new SphereGeometry(0.0095, 24, 18), 0x6a3f8a, { z: 0.0042, s: [0.92, 1.16, 0.5] });
        k.add(new SphereGeometry(0.0058, 20, 14), 0x1a0e26, { z: 0.0062, s: [0.9, 1.12, 0.45] });
        k.add(shape.gem(0.0034), 0xffffff, { x: s * 0.0025, y: 0.004, z: 0.0086 });
      });
      k.add(sweep(smooth([
        { at: [s * 0.015, 0.012, 0.063], w: 0.0025 },
        { at: [s * 0.03, 0.017, 0.0615], w: 0.0042 },
        { at: [s * 0.046, 0.014, 0.05], w: 0.0018 },
      ], 12), { sides: 14, ends: [0.001, 0.001], side: [0, 1, 0] }), 0x2a1c22);
      k.add(sweep(smooth([
        { at: [s * 0.011, 0.027, 0.0655], w: 0.0038 },
        { at: [s * 0.03, 0.031, 0.062], w: 0.004 },
        { at: [s * 0.049, 0.026, 0.048], w: 0.0018 },
      ], 12), { sides: 14, ends: [0.002, 0.002], side: [0, 1, 0] }), 0xb86a92);

      // Long pointed elf ear + helix rim + gold ear-cuff & drop gem.
      k.add(point([s * 0.06, -0.014, 0], [s * 0.1, 0.023, -0.018], [s * 0.145, 0.071, -0.05], 0.02, { flat: 0.42, sides: 24 }), shade(SKIN, 0.96));
      k.add(sweep(smooth(([
        [s * 0.062, 0.005, 0.002],
        [s * 0.095, 0.032, -0.014],
        [s * 0.128, 0.058, -0.036],
      ] as V3[]).map((at) => ({ at, w: 0.0028 })), 10), { sides: 12, ends: [0.002, 0.001] }), shade(SKIN, 0.9));
      k.add(shape.gem(0.0052), GOLD, { x: s * 0.088, y: 0.012, z: -0.01, shine: 0.85 });
      k.add(new TorusGeometry(0.006, 0.0014, 10, 22), GOLD, { x: s * 0.072, y: -0.012, z: -0.002, ry: HALF, shine: 0.85 });
      k.add(shape.gem(0.0048), LILAC, { x: s * 0.068, y: -0.024, z: -0.002 });
    });

    // Combed rose hair crown + twin shoulder locks forward + back locks tucked cleanly under the veil.
    k.add(combed(sweep(smooth([
      { at: [0, -0.06, -0.034], w: 0.056, h: 0.034 },
      { at: [0, -0.02, -0.022], w: 0.0715, h: 0.053 },
      { at: [0, 0.03, -0.01], w: 0.076, h: 0.069 },
      { at: [0, 0.064, -0.006], w: 0.064, h: 0.067 },
      { at: [0, 0.087, -0.008], w: 0.034, h: 0.038 },
    ], 34), { sides: 64, ends: [0.004, 0.006] }), 64, 34, 0.08), byCell(64, (_j, i) => (i % 4 < 2 ? HAIR : shade(HAIR, 1.09))));

    both((s) => {
      combedLock(k, [
        [s * 0.006, 0.082, 0.034],
        [s * 0.044, 0.058, 0.054],
        [s * 0.069, 0.012, 0.036],
        [s * 0.072, -0.05, 0.036],
        [s * 0.066, -0.115, 0.052],
        [s * 0.076, -0.192, 0.054],
      ], 0.0235, shade(HAIR, 1.06), { flat: 0.62, sides: 28, steps: 48, root: 0.7 });
      combedLock(k, [
        [s * 0.018, 0.076, 0.042],
        [s * 0.052, 0.035, 0.048],
        [s * 0.062, -0.035, 0.045],
        [s * 0.056, -0.125, 0.056],
      ], 0.011, shade(HAIR, 1.12), { flat: 0.65, sides: 18, steps: 32, root: 0.75 });
      // Tucked neatly inside the veil profile so nothing pokes through in side view.
      combedLock(k, [
        [s * 0.022, 0.02, -0.062],
        [s * 0.034, -0.07, -0.074],
        [s * 0.026, -0.16, -0.08],
        [s * 0.036, -0.25, -0.084],
        [s * 0.026, -0.32, -0.092],
      ], 0.03, HAIR, { flat: 0.6, sides: 24, steps: 42 });
    });

    // Golden circlet with delicate side-wing filigree scrolls, glowing lilac drop gem & star-crested draped veil.
    k.add(sweep(smooth([
      { at: [0, 0.036, -0.004], w: 0.076, h: 0.074 },
      { at: [0, 0.041, -0.004], w: 0.08, h: 0.078 },
      { at: [0, 0.048, -0.004], w: 0.075, h: 0.073 },
    ], 8), { sides: 72, ends: ["open", "open"] }), GOLD, { shine: 0.88 });
    both((s) => {
      k.add(sweep(smooth([
        { at: [s * 0.048, 0.044, 0.056], w: 0.0038 },
        { at: [s * 0.074, 0.054, 0.02], w: 0.0042 },
        { at: [s * 0.079, 0.048, -0.02], w: 0.0028 },
      ], 14), { sides: 14, ends: ["open", 0.002] }), GOLD, { shine: 0.88 });
      k.add(new TorusGeometry(0.007, 0.0018, 10, 20, Math.PI * 1.4), GOLD, { x: s * 0.068, y: 0.053, z: 0.034, ry: s * 0.9, shine: 0.88 });
    });
    k.add(plate([[0, 0.018], [0.016, 0], [0, -0.012], [-0.016, 0]], 0.006, 0.002), GOLD, { y: 0.044, z: 0.075, shine: 0.88 });
    k.add(new SphereGeometry(0.0125, 24, 18), 0xe6b0ff, { y: 0.036, z: 0.077, s: [0.8, 1.4, 0.6], glow: true });
    drape(k, {
      y: 0.052,
      end: -0.34,
      top: 0.066,
      hem: 0.142,
      z: 0.094,
      back: 0.085,
      wrap: [0.075, 0.07],
      folds: 16,
      depth: 0.013,
      from: 0.05,
      colour: banner,
      trim: GOLD,
      edge: 0.05,
      lining: VIOLET,
      crest: { outline: CREST.star, colour: 0xf3d9ff, at: 0.5, size: 0.055 },
    });
  });
}

function buildTrunk(k: Kit, banner: number): void {
  const { waist: w, chest: c, shoulder: s } = M;
  trunkOf(k, [
    [w.y - 0.03, w.w * 1.2, w.h * 1.2],
    [w.y, w.w, w.h],
    [c.y - 0.02, c.w * 0.86, c.h * 0.94, 0.003],
    [c.y + 0.016, c.w * 0.98, c.h * 1.06, 0.006],
    [c.y + 0.036, c.w * 0.96, c.h * 0.96, 0.003],
  ], WHITE, { sides: 72 });
  // Gold embroidered bodice front seams & filigree V-line.
  both((e) => {
    k.add(sweep(smooth([
      { at: [e * 0.022, w.y + 0.012, w.h * 1.02], w: 0.0032 },
      { at: [e * 0.028, c.y, c.h * 1.06], w: 0.0034 },
      { at: [e * 0.034, c.y + 0.034, c.h * 0.98], w: 0.0032 },
    ], 14), { sides: 14, ends: ["open", "open"] }), GOLD, { shine: 0.82 });
    // Bodice corset cross-lacing studs.
    for (let i = 0; i < 4; i++) {
      const t = i / 3;
      k.add(new SphereGeometry(0.0024, 10, 8), GOLD, {
        x: e * (0.014 + t * 0.006),
        y: w.y + 0.018 + t * 0.042,
        z: w.h * 1.04 + t * (c.h * 1.02 - w.h * 1.04),
        shine: 0.85,
      });
    }
  });

  trunkOf(k, [
    [c.y + 0.02, c.w * 0.9, c.h * 0.86],
    [s.y + 0.002, c.w * 0.92, c.h * 0.7],
    [s.y + 0.034, 0.034, 0.034],
  ], SKIN, { sides: 64 });
  band(k, c.y + 0.036, [c.w * 0.99, c.h * 1.0], 0.0075, GOLD, 0.82, 72);
  band(k, s.y + 0.018, [0.044, 0.041], 0.0042, GOLD, 0.85, 56);
  k.add(shape.gem(0.0062), 0xe6b0ff, { y: s.y + 0.012, z: 0.044, glow: true });

  const trunkTurn = -STANCE.twist * 0.3;
  k.group({ ry: trunkTurn }, () => {
    band(k, w.y - 0.004, [w.w * 1.14, w.h * 1.18], 0.021, banner, 0, 72);
    band(k, w.y - 0.004, [w.w * 1.2, w.h * 1.24], 0.0055, GOLD, 0.82, 72);
    k.add(plate([[0, -0.018], [0.016, 0], [0, 0.018], [-0.016, 0]], 0.007, 0.002), GOLD, { y: w.y - 0.004, z: w.h * 1.24, shine: 0.85 });
    k.add(new SphereGeometry(0.0125, 24, 18), 0xe6b0ff, { y: w.y - 0.004, z: w.h * 1.27, s: [1, 1.2, 0.6], glow: true });
    // Flowing sash ribbons hanging from the waist clasp.
    both((e) => {
      k.add(sweep(smooth([
        { at: [e * 0.014, w.y - 0.01, w.h * 1.22], w: 0.008, h: 0.0025 },
        { at: [e * 0.024, w.y - 0.075, w.h * 1.32], w: 0.011, h: 0.0025 },
        { at: [e * 0.032, w.y - 0.145, w.h * 1.36], w: 0.013, h: 0.002 },
      ], 16), { sides: 14, ends: ["open", 0.001], side: [1, 0, 0] }), banner);
      k.add(shape.gem(0.0035), GOLD, { x: e * 0.032, y: w.y - 0.148, z: w.h * 1.36, shine: 0.85 });
    });
  });
}

function buildHandAndVeil(k: Kit, at: V3, from: V3): void {
  const side: 1 | -1 = at[0] > 0 ? 1 : -1;
  const on = along(at, from);

  k.add(sweep([{ at: on(0.3), w: 0.026 * M.arm }, { at: on(0.2), w: 0.0275 * M.arm }], { sides: 44, ends: ["open", "open"] }), GOLD, { shine: 0.85 });

  // Silky pleated forearm veil with delicate lilac shade gradient & thin gold hem border.
  const long = 0.155;
  const uSteps = Array.from({ length: 24 }, (_, i) => 0.22 + (0.98 * i) / 23);
  const tStops = Array.from({ length: 14 }, (_, i) => i / 13);
  const rows = tStops.map((t) =>
    uSteps.map((u, i): V3 => {
      const p = on(u);
      const ripple = 1 + 0.55 * Math.sin(i * 0.65);
      return [
        p[0] + Math.sign(at[0]) * t * 0.02 * ripple,
        p[1] - t * long * (1 - Math.abs(u - 0.7) * 0.48) + 0.012,
        p[2] - t * 0.022,
      ];
    }),
  );
  k.add(sheet(rows, 0.004), byCell(uSteps.length - 1, (j) => (j >= 11 ? GOLD : j >= 9 ? shade(LILAC, 0.88) : LILAC)));

  if (side > 0) {
    const size = 0.0285;
    const palm: V3 = [0.1, 0.9, 0.3];
    const way: V3 = [0.55, 0.3, 0.7];
    const f = new Vector3(...way).normalize();
    const n = new Vector3(...palm).addScaledVector(f, -f.dot(new Vector3(...palm))).normalize();
    const s = new Vector3().crossVectors(f, n);
    const p = (a: number, b: number, c: number): V3 => {
      const v = new Vector3(...at).addScaledVector(f, a * size).addScaledVector(s, b * size).addScaledVector(n, c * size);
      return [v.x, v.y, v.z];
    };
    const across = s.toArray() as unknown as V3;
    k.add(sweep(smooth([
      { at: p(-0.8, 0, 0), w: size * 0.55, h: size * 0.45 },
      { at: p(0, 0, 0), w: size * 0.88, h: size * 0.44 },
      { at: p(0.8, 0, 0.03), w: size * 0.84, h: size * 0.33 },
    ], 10), { sides: 32, ends: [size * 0.2, size * 0.12], side: across }), SKIN);
    for (const i of [-1.5, -0.5, 0.5, 1.5]) {
      const longF = Math.abs(i) > 1 ? 0.86 : 1;
      k.add(sweep(smooth([
        { at: p(0.7, i * 0.44, 0), w: size * 0.23 },
        { at: p(0.75 + 0.75 * longF, i * 0.52, 0.16), w: size * 0.21 },
        { at: p(0.75 + 1.25 * longF, i * 0.55, 0.44), w: size * 0.15 },
      ], 10), { sides: 20, ends: ["open", size * 0.1], side: across }), SKIN);
    }
    k.add(sweep(smooth([
      { at: p(-0.3, -0.6, 0.05), w: size * 0.27 },
      { at: p(0.35, -1.2, 0.35), w: size * 0.23 },
      { at: p(0.85, -1.35, 0.65), w: size * 0.16 },
    ], 10), { sides: 20, ends: ["open", size * 0.1], side: across }), SKIN);
  } else {
    const size = 0.027;
    const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
    k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
      const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
      k.add(new SphereGeometry(0.84, 24, 18), SKIN, { x: c * 0.3, z: d * 0.3, s: [1, 1.08, 1] });
      const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
        const pts = [0, 0.14, 0.28, 0.44, 0.6, 0.74, 0.86, 1].map((t): Ring => {
          const e = wrist + a + (b - a) * t;
          return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.18) };
        });
        k.add(sweep(pts, { sides: 18, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(SKIN, 1.04));
      };
      [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.7, 3.9 - Math.abs(i - 1.5) * 0.14, 0.86, 0.23));
      finger(0.54, -0.35, -2.05, 0.9, 0.24, 0.15);
    });
  }
}

function buildFoot(k: Kit, ankle: V3, knee: V3): void {
  const at = (t: number, back = 0): V3 => [
    ankle[0] + (knee[0] - ankle[0]) * t,
    ankle[1] + (knee[1] - ankle[1]) * t,
    ankle[2] + (knee[2] - ankle[2]) * t - back,
  ];
  const w = 0.027 * M.leg * 0.85;
  k.add(sweep(smooth([
    { at: at(-0.15), w: w * 0.95 },
    { at: at(0.12), w },
    { at: at(0.55, 0.005), w: w * 1.32 },
    { at: at(0.9), w: w * 1.34 },
  ], 14), { sides: 36, ends: ["open", 0] }), LILAC);
  k.group({ x: ankle[0], y: 0, z: ankle[2], ry: Math.sign(ankle[0]) * 0.26, s: M.unit }, () => {
    const shoe = smooth([
      { at: [0, 0.022, -0.034], w: 0.022 * 0.85, h: 0.021 },
      { at: [0, 0.028, 0.004], w: 0.029 * 0.85, h: 0.028 },
      { at: [0, 0.019, 0.044], w: 0.028 * 0.85, h: 0.019 },
      { at: [0, 0.013, 0.068], w: 0.015 * 0.85, h: 0.011 },
    ], 18);
    k.add(sweep(shoe, { sides: 36, ends: [0.008, 0.008], square: 2.6 }), shade(LILAC, 0.88));
    k.add(shape.box(0.034 * 0.85, 0.014, 0.022), shade(LILAC, 0.7), { y: 0.008, z: -0.03 });
  });
}

function buildVeilSkirtTier(
  k: Kit,
  side: 1 | -1,
  { main, border, wide, deep, hem = 0.014, folds = 8, fold = 0.06, torn = 0, bell = 0.8 }: {
    main: number;
    border: number;
    wide: number;
    deep: number;
    hem?: number;
    folds?: number;
    fold?: number;
    torn?: number;
    bell?: number;
  },
): void {
  const { waist } = M;
  const top = waist.y;
  const long = top - hem;
  const n = folds * 10;
  const at = (t: number, i: number): V3 => {
    const a = (Math.PI * i) / n;
    const grow = t ** bell;
    const petal = Math.sin(a * folds);
    const r = 1 - Math.abs(petal) * 0.9 * fold * t;
    const scallop = t > 0.75 ? ((1 + Math.cos(a * folds * 2)) * 0.5) * torn * ((t - 0.75) / 0.25) : 0;
    return [
      side * Math.sin(a) ** 0.95 * (waist.w + (wide - waist.w) * grow) * r,
      top - t * long + scallop,
      Math.cos(a) * (waist.h + (deep - waist.h) * grow) * r,
    ];
  };
  k.soft((x, y) => Math.min(1, Math.abs(x) / (waist.w * 0.8)) * Math.min(1, Math.max(0, (top - y) / long)) * 0.85, () => {
    const tStops = [1, 0.97, 0.94, 0.88, 0.8, 0.72, 0.64, 0.55, 0.45, 0.35, 0.25, 0.14, 0.06, 0];
    const rows = tStops.map((t) => Array.from({ length: n + 1 }, (_, i) => at(t, i)));
    k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0), byCell(n, (j) => (j <= 1 ? border : main)));
  });
}

function buildWeapon(k: Kit): void {
  k.group({ rx: 0.25, rz: 0.22 }, () => {
    k.add(sweep(smooth([
      { at: [0, -0.07, 0], w: 0.0062 },
      { at: [0, 0.05, 0], w: 0.0074 },
      { at: [0, 0.17, 0], w: 0.0086 },
    ], 16), { sides: 36, ends: [0.004, 0] }), 0xf3ead2);
    k.add(sweep(Array.from({ length: 64 }, (_, i) => {
      const t = i / 63;
      const a = t * Math.PI * 6;
      const r = 0.0068 + t * 0.0022;
      return { at: [Math.cos(a) * r, -0.05 + t * 0.2, Math.sin(a) * r] as V3, w: 0.0018 };
    }), { sides: 14, ends: [0.001, 0.001] }), GOLD, { shine: 0.88 });

    k.add(lathe([[0.009, -0.082], [0.015, -0.072], [0.009, -0.06]], 36), GOLD, { shine: 0.88 });
    k.add(lathe([[0.01, 0.15], [0.018, 0.165], [0.01, 0.178]], 36), GOLD, { shine: 0.88 });
    k.add(new TorusGeometry(0.05, 0.0056, 22, 80, 4.6), GOLD, { y: 0.228, rz: HALF - 0.73, shine: 0.88 });
    for (const endA of [HALF - 0.73, HALF - 0.73 + 4.6]) {
      k.add(new SphereGeometry(0.0065, 14, 10), GOLD, {
        x: Math.cos(endA) * 0.05,
        y: 0.228 + Math.sin(endA) * 0.05,
        shine: 0.88,
      });
    }

    k.part("spark", [0, 0.228, 0], () => {
      k.add(plate(STAR, 0.016, 0.006), 0xdf9dff, { y: 0.228, glow: true });
      k.add(new SphereGeometry(0.0145, 32, 24), 0xfbeaff, { y: 0.228, glow: true });
      for (const [sx, sy, sz] of [
        [-0.032, 0.26, 0.008],
        [0.032, 0.256, -0.008],
        [0.028, 0.198, 0.012],
        [-0.026, 0.205, -0.01],
        [0.0, 0.272, 0.014],
      ] as const) {
        k.add(shape.gem(0.006), 0xfbeaff, { x: sx, y: sy, z: sz, glow: true });
      }
    });
  });
}

function buildEcho(k: Kit): void {
  // Smooth upper illusion twin dissolving below the hips into 32 spiraling mist-ribbons.
  k.add(sweep(smooth([
    { at: [0, 0.2, 0], w: 0.084, h: 0.072 },
    { at: [0, 0.27, 0], w: 0.07, h: 0.06 },
    { at: [0, 0.325, 0], w: 0.055, h: 0.046 },
    { at: [0, 0.395, 0.003], w: 0.078, h: 0.062 },
    { at: [0, 0.445, 0], w: 0.086, h: 0.046 },
    { at: [0, 0.475, 0], w: 0.031 },
    { at: [0, 0.52, 0], w: 0.028 },
  ], 36), { sides: 56, ends: ["open", "open"] }), ECHO);

  // Delicate pale-lilac illusory sash & collar drape.
  band(k, 0.325, [0.058, 0.05], 0.012, ECHO_DIM, 0, 48);

  const ribbonT = Array.from({ length: 15 }, (_, idx) => 1 - idx / 14);
  for (const [n, top, wide, far, low, turn, c] of [
    [20, 0.235, 0.02, 0.16, 0.03, 0, ECHO],
    [14, 0.3, 0.018, 0.13, 0.12, 0.35, ECHO_DIM],
  ] as const) {
    for (let i = 0; i < n; i++) {
      const a = ((i + turn) / n) * Math.PI * 2;
      const end = low + (i % 2) * 0.042;
      const at = (t: number, e: number): V3 => {
        const r = 0.072 + (far - 0.072) * t ** 0.8;
        const b = a + (e * wide * (1 - t ** 2 * 0.86)) / r + Math.sin(t * Math.PI) * 0.2 + t * 0.15;
        return [Math.sin(b) * r, top - (top - end) * t, Math.cos(b) * r * 0.88];
      };
      k.add(sheet(ribbonT.map((t) => [at(t, -1), at(t, -0.5), at(t, 0), at(t, 0.5), at(t, 1)]), 0.004), c);
    }
  }

  k.group({ y: 0.566, z: 0.012, s: 1.1 }, () => {
    k.add(sweep(smooth([
      { at: [0, -0.08, 0.014], w: 0.02 },
      { at: [0, -0.05, 0.008], w: 0.05 },
      { at: [0, 0.015, 0], w: 0.066 },
      { at: [0, 0.05, 0], w: 0.054 },
    ], 28), { sides: 48, ends: [0.006, 0.016] }), ECHO);
    k.add(sweep(smooth([
      { at: [0, -0.05, -0.034], w: 0.054, h: 0.034 },
      { at: [0, 0.03, -0.01], w: 0.076, h: 0.067 },
      { at: [0, 0.064, -0.006], w: 0.062, h: 0.063 },
      { at: [0, 0.087, -0.008], w: 0.032, h: 0.036 },
    ], 28), { sides: 48, ends: [0.004, 0.006] }), ECHO_DIM);
    // Twin curved back hair strands + front side-locks + pointed ears + violet eyes.
    both((s) => {
      combedLock(k, [[s * 0.02, 0.02, -0.066], [s * 0.03, -0.1, -0.088], [s * 0.02, -0.2, -0.098], [s * 0.028, -0.32, -0.116]], 0.028, ECHO_DIM, { flat: 0.55, sides: 24, steps: 36 });
      combedLock(k, [[s * 0.006, 0.08, 0.034], [s * 0.062, 0.03, 0.044], [s * 0.071, -0.05, 0.032], [s * 0.076, -0.17, 0.044]], 0.022, ECHO_DIM, { sides: 22, steps: 32, root: 0.7 });
      k.add(point([s * 0.058, -0.012, 0], [s * 0.1, 0.022, -0.018], [s * 0.138, 0.06, -0.05], 0.019, { flat: 0.42, sides: 20 }), ECHO);
      k.add(new SphereGeometry(0.0105, 20, 14), VIOLET, { x: s * 0.027, y: -0.002, z: 0.0585, s: [1, 1.2, 0.5] });
    });
  });

  // Mirror-image arms with articulated 5-fingered casting hands & crescent star-wand.
  k.add(sweep(smooth([
    { at: [0.084, 0.445, 0], w: 0.024 },
    { at: [0.15, 0.39, 0.012], w: 0.02 },
    { at: [0.19, 0.46, 0.07], w: 0.016 },
  ], 28), { sides: 34, ends: [0.01, 0.012] }), ECHO);
  k.add(sweep(smooth([
    { at: [-0.084, 0.445, 0], w: 0.024 },
    { at: [-0.13, 0.36, 0], w: 0.019 },
    { at: [-0.16, 0.36, 0.07], w: 0.015 },
  ], 28), { sides: 34, ends: [0.01, 0.012] }), ECHO);
  for (let i = -2; i <= 2; i++) {
    k.add(sweep(smooth([
      { at: [-0.16, 0.36 + i * 0.005, 0.07], w: 0.0038 },
      { at: [-0.172, 0.362 + i * 0.007, 0.092], w: 0.0024 },
    ], 6), { sides: 12, ends: ["open", 0.001] }), ECHO);
  }
  k.group({ x: 0.19, y: 0.46, z: 0.07, rx: 0.2, rz: -0.15 }, () => {
    k.add(sweep([{ at: [0, -0.06, 0], w: 0.006 }, { at: [0, 0.14, 0], w: 0.008 }], { sides: 24, ends: [0.003, 0] }), ECHO_DIM);
    k.add(new TorusGeometry(0.042, 0.0042, 16, 52, 4.4), ECHO_DIM, { y: 0.18, rz: HALF - 0.65 });
    k.add(plate(STAR, 0.014, 0.005), 0xf0dcff, { y: 0.18, glow: true });
  });
}

function buildCelestia(k: Kit, banner: number): void {
  const reach = M.upper + M.fore;
  const twist = STANCE.twist;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -twist);
  const hintL = turned(STANCE.elbowL, -twist);

  both((side) => {
    const hip: V3 = [side * M.hip.x, M.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * M.hip.x * 1.35, M.hip.y - (M.thigh + M.shin) * 0.985, forward], M.thigh, M.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      buildVeilSkirtTier(k, side, { main: WHITE, border: LILAC, wide: 0.15, deep: 0.14, folds: 9, fold: 0.06, bell: 1.0 });
      buildVeilSkirtTier(k, side, { main: LILAC, border: VIOLET, wide: 0.138, deep: 0.13, hem: 0.095, folds: 8, fold: 0.065, torn: -0.026, bell: 0.92 });
      buildVeilSkirtTier(k, side, { main: shade(banner, 1.1), border: GOLD, wide: 0.122, deep: 0.116, hem: 0.186, folds: 7, fold: 0.065, torn: -0.026, bell: 0.65 });
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, end, mid));
    });
  });

  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, banner)));
    k.group({ ry: twist }, () => {
      k.group({ ry: -twist }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k, banner)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: () => void): void => {
        const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, 0];
        const { mid, end } = elbow(shoulder, hand, M.upper, M.fore, hint);
        const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * M.arm });
        const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * M.arm });
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);
        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              k.add(sweep(smooth([
                up(-0.16, 0.029),
                up(0.2, 0.0385),
                up(0.86, 0.03),
                down(0.15, 0.0305),
                down(0.42, 0.0315),
                down(0.82, 0.024),
              ], 42), { sides: 52, ends: [0.014 * M.arm, "open"] }), SKIN);
            });
            buildHandAndVeil(k, end, mid);
            hold();
          });
        });
      };

      buildArm(-1, hands.R, hintR, () => {
        k.part("weapon", hands.R, () => k.group({ x: hands.R[0], y: hands.R[1], z: hands.R[2], ry: -twist, s: M.unit }, () => buildWeapon(k)));
      });
      buildArm(1, hands.L, hintL, () => {});
    });
  });

  k.part("x1", [0.2, 0, -0.16], () => k.group({ x: 0.2, z: -0.16, ry: 0.1, s: 0.98 }, () => buildEcho(k)));
}

export const celestia: Finished = {
  gait: ordinary.gait,
  build: (k, banner) => buildCelestia(k, banner),
};
