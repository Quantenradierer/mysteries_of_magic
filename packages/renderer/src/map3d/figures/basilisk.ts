// The Basilisk (docs/art/models-3d.md, E): a long low lizard that crawls with its whole body, a red crown and sail, and pale
// eyes that shine.
import { type Kit, shape } from "../kit";
import { curve, envelope, TAU } from "../motion";
import type { Pose, Turn } from "../rig";
import { sheet, sweep, type Ring, type V3 } from "../shapes";
import type { Finished } from "./finished";
import { between, blend, smooth } from "./nature";
import { flesh } from "./pelt";
import { both, shade } from "./soldier";

// A cold grey-green with dark bands and pale flanks: a yellow green is lost on the grass.
const HIDE = 0x7d9382;
const DEEP = 0x566e60;
const FLANK = 0xc9cbaa;
const BAND = 0x3a5045;
const BELLY = 0xe6dca0;
const RED = 0xd8432c;
const EMBER = 0xf4a04a;
const EYE = 0xfaf7b8;
const HORN = 0xf0e6c4;

/** Tail to neck; the tail lies in a bow to its left. */
const TRUNK: Ring[] = [{ at: [0, 0.22, -0.3], w: 0.12, h: 0.1 }, { at: [0, 0.235, -0.2], w: 0.165, h: 0.135 }, { at: [0, 0.24, -0.06], w: 0.19, h: 0.15 }, { at: [0, 0.25, 0.08], w: 0.185, h: 0.15 }, { at: [0, 0.27, 0.2], w: 0.155, h: 0.135 }, { at: [0, 0.3, 0.3], w: 0.115, h: 0.11 }];
const TAIL: Ring[] = [{ at: [0, 0.23, -0.26], w: 0.13, h: 0.11 }, { at: [0.02, 0.18, -0.4], w: 0.095, h: 0.09 }, { at: [0.09, 0.12, -0.53], w: 0.074, h: 0.072 }, { at: [0.2, 0.085, -0.62], w: 0.056, h: 0.056 }, { at: [0.33, 0.07, -0.64], w: 0.04, h: 0.04 }, { at: [0.44, 0.09, -0.58], w: 0.026, h: 0.026 }, { at: [0.5, 0.15, -0.5], w: 0.01, h: 0.01 }];

const hide = (x: number, y: number, z: number, n: { y: number }): number => {
  // Dark above, pale below, with soft bands that run down from the back.
  const side = blend(FLANK, HIDE, n.y * 1.6 + 0.55);
  const band = Math.max(0, Math.sin(z * 34 + Math.abs(x) * 14) * 1.7 - 0.5) * Math.min(1, Math.max(0, n.y + 0.35) * 2) * (y > 0.1 ? 1 : 0.5);
  return blend(blend(side, BELLY, -n.y * 2.6 - 0.7), BAND, band * 0.8);
};

/** The sail on the back: skin between spines. */
function sail(k: Kit, line: readonly Ring[], height: (t: number) => number, n: number): void {
  const rings = smooth(line, n * 2 + 1);
  const foot = rings.map((r): V3 => [r.at[0], r.at[1] + (r.h ?? r.w) * 0.9, r.at[2]]);
  const top = rings.map((_, i): V3 => {
    const t = i / (n * 2);
    return [foot[i]![0], foot[i]![1] + height(t) * (i % 2 ? 1 : 0.58), foot[i]![2] - height(t) * 0.35];
  });
  k.add(sheet([foot, foot.map((p, i) => between(p, top[i]!, 0.5)), top], 0.008), (x, y, z) => { const i = foot.reduce((best, p, j) => (Math.hypot(p[0] - x, p[2] - z) < Math.hypot(foot[best]![0] - x, foot[best]![2] - z) ? j : best), 0); return blend(RED, EMBER, (y - foot[i]![1]) * 11 - 0.15); });
  rings.forEach((_, i) => { if (i % 2) k.add(sweep([{ at: foot[i]!, w: 0.013 }, { at: [top[i]![0], top[i]![1] + 0.018, top[i]![2] - 0.008], w: 0.003 }], { sides: 4, ends: ["open", "open"] }), shade(RED, 0.7)); });
}

function leg(k: Kit, s: 1 | -1, front: boolean): void {
  const z = front ? 0.17 : -0.2;
  const hip: V3 = [s * 0.13, 0.235, z];
  const knee: V3 = [s * 0.31, 0.27, z + (front ? -0.04 : 0.07)];
  const foot: V3 = [s * 0.36, 0.045, z + (front ? 0.06 : 0.02) + s * 0.03];
  const names = front ? ([s > 0 ? "legL" : "legR", s > 0 ? "shinL" : "shinR"] as const) : ([s > 0 ? "legBL" : "legBR", s > 0 ? "shinBL" : "shinBR"] as const);
  k.part(names[0], hip, () => {
    k.add(flesh([{ at: [s * 0.07, 0.232, z], w: 0.085, h: 0.07 }, { at: [s * 0.17, 0.262, z + (front ? -0.012 : 0.02)], w: front ? 0.084 : 0.098, h: front ? 0.072 : 0.084 }, { at: between(hip, knee, 0.72), w: 0.054, h: 0.05 }, { at: knee, w: 0.05, h: 0.05 }], 8, { sides: 10, ends: ["open", 0.02], side: [0, 0, 1] }), hide);
    k.add(shape.cone(0.022, 0.07, 5), HORN, { x: knee[0] + s * 0.012, y: knee[1] + 0.05, z: knee[2] - 0.02, rz: -s * 0.4, rx: -0.4 });
    k.part(names[1], knee, () => {
      k.add(flesh([{ at: knee, w: 0.045, h: 0.045 }, { at: [knee[0] + (foot[0] - knee[0]) * 0.3 + s * 0.012, knee[1] + (foot[1] - knee[1]) * 0.3, knee[2] + (foot[2] - knee[2]) * 0.3], w: 0.06, h: 0.062 }, { at: between(knee, foot, 0.7), w: 0.034, h: 0.036 }, { at: [foot[0], 0.045, foot[2]], w: 0.037, h: 0.037 }], 8, { sides: 9, ends: [0.02, 0.01] }), (_x, y, _z, n) => blend(blend(FLANK, HIDE, n.y * 1.5 + 0.7), BAND, Math.max(0, Math.sin(y * 75)) * 0.55));
      k.group({ x: foot[0], z: foot[2], ry: s * 0.35 }, () => {
        k.add(sweep([{ at: [0, 0.03, -0.03], w: 0.04, h: 0.028 }, { at: [0, 0.03, 0.03], w: 0.055, h: 0.026 }], { sides: 7, ends: [0.012, 0.01] }), HIDE);
        for (const a of [-0.65, -0.22, 0.22, 0.65]) {
          const [x, d] = [Math.sin(a), Math.cos(a)];
          k.add(sweep([{ at: [x * 0.03, 0.026, d * 0.03], w: 0.021 }, { at: [x * 0.1, 0.024, d * 0.09], w: 0.017 }], { sides: 5, ends: ["open", 0.008] }), HIDE);
          k.add(shape.cone(0.013, 0.055, 4), HORN, { x: x * 0.13, y: 0.018, z: d * 0.118, rx: Math.PI / 2 + 0.2, ry: a, shine: 0.3 });
        }
      });
    });
  });
}

function head(k: Kit): void {
  k.part("head", [0, 0.36, 0.33], () => k.group({ y: 0.395, z: 0.36, s: 1.06 }, () => {
    k.add(sweep([{ at: [0, 0.004, -0.07], w: 0.09, h: 0.08 }, { at: [0, 0.018, 0], w: 0.142, h: 0.096 }, { at: [0, 0.008, 0.07], w: 0.115, h: 0.076 }, { at: [0, 0, 0.14], w: 0.088, h: 0.054 }, { at: [0, -0.002, 0.19], w: 0.066, h: 0.04 }], { sides: 12, ends: [0.02, 0.016], square: 2.5 }), (x, y, z, n) => (n.y < -0.4 ? BELLY : blend(HIDE, DEEP, (n.y - 0.3) * 0.9 + (z < -0.04 ? 0.4 : 0))));
    both((s) => {
      // Pale eyes under heavy brows.
      k.add(shape.ball(0.044, 11), EYE, { x: s * 0.099, y: 0.052, z: 0.058, s: [0.75, 0.95, 1], glow: true });
      k.add(shape.ball(0.0125, 6), 0x5a7a30, { x: s * 0.124, y: 0.05, z: 0.082, s: [0.6, 2, 0.8], ry: s * 0.6 });
      k.add(sweep([{ at: [s * 0.05, 0.088, 0.108], w: 0.014 }, { at: [s * 0.105, 0.108, 0.066], w: 0.022 }, { at: [s * 0.135, 0.098, 0.0], w: 0.014 }], { sides: 6, ends: [0.008, 0.02], side: [0, 1, 0] }), DEEP);
      k.add(shape.ball(0.012, 6), 0x32401e, { x: s * 0.036, y: 0.03, z: 0.194 });
      for (const [z, h] of [[0.06, 0.03], [0.1, 0.036], [0.14, 0.032], [0.175, 0.045]] as const) k.add(shape.cone(0.0115, h, 4), 0xfbf3dc, { x: s * (0.098 - (z - 0.06) * 0.32), y: -0.038 - h * 0.35, z, rx: Math.PI });
      // A frill of spines on each cheek.
      const root: V3[] = [[s * 0.1, 0.08, -0.05], [s * 0.118, 0.03, -0.045], [s * 0.112, -0.02, -0.04], [s * 0.09, -0.055, -0.03]];
      const tips: V3[] = [[s * 0.16, 0.15, -0.13], [s * 0.215, 0.055, -0.13], [s * 0.2, -0.04, -0.12], [s * 0.14, -0.095, -0.1]];
      const zig = (a: V3[], cut: number): V3[] => a.flatMap((p, i) => (i < 3 ? [p, between(between(p, a[i + 1]!, 0.5), between(root[i]!, root[i + 1]!, 0.5), cut)] : [p]));
      const rows = [zig(root, 0), zig(tips, 0.45)];
      k.add(sheet(s > 0 ? rows : rows.map((r) => [...r].reverse()), 0.008), (x) => blend(shade(RED, 0.9), EMBER, (Math.abs(x) - 0.12) * 11));
    });
    // The crown: five tall spikes in a fan.
    [-0.72, -0.36, 0, 0.36, 0.72].forEach((a, i) => {
      const h = [0.12, 0.165, 0.2, 0.165, 0.12][i]!;
      k.add(sweep([{ at: [Math.sin(a) * 0.075, 0.075, -0.02], w: 0.026, h: 0.018 }, { at: [Math.sin(a) * (0.075 + h * 0.55), 0.075 + Math.cos(a) * h * 0.6, -0.045], w: 0.02, h: 0.013 }, { at: [Math.sin(a) * (0.07 + h * 0.9), 0.075 + Math.cos(a) * h * 1.05, -0.09], w: 0.001 }], { sides: 5, ends: ["open", 0.001] }), (_x, y) => blend(shade(RED, 0.9), EMBER, (y - 0.13) * 6), { facet: true });
    });
    k.part("jaw", [0, -0.03, -0.02], () => k.group({ rx: 0.16, y: -0.02 }, () => {
      k.add(sweep([{ at: [0, -0.032, -0.03], w: 0.095, h: 0.034 }, { at: [0, -0.036, 0.06], w: 0.09, h: 0.03 }, { at: [0, -0.028, 0.15], w: 0.06, h: 0.022 }], { sides: 9, ends: [0.012, 0.014], square: 2.5 }), (_x, _y, _z, n) => (n.y < -0.1 ? BELLY : HIDE));
      k.add(sweep([{ at: [0, -0.008, 0], w: 0.05, h: 0.012 }, { at: [0, -0.006, 0.12], w: 0.034, h: 0.01 }], { sides: 6, ends: [0, 0.01] }), 0xc4504c);
      both((s) => { for (const z of [0.08, 0.13]) k.add(shape.cone(0.0105, 0.034, 4), 0xfbf3dc, { x: s * (0.088 - z * 0.28), y: 0.004, z }); });
    }));
  }));
}

function basilisk(k: Kit): void {
  const back = (_x: number, _y: number, z: number): number => (z + 0.08) / 0.18;
  // The front half turns against the hind half: a soft joint in the middle of the back.
  k.part("chest", [0, 0.24, 0], () => {
    k.soft(back, () => {
      k.add(sweep(smooth(TRUNK, 24), { sides: 16, ends: ["open", "open"] }), hide, { shine: 0.12 });
      sail(k, TRUNK.slice(0, 5), (t) => 0.085 + Math.sin(t * Math.PI) * 0.075, 5);
    });
    both((s) => leg(k, s, true));
    k.part("neck", [0, 0.28, 0.24], () => {
      k.soft((_x, _y, z) => (z - 0.2) / 0.1, () => k.add(sweep([{ at: [0, 0.285, 0.2], w: 0.15, h: 0.13 }, { at: [0, 0.32, 0.28], w: 0.118, h: 0.112 }, { at: [0, 0.365, 0.33], w: 0.1, h: 0.095 }], { sides: 12, ends: ["open", "open"] }), hide));
      head(k);
    });
  });
  both((s) => leg(k, s, false));
  // Both halves are cut from one curve and overlap a little, so no gap opens between them.
  const whole = smooth(TAIL, 29);
  k.part("tail", [0, 0.23, -0.27], () => {
    k.soft((_x, _y, z) => (-0.25 - z) / 0.12, () => {
      k.add(sweep(whole.slice(0, 17), { side: [0, 1, 0], sides: 11, ends: ["open", "open"] }), hide);
      sail(k, TAIL.slice(0, 4), (t) => 0.085 - t * 0.04, 3);
    });
    k.part("tailEnd", TAIL[3]!.at, () => k.soft((x) => (x - 0.17) / 0.08, () => k.add(sweep(whole.slice(14), { side: [0, 1, 0], sides: 11, ends: ["open", 0.01] }), hide)));
  });
}

/** It crawls: the body bends from side to side, and the legs reach out, opposite ones together. */
function crawl(at: number, cells: number, offset: number): Pose {
  const k = envelope(at, cells, 0.22);
  const a = (at * 1.5 + offset) * TAU;
  const s = Math.sin(a) * k;
  const leg = (side: 1 | -1, phase: number): Turn => ({ ry: -side * Math.sin(a + phase) * 0.42 * k, rz: side * Math.max(0, Math.cos(a + phase)) * 0.3 * k });
  return {
    body: { ry: s * 0.12, y: Math.abs(Math.cos(a)) * 0.006 * k, x: Math.cos(a) * 0.012 * k }, chest: { ry: -s * 0.3 }, neck: { ry: s * 0.12 }, head: { ry: s * 0.1 },
    legL: leg(1, 0), legBR: leg(-1, 0.3), legR: leg(-1, Math.PI), legBL: leg(1, Math.PI + 0.3),
    tail: { ry: Math.sin(a - 0.9) * 0.3 * k }, tailEnd: { ry: Math.sin(a - 1.9) * 0.42 * k },
  };
}
/** It draws its head up to stare, then snaps low and forward. */
function snap(p: number): Pose {
  const up = curve(p, [[0, 0], [0.36, -0.5], [0.44, -0.5], [0.57, 0.3], [0.68, 0.28], [1, 0]]);
  return {
    body: { z: curve(p, [[0, 0], [0.38, -0.07], [0.57, 0.15], [0.68, 0.14], [1, 0]]) }, chest: { rx: up * 0.45 }, neck: { rx: up * 0.8 }, head: { rx: curve(p, [[0, 0], [0.36, 0.45], [0.46, 0.4], [0.57, -0.35], [0.68, -0.3], [1, 0]]) },
    jaw: { rx: curve(p, [[0, 0], [0.34, 0.25], [0.5, 0.7], [0.6, 0.02], [1, 0]]) }, legL: { rx: -up * 0.4 }, legR: { rx: -up * 0.4 },
    tail: { ry: curve(p, [[0, 0], [0.4, 0.3], [0.58, -0.35], [1, 0]]) }, tailEnd: { ry: curve(p, [[0, 0], [0.42, 0.45], [0.62, -0.5], [1, 0]]) },
  };
}
export const BASILISK: Finished = { gait: { walk: "ride", strike: "bite", own: { walk: crawl, strike: snap } }, build: basilisk, plain: true, wide: true };
