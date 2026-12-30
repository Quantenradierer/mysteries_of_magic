// High-detail Shade, the rogue captain (docs/art/high-detail.md): sculpted face with stitched eyepatch,
// curled moustache, combed pointed beard and braided ponytail; tricorne hat with corded gold brim, corner clasps and
// lush barbed plumes; tailored wine-red coat with folded lapels, embroidered frog-braid, pleated waistcoat, ruffled lace
// cravat, fringed gold epaulettes, jointed back spider emblem, hanging fringed owner-colour sash, belt scabbard,
// cuffs with lace, cuffed buckled boots with spurs, articulated hands and dual ornate basket-hilted sabres.
import { BufferAttribute, SphereGeometry, TorusGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, rosy } from "../body";
import type { Finished } from "../finished";
import { byCell, combed } from "../hero-form";
import { along, HALF, strand, trunkOf } from "../heroes-16";
import { tone } from "../pelt";
import { both, CREAM, DARK_LEATHER, GOLD, LEATHER, type Measures, shade as shadeColor } from "../soldier";
import { shade as ordinary } from "../shade";

const SKIN = 0xd9a279;
const HAIR = 0x523e38;
const COAT = 0x8a2f49;
const COAT_DARK = shadeColor(COAT, 0.7);
const HAT = 0x4a3a44;
const LEGS = 0x6c6470;
const BOOTS = 0x7a4e30;
const VEST = 0x5e2436;
const BLADE = 0xd2dbe4;
const FULLER = 0x85909d;
const PATCH = 0x262122;

const M: Measures = {
  unit: 1.18,
  hip: { x: 0.053, y: 0.25 },
  thigh: 0.108,
  shin: 0.1,
  shoulder: { x: 0.118, y: 0.442 },
  upper: 0.104,
  fore: 0.1,
  head: { y: 0.565, z: 0.016, r: 0.08 },
  chest: { y: 0.39, w: 0.104, h: 0.076 },
  waist: { y: 0.302, w: 0.08, h: 0.063 },
  arm: 1.16,
  leg: 1.12,
};

const STANCE = {
  twist: -0.18,
  handR: [-0.6, -0.42, 0.42] as V3,
  handL: [0.55, -0.2, 0.58] as V3,
  elbowR: [-1, -0.7, -0.5] as V3,
  elbowL: [1, -0.8, -0.3] as V3,
};

const FEET = {
  L: { x: 0.095, z: 0.07, knee: [0.3, 0, 1] as V3 },
  R: { x: -0.095, z: -0.045, knee: [-0.6, 0, 1] as V3 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

/** A full curved feather plume with central quill shaft and notched barbed vanes. */
function feather(k: Kit, spine: readonly V3[], wide: number, colour: number): void {
  const n = 22;
  const pts = smooth(spine.map((at) => ({ at, w: wide })), n);
  const rows: V3[][] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const cur = pts[i]!.at;
    const next = pts[Math.min(n - 1, i + 1)]!.at;
    const prev = pts[Math.max(0, i - 1)]!.at;
    const dir = [next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]];
    let sx = dir[2] * 0.5 - dir[1] * 0.72;
    let sy = dir[0] * 0.72 - dir[2] * 0.22;
    let sz = dir[1] * 0.22 - dir[0] * 0.5;
    const len = Math.hypot(sx, sy, sz) || 1;
    sx /= len;
    sy /= len;
    sz /= len;
    // Barbed notches along the feather edges.
    const notch = i > 3 && i < n - 3 && (i % 4 === 0 ? 0.62 : i % 4 === 2 ? 0.84 : 1);
    const env = Math.sin(Math.pow(t, 0.65) * Math.PI) * (0.45 + 0.55 * (1 - t * 0.3));
    const w = wide * env * (notch || 1);
    const curl = w * 0.28;
    rows.push([
      [cur[0] - sx * w, cur[1] - sy * w - curl, cur[2] - sz * w],
      [cur[0] - sx * w * 0.45, cur[1] - sy * w * 0.45 - curl * 0.35, cur[2] - sz * w * 0.45],
      [cur[0], cur[1] + curl * 0.45, cur[2]],
      [cur[0] + sx * w * 0.45, cur[1] + sy * w * 0.45 - curl * 0.35, cur[2] + sz * w * 0.45],
      [cur[0] + sx * w, cur[1] + sy * w - curl, cur[2] + sz * w],
    ]);
  }
  const base = shadeColor(colour, 0.86);
  const tip = shadeColor(colour, 1.18);
  k.add(sheet(rows, 0.0025), (_x, y, z) => {
    const t = Math.min(1, Math.max(0, (y - 0.04) * 3.8 + (-z * 1.8)));
    return tone(base, tip, t * 0.72);
  }, { thin: 0.45 });
  k.add(sweep(pts.slice(0, 15).map((r, i) => ({ at: r.at, w: 0.003 * (1 - i / 16) })), { sides: 6, ends: [0.002, 0.001], side: [0, 1, 0] }), CREAM);
}

function buildHead(k: Kit): void {
  inHead(k, M, () => {
    // Smooth sculpted cranium and jaw.
    k.add(sweep(smooth([
      { at: [0, -0.084, 0.018], w: 0.024, h: 0.022 },
      { at: [0, -0.064, 0.01], w: 0.047, h: 0.046 },
      { at: [0, -0.024, 0.004], w: 0.0635, h: 0.0645 },
      { at: [0, 0.024, 0], w: 0.067, h: 0.067 },
      { at: [0, 0.058, -0.004], w: 0.052, h: 0.054 },
    ], 12), { sides: 24, ends: [0.005, 0.014] }), rosy(SKIN));
    k.add(sweep([
      { at: [0, -0.135, -0.012], w: 0.039, h: 0.037 },
      { at: [0, -0.09, -0.008], w: 0.034, h: 0.033 },
      { at: [0, -0.05, -0.004], w: 0.032, h: 0.032 },
    ], { sides: 16, ends: ["open", "open"] }), shadeColor(SKIN, 0.88));

    // Nose with bridge, tip and nostrils.
    k.add(sweep(smooth([
      { at: [0, 0.015, 0.062], w: 0.0065, h: 0.006 },
      { at: [0, -0.008, 0.072], w: 0.0085, h: 0.0095 },
      { at: [0, -0.022, 0.077], w: 0.0115, h: 0.011 },
      { at: [0, -0.029, 0.067], w: 0.009, h: 0.0065 },
    ], 8), { sides: 10, ends: ["open", 0.003] }), shadeColor(SKIN, 0.96));
    both((s) => k.add(new SphereGeometry(0.0055, 7, 5), shadeColor(SKIN, 0.92), { x: s * 0.0095, y: -0.0235, z: 0.067 }));

    // Lips beneath moustache.
    k.add(sweep([
      { at: [-0.018, -0.044, 0.054], w: 0.0025 },
      { at: [0, -0.046, 0.061], w: 0.0052, h: 0.004 },
      { at: [0.018, -0.044, 0.054], w: 0.0025 },
    ], { sides: 7, ends: [0.001, 0.001], side: [0, 1, 0] }), shadeColor(SKIN, 0.68));

    // Right eye: sclera, iris, pupil, specular spark, upper lid.
    k.group({ x: -0.0275, y: 0.001, z: 0.0595, ry: -0.3 }, () => {
      k.add(new SphereGeometry(0.0128, 12, 8), 0xf6f1e6, { s: [1.05, 1, 0.55] });
      k.add(new SphereGeometry(0.0088, 10, 7), 0x3b261c, { z: 0.004, s: [0.92, 1.08, 0.5] });
      k.add(new SphereGeometry(0.0056, 8, 5), 0x140e0c, { z: 0.006, s: [0.9, 1.08, 0.45] });
      k.add(shape.gem(0.0032), 0xffffff, { x: -0.003, y: 0.0035, z: 0.0082 });
    });
    both((s) => k.add(sweep(smooth([
      { at: [s * 0.009, 0.021, 0.067], w: 0.005, h: 0.0045 },
      { at: [s * 0.029, 0.027, 0.064], w: 0.0062, h: 0.005 },
      { at: [s * 0.05, 0.025, 0.049], w: 0.0035, h: 0.0035 },
    ], 7), { sides: 7, ends: [0.002, 0.002], side: [0, 1, 0] }), HAIR));

    // Right ear + gold hoop earring.
    k.add(new SphereGeometry(0.016, 9, 7), shadeColor(SKIN, 0.94), { x: -0.067, y: -0.008, z: -0.004, s: [0.48, 1.12, 0.78] });
    k.add(new TorusGeometry(0.011, 0.0032, 6, 16), GOLD, { x: -0.071, y: -0.032, z: 0, ry: HALF, shine: 0.85 });

    // Contoured stitched leather eyepatch over left eye + strap with gold temple stud.
    k.add(new SphereGeometry(0.0225, 12, 9), (x, y) => (Math.hypot(x, y) > 0.017 ? shadeColor(PATCH, 1.45) : PATCH), { x: 0.028, y: 0.001, z: 0.057, s: [1.02, 1.04, 0.56], shine: 0.25 });
    k.add(sweep(smooth([
      { at: [-0.065, 0.036, 0.026], w: 0.0055, h: 0.0028 },
      { at: [-0.02, 0.027, 0.067], w: 0.0055, h: 0.0028 },
      { at: [0.028, 0.013, 0.068], w: 0.0058, h: 0.003 },
      { at: [0.066, -0.012, 0.024], w: 0.0055, h: 0.0028 },
      { at: [0.07, -0.02, -0.01], w: 0.0052, h: 0.0028 },
    ], 13), { sides: 7, ends: [0.002, 0.002], side: [0, 1, 0] }), PATCH);
    k.add(shape.gem(0.0045), GOLD, { x: 0.044, y: 0.006, z: 0.058, shine: 0.85 });
    k.add(shape.box(0.005, 0.009, 0.009), GOLD, { x: -0.056, y: 0.033, z: 0.038, ry: -0.6, shine: 0.85 });

    // Curled moustache + combed pointed beard.
    both((s) => strand(k, [
      [s * 0.002, -0.034, 0.071],
      [s * 0.018, -0.039, 0.068],
      [s * 0.034, -0.042, 0.061],
      [s * 0.048, -0.033, 0.056],
      [s * 0.06, -0.015, 0.054],
    ], 0.0085, (x) => (Math.abs(x) > 0.042 ? shadeColor(HAIR, 1.2) : HAIR), { flat: 0.8, sides: 9, side: [0, 1, 0], root: 0.72 }));
    k.add(combed(sweep(smooth([
      { at: [0, -0.12, 0.05], w: 0.003, h: 0.003 },
      { at: [0, -0.085, 0.051], w: 0.017, h: 0.013 },
      { at: [0, -0.058, 0.056], w: 0.015, h: 0.011 },
    ], 7), { sides: 16, ends: [0.002, 0.004] }), 16, 7, 0.14), byCell(16, (_j, i) => (i % 4 < 2 ? HAIR : shadeColor(HAIR, 1.22))));

    // Full combed hair + braided ponytail bound with gold clasp and gem.
    k.add(combed(sweep(smooth([
      { at: [0, -0.072, -0.034], w: 0.056, h: 0.034 },
      { at: [0, -0.03, -0.024], w: 0.073, h: 0.052 },
      { at: [0, 0.03, -0.012], w: 0.076, h: 0.068 },
    ], 7), { sides: 24, ends: ["open", "open"] }), 24, 7, 0.13, -0.012), byCell(24, (_j, i) => (i % 4 < 2 ? HAIR : shadeColor(HAIR, 1.25))));
    both((s) => strand(k, [
      [s * 0.058, 0.01, 0.018],
      [s * 0.066, -0.038, 0.012],
      [s * 0.062, -0.084, 0.004],
    ], 0.014, shadeColor(HAIR, 1.16), { flat: 0.65, sides: 8, root: 0.85 }));
    // Braided tail segments.
    const braidPts: V3[] = [[0, -0.048, -0.062], [0.004, -0.082, -0.08], [0.006, -0.115, -0.089], [0.001, -0.145, -0.088], [-0.004, -0.172, -0.085]];
    const braidRings: Ring[] = smooth(braidPts.map((at, i) => ({ at, w: 0.022 * (1 - i * 0.16), h: 0.018 * (1 - i * 0.16) })), 11).map((r, i) => ({
      at: [r.at[0] + (i % 2 ? 0.003 : -0.003), r.at[1], r.at[2]],
      w: r.w * (i % 2 ? 1.08 : 0.82),
      h: r.h! * (i % 2 ? 1.08 : 0.82),
    }));
    k.add(sweep(braidRings, { sides: 10, ends: [0.004, 0.002] }), (_x, y) => (Math.round(y * 100) % 2 ? shadeColor(HAIR, 1.22) : HAIR));
    k.add(sweep([{ at: [0, -0.063, -0.072], w: 0.022 }, { at: [0.002, -0.082, -0.08], w: 0.022 }], { sides: 14, ends: [0.002, 0.002] }), GOLD, { shine: 0.85 });
    k.add(shape.gem(0.0065), COAT, { x: 0.001, y: -0.073, z: -0.097, shine: 0.7 });
  });
}

function buildHat(k: Kit, banner: number): void {
  inHead(k, M, () => k.group({ rx: -0.08, rz: -0.09, y: 0.008 }, () => {
    // High-resolution tricorne crown + dark leather hatband + small gold buckle.
    k.add(sweep(smooth([
      { at: [0, 0.025, -0.006], w: 0.077, h: 0.076 },
      { at: [0, 0.064, -0.008], w: 0.071, h: 0.07 },
      { at: [0, 0.098, -0.01], w: 0.046, h: 0.046 },
    ], 8), { sides: 30, ends: ["open", 0.012] }), HAT);
    k.add(lathe([[0.075, 0.028], [0.079, 0.036], [0.077, 0.046]], 30, { ends: ["open", "open"] }), GOLD, { z: -0.006, shine: 0.8 });

    // Upturned tricorne brim with deep folds and corded gold edge trim.
    const count = 60;
    const edge = (r: number, up: number): V3[] => Array.from({ length: count + 1 }, (_, i) => {
      const a = (i / count) * Math.PI * 2;
      const corner = (0.5 + 0.5 * Math.cos(3 * a)) ** 1.65;
      const far = 0.076 + (r - 0.076) * (0.42 + corner * 0.96);
      return [Math.sin(a) * far, 0.034 + up * (1 - corner * 0.72), Math.cos(a) * far - 0.006];
    });
    k.add(sheet([edge(0.076, 0), edge(0.094, 0.012), edge(0.114, 0.034), edge(0.132, 0.078)], 0.005), (_x, y) => (y > 0.08 ? shadeColor(HAT, 1.14) : HAT));
    k.add(sweep(edge(0.132, 0.08).map((at, i) => ({ at, w: 0.0052 * (i % 2 ? 1.12 : 0.9), h: 0.0058 })), { sides: 8, ends: ["open", "open"], side: [0, 0, 1] }), GOLD, { shine: 0.85 });

    // Three gold corner clasps pinning the upturned brim.
    for (let c = 0; c < 3; c++) {
      const a = (c * Math.PI * 2) / 3 + Math.PI / 3;
      k.add(shape.gem(0.007), GOLD, { x: Math.sin(a) * 0.082, y: 0.068, z: Math.cos(a) * 0.082 - 0.006, shine: 0.85 });
    }

    // Feather plumes pinned with a faceted gold rosette + banner gem.
    feather(k, [[0.066, 0.06, 0.012], [0.088, 0.145, -0.04], [0.098, 0.215, -0.11], [0.102, 0.165, -0.195]], 0.032, banner);
    feather(k, [[0.066, 0.06, 0.012], [0.108, 0.128, -0.032], [0.132, 0.178, -0.095], [0.14, 0.128, -0.155]], 0.027, banner);
    feather(k, [[0.066, 0.06, 0.012], [0.11, 0.104, -0.012], [0.144, 0.136, -0.052], [0.158, 0.096, -0.096]], 0.024, 0xe8b13c);
    feather(k, [[0.066, 0.06, 0.012], [0.058, 0.122, -0.046], [0.048, 0.165, -0.115], [0.04, 0.105, -0.175]], 0.022, CREAM);

    k.add(lathe([[0.019, -0.004], [0.021, 0.004], [0.012, 0.012], [0.004, 0.015]], 12), GOLD, { x: 0.073, y: 0.062, z: 0.02, ry: 1.1, shine: 0.85 });
    k.add(shape.gem(0.008), banner, { x: 0.084, y: 0.062, z: 0.025, shine: 0.7 });
  }));
}

function buildTrunk(k: Kit, banner: number): void {
  const { waist: w, chest: c, shoulder: s } = M;
  // Cream pleated shirt underneath + buttoned waistcoat vest inside the V-opening.
  trunkOf(k, [
    [w.y - 0.05, w.w * 1.05, w.h * 1.05],
    [w.y, w.w * 0.96, w.h * 0.98],
    [c.y, c.w * 0.92, c.h * 0.98, 0.004],
    [s.y + 0.008, c.w * 0.9, c.h * 0.8],
    [s.y + 0.04, 0.044, 0.042],
  ], (_x, y, z) => (z > 0.03 && y < c.y + 0.015 && y > w.y - 0.01 ? VEST : CREAM), { sides: 24, crisp: true });

  // Gold waistcoat buttons & pocket chain.
  for (let i = 0; i < 4; i++) {
    k.add(shape.gem(0.0052), GOLD, { y: w.y + 0.025 + i * 0.024, z: w.h * 1.02 + i * 0.004, shine: 0.85 });
  }
  k.add(sweep([
    { at: [0, w.y + 0.05, w.h * 1.04], w: 0.0022 },
    { at: [0.016, w.y + 0.038, w.h * 1.02], w: 0.0022 },
    { at: [0.03, w.y + 0.046, w.h * 0.98], w: 0.0022 },
  ], { sides: 5, ends: ["open", "open"] }), GOLD, { shine: 0.85 });

  // Wine-red coat body, open in front in a V.
  const at = (t: number, a: number): V3 => {
    const y = w.y - 0.004 + t * (s.y + 0.03 - w.y);
    const [rx, rz] = t < 0.62
      ? [w.w * 1.08 + (c.w * 1.06 - w.w * 1.08) * (t / 0.62), w.h * 1.12 + (c.h * 1.12 - w.h * 1.12) * (t / 0.62)]
      : [c.w * 1.06 - (t - 0.62) * c.w * 0.5, c.h * 1.12 - (t - 0.62) * c.h * 0.7];
    return [Math.sin(a) * rx, y, Math.cos(a) * rz + 0.003];
  };
  const open = (t: number): number => 0.16 + t * 0.42;
  k.add(sheet([0, 0.2, 0.42, 0.64, 0.84, 1].map((t) => Array.from({ length: 28 }, (_, i) => at(t, open(t) + ((Math.PI * 2 - open(t) * 2) * i) / 27))), 0.006), (_x, y) => (y > s.y ? shadeColor(COAT, 1.08) : COAT));

  // Folded lapels edged with gold braiding + embroidered frog-loops + gold coat buttons.
  both((e) => {
    const line = (o: number, out: number): V3[] => [0, 0.28, 0.58, 0.9].map((t) => {
      const [x, y, z] = at(t, open(t) + o * (0.5 + t));
      return [e * x, y, z + out];
    });
    const lap = (a: number, b: number, out: number, c0: number, shine = 0): void => {
      const rows = [line(a, out), line(b, out)];
      k.add(sheet(e > 0 ? rows : rows.reverse(), 0.004), c0, { shine });
    };
    lap(-0.04, 0.26, 0.009, COAT_DARK);
    lap(-0.08, -0.02, 0.0115, GOLD, 0.75);
    for (const t of [0.1, 0.28, 0.46, 0.64]) {
      const [x, y, z] = at(t, open(t) + 0.2 + t * 0.2);
      k.add(new SphereGeometry(0.0068, 8, 6), GOLD, { x: e * x, y, z: z + 0.014, shine: 0.85 });
      k.add(shape.box(0.015, 0.004, 0.005), GOLD, { x: e * (x - 0.007), y, z: z + 0.012, ry: -e * 0.35, shine: 0.75 });
    }
  });

  // High flared coat collar with darker lining and gold piping edge.
  k.add(sheet([0, 0.5, 1].map((t) => Array.from({ length: 23 }, (_, i): V3 => {
    const a = 0.72 + ((Math.PI * 2 - 1.44) * i) / 22;
    const r = 0.056 + t * 0.024;
    return [Math.sin(a) * r, s.y + 0.018 + t * 0.054 - Math.max(0, Math.cos(a)) * t * 0.02, Math.cos(a) * (r - 0.004)];
  })), 0.006), (_x, y) => (y > s.y + 0.064 ? GOLD : COAT), { crisp: true });

  // Knotted lace cravat at the throat + ruffled jabot fall + gold collar pin.
  k.add(sweep(smooth([
    { at: [0, s.y + 0.036, 0.042], w: 0.022, h: 0.013 },
    { at: [0, s.y + 0.012, 0.066], w: 0.016, h: 0.011 },
    { at: [0, s.y - 0.034, 0.077], w: 0.028, h: 0.008 },
  ], 7), { sides: 12, ends: [0.004, 0.002] }), CREAM);
  k.add(shape.gem(0.009), GOLD, { y: s.y + 0.012, z: 0.077, shine: 0.85 });

  // Draped owner-colour sash with sculpted cloth folds, knot, two gold-fringed hanging ends, and studded belt + buckle.
  const sashTurn = -STANCE.twist * 0.3;
  k.group({ ry: sashTurn }, () => {
    const sashRows = [-0.034, -0.014, 0.004, 0.022, 0.038].map((dy, r) =>
      Array.from({ length: 33 }, (_, i): V3 => {
        const a = (i / 32) * Math.PI * 2;
        const ripple = 1 + Math.sin(a * 6 + r * 1.3) * 0.028;
        return [Math.sin(a) * w.w * 1.19 * ripple, w.y + 0.004 + dy, Math.cos(a) * w.h * 1.24 * ripple];
      }),
    );
    k.add(sheet(sashRows, 0.004), (_x, y) => (y < w.y - 0.026 || y > w.y + 0.036 ? shadeColor(banner, 0.86) : banner));

    for (const [x, l] of [[0.052, 0.175], [0.026, 0.135]] as const) {
      k.add(sheet([0, 0.32, 0.68, 0.88, 1].map((t): V3[] => [-0.019, -0.009, 0, 0.009, 0.019].map((o): V3 => [
        x + o * (1 + t * 0.5) + t * 0.012,
        w.y - 0.01 - t * l - (o < 0 ? t * 0.014 : 0),
        w.h * 1.26 + t * 0.045 + (Math.abs(o) < 0.005 ? 0.005 : -0.002),
      ])), 0.006), (_x, y) => (y < w.y - 0.01 - l * 0.86 ? GOLD : banner), { crisp: true });
      // Fine gold bullion fringe along the sash hem.
      for (let f = -3; f <= 3; f++) {
        k.add(sweep([
          { at: [x + 0.012 + f * 0.0072, w.y - 0.01 - l, w.h * 1.26 + 0.045], w: 0.0024 },
          { at: [x + 0.012 + f * 0.0074, w.y - 0.022 - l, w.h * 1.26 + 0.048], w: 0.0014 },
        ], { sides: 5, ends: ["open", 0.001] }), GOLD, { shine: 0.8 });
      }
    }
    k.add(new SphereGeometry(0.0195, 12, 8), shadeColor(banner, 0.85), { x: 0.04, y: w.y - 0.002, z: w.h * 1.26, s: [1.18, 1, 0.75] });

    // Leather sword-belt with brass studs and open-frame gold buckle.
    k.add(lathe([[0.98, -0.011], [1.05, -0.008], [1.05, 0.008], [0.98, 0.011]], 28, { square: 2.3, ends: ["open", "open"] }), DARK_LEATHER, { y: w.y - 0.018, s: [w.w * 1.25, 1, w.h * 1.29] });
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) / 16) * Math.PI * 2;
      if (Math.cos(a) > 0.82 && Math.abs(Math.sin(a)) < 0.35) continue;
      k.add(shape.gem(0.0042), GOLD, { x: Math.sin(a) * w.w * 1.32, y: w.y - 0.018, z: Math.cos(a) * w.h * 1.36, shine: 0.85 });
    }
    const bz = w.h * 1.35;
    for (const [bw, bh, bx, by] of [[0.032, 0.006, 0, 0.013], [0.032, 0.006, 0, -0.013], [0.006, 0.026, 0.013, 0], [0.006, 0.026, -0.013, 0], [0.016, 0.004, 0.005, 0]] as const) {
      k.add(shape.box(bw, bh, 0.008), GOLD, { x: bx - 0.004, y: w.y - 0.018 + by, z: bz, shine: 0.85 });
    }

    // Golden spider emblem sculpted on the back of the coat: segmented body, ruby jewel, pedipalps, 8 jointed legs.
    const z = -c.h * 1.13 - 0.006;
    k.add(new SphereGeometry(0.021, 14, 9), GOLD, { y: c.y - 0.014, z, s: [0.92, 1.28, 0.44], shine: 0.88 });
    k.add(new SphereGeometry(0.0125, 10, 8), GOLD, { y: c.y + 0.02, z, s: [1, 1, 0.48], shine: 0.88 });
    k.add(shape.gem(0.0072), COAT, { y: c.y - 0.014, z: z - 0.0075, s: [0.72, 1.15, 0.5], shine: 0.75 });
    both((e) => {
      // Tiny front fangs/palps.
      k.add(shape.cone(0.0035, 0.012, 5), GOLD, { x: e * 0.006, y: c.y + 0.034, z: z - 0.002, rz: -e * 0.2, shine: 0.85 });
      for (const [y1, y2] of [[0.044, 0.025], [0.02, 0.006], [-0.006, -0.03], [-0.028, -0.064]] as const) {
        k.add(sweep([
          { at: [e * 0.008, c.y + 0.004 + y1 * 0.25, z], w: 0.0044 },
          { at: [e * 0.034, c.y + 0.004 + y1, z + 0.001], w: 0.0042 },
          { at: [e * 0.055, c.y + 0.004 + y2, z + 0.015], w: 0.0018 },
        ], { sides: 7, ends: ["open", 0.001], side: [0, 1, 0] }), GOLD, { shine: 0.88 });
        k.add(shape.gem(0.0032), GOLD, { x: e * 0.034, y: c.y + 0.004 + y1, z: z + 0.001, shine: 0.88 });
      }
    });
  });

  // Gold-fringed shoulder epaulettes with dome studs.
  both((e) => k.group({ x: e * s.x * 1.02, y: s.y + 0.022, rz: -e * 0.32 }, () => {
    k.add(sweep([
      { at: [0, -0.002, 0], w: 0.048, h: 0.046 },
      { at: [0, 0.006, 0], w: 0.051, h: 0.049 },
      { at: [0, 0.016, 0], w: 0.044, h: 0.042 },
    ], { sides: 22, ends: [0, 0.004] }), GOLD, { shine: 0.88 });
    for (let i = 0; i < 13; i++) {
      const a = e * (0.05 + i * 0.26);
      k.add(sweep([
        { at: [Math.sin(a) * 0.046, 0, Math.cos(a) * 0.045], w: 0.0046 },
        { at: [Math.sin(a) * 0.048, -0.028, Math.cos(a) * 0.047], w: 0.0026 },
      ], { sides: 5, ends: ["open", 0.002] }), shadeColor(GOLD, i % 2 ? 0.9 : 1.08), { shine: 0.82 });
    }
  }));
}

function buildHandAndCuff(k: Kit, at: V3, from: V3): void {
  const on = along(at, from);
  // Broad turned-back coat cuffs with gold braid + three cuff buttons + layered cream lace ruffles.
  k.add(sweep([
    { at: on(0.75), w: 0.044 },
    { at: on(0.7), w: 0.05 },
    { at: on(0.36), w: 0.045 },
    { at: on(0.33), w: 0.034 },
  ], { sides: 18, ends: ["open", "open"] }), COAT_DARK);
  k.add(sweep([{ at: on(0.74), w: 0.051 }, { at: on(0.66), w: 0.053 }], { sides: 18, ends: ["open", "open"] }), GOLD, { shine: 0.8 });
  for (const t of [0.43, 0.54, 0.65]) {
    const p = on(t);
    k.add(shape.gem(0.0055), GOLD, { x: p[0] + Math.sign(at[0]) * 0.045, y: p[1], z: p[2], shine: 0.85 });
  }
  k.add(sweep([{ at: on(0.42), w: 0.028 }, { at: on(0.28), w: 0.036 }, { at: on(0.18), w: 0.041 }], { sides: 16, ends: ["open", -0.01] }), CREAM);

  // Articulated 5-fingered hand.
  const size = 0.034;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.84, 10, 8), 0x8a5c3c, { x: c * 0.3, z: d * 0.3, s: [1, 1.08, 1] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const pts = [0, 0.25, 0.55, 0.82, 1].map((t): Ring => {
        const e = wrist + a + (b - a) * t;
        const knuckle = t > 0.15 && t < 0.7 ? 1.12 : 1;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.16) * knuckle };
      });
      k.add(sweep(pts, { sides: 7, ends: ["open", w * 0.45], side: [0, 1, 0] }), shadeColor(0x8a5c3c, 1.06));
    };
    [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.7, 3.9 - Math.abs(i - 1.5) * 0.14, 0.86, 0.23));
    finger(0.54, -0.35, -2.05, 0.9, 0.24, 0.15);
  });
}

function buildSabre(k: Kit, s: 1 | -1): void {
  k.group({ rx: 0.35, rz: s * 0.1, ry: s * 0.5 }, () => {
    const at = (t: number): V3 => [0, 0.03 + t * 0.405, -0.075 * t * t + 0.028 * t];
    const bladeRings: Ring[] = [0, 0.16, 0.36, 0.58, 0.78, 0.9, 1].map((t) => ({
      at: at(t),
      w: t === 1 ? 0.002 : 0.0068 * (1 - t * 0.25),
      h: t === 1 ? 0.002 : 0.0185 - t * 0.004,
    }));
    const blade = sweep(bladeRings, { sides: 8, ends: ["open", 0.002] });
    const bp = blade.getAttribute("position") as BufferAttribute;
    for (let j = 1; j < bladeRings.length - 2; j++) {
      for (const idx of [0, 4]) {
        const kIdx = j * 8 + idx;
        bp.setX(kIdx, bp.getX(kIdx) * 0.55);
      }
    }
    blade.computeVertexNormals();
    k.add(blade, (_x, y, z) => (Math.abs(z) < 0.006 && y > 0.07 && y < 0.32 ? FULLER : BLADE), { facet: true, shine: 0.95 });

    k.add(lathe(Array.from({ length: 11 }, (_, i) => [i % 2 ? 0.0135 : 0.011, -0.044 + i * 0.0074] as const), 12), (_x, y) => (Math.round((y + 0.044) / 0.0074) % 2 ? DARK_LEATHER : LEATHER));
    k.add(lathe([[0.036, 0.018], [0.037, 0.028], [0.016, 0.036]], 18, { ends: [0, 0] }), GOLD, { shine: 0.88 });
    for (const sideX of [0, 0.022, -0.022]) {
      const w = sideX === 0 ? 0.0072 : 0.0046;
      k.add(sweep(smooth([
        { at: [sideX * 0.4, 0.024, 0.031], w, h: 0.004 },
        { at: [sideX * 1.15, 0, 0.047], w, h: 0.004 },
        { at: [sideX * 0.9, -0.03, 0.036], w, h: 0.004 },
        { at: [0, -0.05, 0.006], w: 0.006, h: 0.004 },
      ], 9), { sides: 8, ends: [0.002, 0.003], side: [1, 0, 0] }), GOLD, { shine: 0.88 });
    }
    // Cross-bars & fluted pommel with ruby jewel.
    k.add(new TorusGeometry(0.022, 0.0032, 6, 14), GOLD, { y: -0.006, z: 0.038, rx: 0.2, shine: 0.88 });
    k.add(new SphereGeometry(0.0165, 12, 9), GOLD, { y: -0.053, shine: 0.88 });
    k.add(shape.gem(0.0072), COAT, { y: -0.069, shine: 0.8 });
  });
}

function buildFoot(k: Kit, ankle: V3, knee: V3): void {
  const at = (t: number, back = 0): V3 => [
    ankle[0] + (knee[0] - ankle[0]) * t,
    ankle[1] + (knee[1] - ankle[1]) * t,
    ankle[2] + (knee[2] - ankle[2]) * t - back,
  ];
  const w = 0.027 * M.leg;
  k.add(sweep(smooth([
    { at: at(-0.15), w: w * 0.95 },
    { at: at(0.02), w: w * 1.06 },
    { at: at(0.12), w: w * 0.96 },
    { at: at(0.24), w: w * 1.09 },
    { at: at(0.55, 0.005), w: w * 1.32 },
    { at: at(0.82), w: w * 1.34 },
  ], 11), { sides: 20, ends: ["open", 0] }), BOOTS);
  // Turned-down cuffed boot top with gold stitching trim + ankle strap + buckle + heel spur.
  k.add(sweep([
    { at: at(0.62), w: w * 1.46 },
    { at: at(0.75), w: w * 1.62 },
    { at: at(0.82), w: w * 1.66 },
    { at: at(0.8), w: w * 1.4 },
  ], { sides: 20, ends: ["open", "open"] }), (_x, y) => (y < at(0.66)[1] ? shadeColor(LEATHER, 0.95) : shadeColor(LEATHER, 1.25)));
  const strap = at(0.17);
  k.add(sweep([{ at: at(0.14), w: w * 1.08 }, { at: at(0.2), w: w * 1.08 }], { sides: 14, ends: ["open", "open"] }), DARK_LEATHER);
  k.add(shape.box(0.015, 0.015, 0.007), GOLD, { x: strap[0], y: strap[1], z: strap[2] + w * 1.09, shine: 0.85 });

  k.group({ x: ankle[0], y: 0, z: ankle[2], ry: Math.sign(ankle[0]) * 0.26, s: M.unit }, () => {
    const shoe = smooth([
      { at: [0, 0.022, -0.034], w: 0.022, h: 0.021 },
      { at: [0, 0.028, 0.004], w: 0.029, h: 0.028 },
      { at: [0, 0.019, 0.044], w: 0.028, h: 0.019 },
      { at: [0, 0.013, 0.068], w: 0.015, h: 0.011 },
    ], 7);
    k.add(sweep(shoe, { sides: 16, ends: [0.008, 0.008], square: 2.6 }), shadeColor(BOOTS, 0.88));
    k.add(sweep(shoe.map((r) => ({ at: [0, 0.005, r.at[2] * 1.03] as V3, w: r.w * 1.08, h: 0.0045 })), { sides: 8, ends: [0.006, 0.008] }), DARK_LEATHER);
    k.add(shape.box(0.034, 0.014, 0.022), shadeColor(BOOTS, 0.7), { y: 0.008, z: -0.03 });
    // Brass heel spur strap.
    k.add(sweep([{ at: [-0.022, 0.02, -0.02], w: 0.003 }, { at: [0, 0.02, -0.041], w: 0.0035 }, { at: [0.022, 0.02, -0.02], w: 0.003 }], { sides: 5, ends: ["open", "open"] }), DARK_LEATHER);
  });
}

function buildCoatSkirt(k: Kit, side: 1 | -1): void {
  const { waist } = M;
  const top = waist.y + 0.004;
  const hem = 0.096;
  const long = top - hem;
  const folds = 6;
  const n = Math.round(folds * 1.8) * 2;
  const at = (t: number, i: number, out = 0): V3 => {
    const a = 0.62 + ((Math.PI - 0.62) * i) / n;
    const grow = t ** 0.75;
    const ends = i === 0 || i === n;
    const r = 1 - Math.sin((i * Math.PI) / 2) * 1.25 * 0.1 * t;
    const drop = ends ? 0.5 : (1 - Math.sin((i * Math.PI) / 2)) / 2;
    return [
      side * Math.sin(a) ** 0.95 * (waist.w + (0.158 - waist.w) * grow + out) * r,
      top - t * long + (t === 1 ? (1 - drop) * 0 : 0),
      Math.cos(a) * (waist.h + (0.135 - waist.h) * grow + out) * r,
    ];
  };
  k.soft((x, y) => Math.min(1, Math.abs(x) / (waist.w * 0.8)) * Math.min(1, Math.max(0, (top - y) / long)) * 0.85, () => {
    const rows = [1, 0.93, 0.76, 0.54, 0.32, 0.14, 0].map((t) => Array.from({ length: n + 1 }, (_, i) => at(t, i)));
    k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0.007), (_x, y, _z, norm) => {
      if (y < 0.116) return GOLD;
      return norm.x * side < -0.25 && norm.z < 0 ? COAT_DARK : COAT;
    }, { crisp: true });
    // Back coat-tail vent button just below the waist.
    const backPt = at(0.16, n - 1, 0.006);
    k.add(shape.gem(0.0055), GOLD, { x: backPt[0], y: backPt[1], z: backPt[2], shine: 0.85 });
  });
}

function buildShade(k: Kit, banner: number): void {
  const reach = M.upper + M.fore;
  const twist = STANCE.twist;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -twist);
  const hintL = turned(STANCE.elbowL, -twist);

  // Legs first (right then left, matching poised/soldier).
  both((side) => {
    const foot = side > 0 ? FEET.L : FEET.R;
    const hip: V3 = [side * M.hip.x, M.hip.y, 0];
    const { mid, end } = elbow(hip, [foot.x, 0.04 * M.unit, foot.z], M.thigh, M.shin, foot.knee);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      k.add(sweep(smooth([
        { at: lerp(hip, mid, -0.05), w: 0.044 * M.leg },
        { at: lerp(hip, mid, 0.35), w: 0.045 * M.leg },
        { at: lerp(hip, mid, 0.72), w: 0.039 * M.leg },
        { at: lerp(hip, mid, 1.05), w: 0.035 * M.leg },
      ], 9), { sides: 20, ends: ["open", 0.015] }), LEGS);
      buildCoatSkirt(k, side);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, end, mid));
    });
  });

  // Upper body: chest -> head -> armR/foreR/weapon -> armL/foreL/x1.
  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, banner)));
    k.group({ ry: twist }, () => {
      k.group({ ry: -twist }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => {
        buildHead(k);
        buildHat(k, banner);
      }));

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
                up(-0.16, 0.032),
                up(0.2, 0.04),
                up(0.86, 0.032),
                down(0.15, 0.032),
                down(0.45, 0.033),
                down(0.82, 0.026),
              ], 12), { sides: 20, ends: [0.014 * M.arm, "open"] }), COAT);
            });
            buildHandAndCuff(k, end, mid);
            hold();
          });
        });
      };

      buildArm(-1, hands.R, hintR, () => {
        k.part("weapon", hands.R, () => k.group({ x: hands.R[0], y: hands.R[1], z: hands.R[2], ry: -twist, s: M.unit }, () => buildSabre(k, 1)));
      });
      buildArm(1, hands.L, hintL, () => {
        k.group({ x: hands.L[0], y: hands.L[1], z: hands.L[2], ry: -twist, s: M.unit }, () => {
          k.part("x1", [0, 0, 0], () => buildSabre(k, -1));
        });
      });
    });
  });
}

export const shade: Finished = {
  gait: ordinary.gait,
  build: (k, banner) => buildShade(k, banner),
};
