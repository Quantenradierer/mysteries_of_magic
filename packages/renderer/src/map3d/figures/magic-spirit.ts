// The magic spirit (docs/art/models-3d.md, E, Arcane): a drifting wisp of light, blue above and violet below as in its
// drawing, with a faint face, two trailing ribbons and motes that circle it. No body, no cloth, no legs.
import { type Kit, shape } from "../kit";
import { curve, envelope, TAU } from "../motion";
import type { Gait, Pose } from "../rig";
import { type Ring, sweep, type V3 } from "../shapes";
import { flesh } from "./pelt";
import { both } from "./soldier";

const PALE = 0xe2f4ff;
const BLUE = 0x7fb4ff;
const VIOLET = 0x7a62e6;

const mix = (a: number, b: number, t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  const part = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s;
  return part(16) | part(8) | part(0);
};

/** The middle of the head. */
const Y = 0.44;

export function magicSpirit(k: Kit): void {
  // Light has no shadow side, so the shape is painted: bright where it faces up and to its left, violet beneath.
  const glow = (_x: number, _y: number, _z: number, n: { x: number; y: number; z: number }): number => {
    const t = 0.5 + n.y * 0.5 + n.x * 0.12;
    return t > 0.5 ? mix(BLUE, PALE, (t - 0.5) * 1.9) : mix(VIOLET, BLUE, t * 2);
  };
  // The top runs out in a curl, like a flame in the wind: one skin with the rest, which bends only above the brow.
  k.part("head", [0, 0.6, -0.015], () => k.soft((_x, y) => (y - 0.59) / 0.1, () => {
    k.add(sweep([
      ...[[0.222, 0.05], [0.236, 0.082], [0.262, 0.118], [0.3, 0.151], [0.345, 0.177], [0.395, 0.193], [0.445, 0.197], [0.495, 0.188], [0.54, 0.167], [0.58, 0.138]].map(([y, w]): Ring => ({ at: [0, y!, -((y! - 0.43) ** 2) * 0.5], w: w! })),
      { at: [0, 0.618, -0.02], w: 0.105 }, { at: [0.004, 0.657, -0.032], w: 0.075 }, { at: [0.012, 0.7, -0.054], w: 0.052 }, { at: [0.022, 0.735, -0.088], w: 0.036 }, { at: [0.034, 0.75, -0.13], w: 0.024 }, { at: [0.039, 0.742, -0.168], w: 0.013 }, { at: [0.034, 0.722, -0.19], w: 0.003 },
    ], { sides: 24, ends: [0.012, 0.002] }), (x, y, z, n) => mix(glow(x, y, z, n), 0xffffff, (y - 0.62) * 7), { glow: true });
    // Two small tongues beside the great one.
    both((s) => k.add(flesh([{ at: [s * 0.075, 0.53, -0.03], w: 0.06 }, { at: [s * 0.115, 0.6, -0.045], w: 0.036 }, { at: [s * 0.128, 0.65, -0.075], w: 0.018 }, { at: [s * 0.115, 0.68, -0.105], w: 0.002 }], 7, { sides: 9, ends: ["open", 0.002] }), (_x, y, _z, n) => mix(mix(BLUE, PALE, 0.55 + n.y * 0.4), 0xffffff, (y - 0.57) * 7), { glow: true }));
  }));

  k.add(shape.ball(0.15, 10), PALE, { y: 0.42 });

  // The face: wide dark eyes with a light in them, brows and a smile in thin lines.
  const on = (a: number, y: number, out = 0): V3 => {
    const r = Math.sqrt(Math.max(0, 0.196 ** 2 - ((y - Y) * 0.92) ** 2)) + out;
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };
  const stroke = (points: readonly (readonly [number, number])[], w: number, colour: number): void => void k.add(sweep(points.map(([a, y], i): Ring => ({ at: on(a, y, 0.001), w: w * (i === 0 || i === points.length - 1 ? 0.45 : 1) })), { sides: 5, ends: [0.003, 0.003], side: [0, 0, 1] }), colour, { glow: true });
  both((s) => {
    const [x, y, z] = on(s * 0.36, 0.455, -0.006);
    // The eyes alone are no light.
    k.add(shape.ball(0.03, 12), 0x3b3f9c, { x, y, z, ry: s * 0.36, s: [0.86, 1.25, 0.5], shine: 0.4 });
    k.add(shape.ball(0.0095, 7), 0xffffff, { x: x + 0.009, y: y + 0.014, z: z + 0.013, glow: true });
    stroke([[s * 0.2, 0.517], [s * 0.36, 0.532], [s * 0.54, 0.518]], 0.006, 0xffffff);
    // The ribbons: out from below, down to the ground and back, as in the drawing.
    k.part(s > 0 ? "x1" : "x2", [s * 0.07, 0.27, 0], () => k.soft((px, y) => (0.3 - y) / 0.09 + Math.max(0, Math.abs(px) - 0.1) * 6, () => {
      const path: [number, number, number, number][] = [[0.02, 0.315, 0.0, 0.08], [0.075, 0.262, 0.03, 0.045], [0.15, 0.205, 0.05, 0.032], [0.225, 0.15, 0.03, 0.03], [0.272, 0.102, -0.03, 0.031], [0.272, 0.076, -0.1, 0.03], [0.222, 0.085, -0.145, 0.025], [0.178, 0.122, -0.135, 0.018], [0.172, 0.16, -0.1, 0.011], [0.195, 0.182, -0.078, 0.002]];
      const rings = path.map(([px, y, pz, w]): Ring => ({ at: [s * px, y, pz], w: w * 0.36, h: w * 1.1 }));
      // Light casts no shadow; a thin core inside the ribbon does, and shows where the spirit is over the ground.
      k.add(sweep(rings.map((r) => ({ at: r.at, w: r.w * 0.3, h: (r.h ?? r.w) * 0.35 })), { sides: 4, ends: ["open", "open"], side: [0, 0, 1] }), PALE);
      // Light all the way, whitest at the end: it must not look like a leg.
      k.add(flesh(rings, 19, { sides: 8, ends: ["open", 0.002], side: [0, 0, 1] }), (px, y, pz, n) => mix(mix(VIOLET, 0xa9c4ff, (Math.abs(px) - 0.05) * 5 + n.y * 0.3), 0xffffff, Math.max(0, -pz - 0.02) * 6 + n.y * 0.15), { glow: true });
    }));
  });
  stroke([[-0.26, 0.39], [-0.13, 0.372], [0, 0.366], [0.13, 0.372], [0.26, 0.39]], 0.0062, 0x4d55b8);

  // A long wisp behind.
  k.part("tail", [0, 0.29, -0.06], () => {
    const path: [number, number, number, number][] = [[0, 0.32, -0.06, 0.11], [-0.01, 0.235, -0.12, 0.076], [-0.03, 0.17, -0.18, 0.05], [-0.03, 0.13, -0.25, 0.036], [0, 0.125, -0.32, 0.024], [0.03, 0.155, -0.37, 0.013], [0.035, 0.195, -0.385, 0.002]];
    const rings = path.map(([x, y, z, w]): Ring => ({ at: [x, y, z], w }));
    k.soft((_x, _y, z) => (-0.06 - z) / 0.1, () => k.add(sweep(rings.slice(0, 4), { sides: 10, ends: ["open", "open"] }), (_x, _y, z) => mix(VIOLET, 0x9fb4ff, (-z - 0.08) * 6), { glow: true }));
    k.part("tailEnd", [-0.03, 0.13, -0.25], () => k.soft((_x, _y, z) => (-0.22 - z) / 0.08, () => k.add(sweep(rings.slice(3), { sides: 10, ends: ["open", 0.002] }), (_x, _y, z) => mix(0x9fb4ff, 0xe4f3ff, (-z - 0.25) * 8), { glow: true })));
  });

  // A band of light winds up round it from beside the smile to the brow, behind the face.
  const skinAt = (y: number): number => 0.197 * Math.sqrt(Math.max(0, 1 - ((y - 0.44) / 0.245) ** 2));
  for (const [from, to, y0, y1, w] of [[0.95, 5.3, 0.315, 0.555, 0.015]] as const)
    k.add(sweep(Array.from({ length: 19 }, (_, i): Ring => { const t = i / 18; const [a, y] = [from + (to - from) * t, y0 + (y1 - y0) * t]; const r = skinAt(y) + 0.011; return { at: [Math.sin(a) * r, y, Math.cos(a) * r - (y - 0.43) ** 2 * 0.5], w: 0.005, h: 0.002 + w * Math.sin(t * Math.PI) }; }), { sides: 4, ends: ["open", "open"], side: [0, 1, 0] }), (_x, y) => mix(0xb7a6ff, 0xffffff, (y - 0.24) * 4.5), { glow: true });

  // Three motes on a tilted path round it, each with a trail of sparks.
  k.group({ y: 0.42, rz: 0.2 }, () => k.part("spark", [0, 0, 0], () => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.9;
      const at = { x: Math.sin(a) * 0.29, z: Math.cos(a) * 0.29, y: (i - 1) * 0.05, glow: true };
      k.add(shape.gem(0.02), 0xf4fbff, { ...at, s: [0.55, 1.5, 0.55] }).add(shape.gem(0.02), 0xf4fbff, { ...at, s: [1.2, 0.45, 0.45] });
      for (let j = 1; j < 5; j++) k.add(shape.gem(0.0125 - j * 0.0018), mix(0xf4fbff, BLUE, j * 0.2), { x: Math.sin(a - j * 0.13) * 0.29, z: Math.cos(a - j * 0.13) * 0.29, y: at.y - j * 0.006, glow: true });
    }
  }));
}

/** `round` counts the turns of the motes; whole ones look like none, so the motion has no jump. */
function waft(a: number, k: number, round: number, lean: number): Pose {
  const [s, late, last] = [Math.sin(a) * k, Math.sin(a - 1) * k, Math.sin(a - 2) * k];
  return {
    // A path in waves: up and down twice for each sway.
    body: { x: s * 0.03, y: (0.045 + Math.sin(a * 2) * 0.035) * k, rx: lean * k, rz: -s * 0.12, ry: late * 0.12 },
    head: { rx: -lean * 1.6 * k, ry: late * 0.5, rz: last * 0.2 },
    x1: { rx: (lean * 1.8) * k + late * 0.2, rz: late * 0.18 },
    x2: { rx: (lean * 1.8) * k - late * 0.2, rz: late * 0.18 },
    tail: { ry: late * 0.4, rx: Math.sin(a * 2 - 1) * 0.12 * k },
    tailEnd: { ry: last * 0.7, rx: Math.sin(a * 2 - 2) * 0.2 * k },
    spark: { ry: (round - Math.round(round)) * TAU },
  };
}

export const MAGIC_SPIRIT_GAIT: Gait = {
  walk: "hover",
  strike: "thrust",
  own: {
    walk: (at, cells, offset) => waft((at + offset * 0.18) * TAU, envelope(at, cells, 0.3), (at / cells) * Math.max(1, Math.round(cells)), 0.2),
    // It shrinks back, then rushes through its foe with the ribbons thrown forward.
    strike(p) {
      const rush = curve(p, [[0, 0], [0.34, -0.5], [0.56, 1], [0.7, 0.85], [1, 0]]);
      return {
        body: { z: rush * 0.16, rx: rush * 0.32, y: curve(p, [[0, 0], [0.34, 0.07], [0.58, 0.02], [1, 0]]), s: curve(p, [[0, 1], [0.34, 0.88], [0.56, 1.14], [1, 1]]) },
        head: { rx: -rush * 0.7 },
        x1: { rx: -rush * 0.95, rz: rush * 0.35 },
        x2: { rx: -rush * 0.95, rz: -rush * 0.35 },
        tail: { rx: rush * 0.25 },
        tailEnd: { rx: rush * 0.3 },
        spark: { ry: (p - Math.round(p)) * TAU, s: curve(p, [[0, 1], [0.34, 0.7], [0.56, 1.3], [1, 1]]) },
      };
    },
    hit(p) {
      const k = curve(p, [[0, 0], [0.3, 1], [1, 0]]);
      return { body: { z: -k * 0.07, rx: -k * 0.25, s: 1 - k * 0.1 }, head: { rx: k * 0.7 }, x1: { rx: k * 0.5 }, x2: { rx: k * 0.5 }, tail: { rx: k * 0.2 }, spark: { s: 1 + k * 0.35 } };
    },
    idle: (p) => waft(p * TAU, envelope(p, 1, 0.3) * 0.8, p, 0),
  },
};
