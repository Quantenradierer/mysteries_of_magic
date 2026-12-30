// Wyvern riders (docs/art/models-3d.md, D): an orc on a green wyvern. It has two legs and no forelegs, a long snake's neck and
// a sting on its raised tail; the drakes have four legs.
import { type Kit, shape } from "../kit";
import { type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import type { Finished } from "./finished";
import { ORCS } from "./orcs";
import { flesh, followsFinger, nearBone } from "./pelt";
import { CAVALRY } from "./sets";
import { both, cap, type EquipmentSet, shade, soldier, STEEL } from "./soldier";
import { riderSpear, saddle, swoop, talons } from "./special-riding";

// A cold green and wings of old gold, so that it stands out on grass and against its rider.
const GREEN = 0x3f9478;
const BACK = 0x23594f;
const BELLY = 0xe8dca0;
const HORN = 0xf0e4c4;
const SKIN = 0xd9a648;
const SKIN_DARK = 0x8c6a3c;
const STING = 0xb03a5a;

const mix = (a: number, b: number, t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  const part = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s;
  return part(16) | part(8) | part(0);
};
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

type Line = readonly (readonly [y: number, z: number, w: number])[];
const TRUNK: Line = [[0.42, -0.24, 0.088], [0.44, -0.15, 0.116], [0.465, -0.04, 0.13], [0.5, 0.07, 0.132], [0.56, 0.16, 0.11], [0.62, 0.21, 0.086]];
const NECK: Line = [[0.56, 0.16, 0.108], [0.65, 0.22, 0.084], [0.74, 0.245, 0.068], [0.83, 0.265, 0.058], [0.9, 0.31, 0.053], [0.93, 0.36, 0.05]];
const TAIL: Line = [[0.44, -0.15, 0.112], [0.415, -0.26, 0.085], [0.36, -0.37, 0.062], [0.31, -0.48, 0.046]];
const TAIL_END: Line = [[0.31, -0.48, 0.046], [0.3, -0.59, 0.034], [0.35, -0.69, 0.026], [0.45, -0.75, 0.02], [0.55, -0.745, 0.016]];
const rings = (line: Line): Ring[] => line.map(([y, z, w]) => ({ at: [0, y, z] as V3, w, h: w * 1.04 }));

/** Dark along the back, pale below. */
const hide = (_x: number, _y: number, _z: number, n: { y: number; z: number }): number => (n.y * 0.75 - n.z * 0.65 < -0.62 ? BELLY : mix(GREEN, BACK, (n.y - n.z * 0.7 - 0.45) * 2));

/** The legs have no pale side. */
const scaled = (_x: number, _y: number, _z: number, n: { y: number; z: number }): number => mix(GREEN, BACK, (n.y - n.z * 0.7 - 0.3) * 1.6);

/** Broad spines along `line`. */
function crest(k: Kit, line: Line, sizes: readonly number[]): void {
  sizes.forEach((s, i) => {
    const t = ((i + 0.5) / sizes.length) * (line.length - 1);
    const j = Math.min(line.length - 2, Math.floor(t));
    const [y, z, w] = [0, 1, 2].map((c) => line[j]![c]! * (1 - t + j) + line[j + 1]![c]! * (t - j)) as [number, number, number];
    const slope = Math.atan2(line[j + 1]![0] - line[j]![0], line[j + 1]![1] - line[j]![1]);
    const [up, out] = Math.abs(slope) > Math.PI / 2 ? [-Math.cos(slope), Math.sin(slope)] : [Math.cos(slope), -Math.sin(slope)];
    k.add(shape.cone(s * 0.55, s * 1.6, 4), HORN, { y: y + up * (w + s * 0.45), z: z + out * (w + s * 0.45), rx: Math.atan2(out, up) - 0.4, s: [0.45, 1, 1], facet: true });
  });
}

function leg(k: Kit, s: 1 | -1): void {
  const hip: V3 = [s * 0.085, 0.43, -0.1];
  const knee: V3 = [s * 0.155, 0.27, 0.03];
  const ankle: V3 = [s * 0.15, 0.13, -0.075];
  k.part(s > 0 ? "legBL" : "legBR", hip, () => {
    k.add(flesh([{ at: [s * 0.075, 0.45, -0.12], w: 0.055, h: 0.08 }, { at: [s * 0.12, 0.38, -0.06], w: 0.064, h: 0.088 }, { at: [s * 0.15, 0.315, 0], w: 0.046, h: 0.056 }, { at: knee, w: 0.036, h: 0.038 }], 6, { sides: 8, ends: [0.02, 0.016] }), scaled);
    k.part(s > 0 ? "shinBL" : "shinBR", knee, () => {
      k.add(sweep([{ at: knee, w: 0.035, h: 0.037 }, { at: lerp(knee, ankle, 0.5), w: 0.031, h: 0.034 }, { at: ankle, w: 0.023 }, { at: [s * 0.15, 0.05, -0.045], w: 0.026 }], { sides: 7, ends: ["open", 0.008] }), GREEN);
      talons(k, [s * 0.15, 0.024, -0.045], s, GREEN, HORN, 1.3, s * 0.12);
    });
  });
}

function wing(k: Kit, s: 1 | -1): void {
  const at = (x: number, y: number, z: number): V3 => [s * x, y, z];
  const root = at(0.09, 0.56, 0.02);
  const elbow = at(0.27, 0.76, -0.09);
  const wrist = at(0.38, 0.99, 0.0);
  const tips = [at(0.7, 1.16, -0.2), at(0.78, 0.86, -0.4), at(0.56, 0.6, -0.52)];
  const foot = at(0.07, 0.44, -0.24);
  const finger = (i: number, t: number): V3 => {
    const p = lerp(wrist, tips[i]!, t);
    const b = Math.sin(t * Math.PI) * [0.06, 0.05, 0.035][i]!;
    return [p[0] + s * b * 0.4, p[1] + b, p[2]];
  };
  const near = nearBone([...tips.map((t) => [wrist, t] as const), [root, elbow], [elbow, wrist]], 0.075);
  const paint = (x: number, y: number, z: number): number => mix(mix(SKIN_DARK, SKIN, (Math.hypot(x - wrist[0], y - wrist[1], z - wrist[2]) - 0.05) * 2.6), BACK, near(x, y, z) * 0.6);
  const across = [0, 0.25, 0.5, 0.75, 1];
  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    k.add(sweep([{ at: at(0.05, 0.52, 0.03), w: 0.06, h: 0.055 }, { at: at(0.17, 0.655, -0.03), w: 0.042, h: 0.044 }, { at: elbow, w: 0.029 }, { at: wrist, w: 0.022 }], { sides: 7, ends: [0.01, 0.014], side: [0, 0, 1] }), GREEN);
    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      tips.forEach((_, i) => k.add(sweep([0, 0.35, 0.7, 1].map((t) => ({ at: finger(i, t), w: 0.0185 * (1 - t * 0.75) })), { sides: 5, ends: ["open", 0.012], side: [0, 0, 1] }), BACK));
      for (let i = 0; i < 2; i++) k.add(sheet([0, 0.33, 0.66, 1].map((t) => across.map((u) => { const arc = Math.sin(u * Math.PI); const p = lerp(finger(i, t * (1 - 0.2 * arc)), finger(i + 1, t * (1 - 0.2 * arc)), u); return [p[0], p[1] - 0.02 * arc * t, p[2] - 0.04 * arc * t] as V3; })), 0.005), paint, { thin: 0.45 });
      k.add(shape.cone(0.017, 0.085, 5), HORN, { x: wrist[0] + s * 0.004, y: wrist[1] + 0.045, z: wrist[2] + 0.025, rx: 0.5, shine: 0.3 });
      k.soft(followsFinger([foot, root, elbow, wrist], (t) => finger(2, t)), () => {
        const arm = (u: number): V3 => (u < 0.5 ? lerp(root, elbow, u * 2) : lerp(elbow, wrist, u * 2 - 1));
        k.add(sheet([0, 0.33, 0.66, 1].map((t) => across.map((u) => { const p = u >= 0.999 ? finger(2, t) : lerp(arm(u), lerp(foot, tips[2]!, u), t * (1 - 0.22 * Math.sin(u * Math.PI))); return [p[0], p[1], p[2] - 0.03 * Math.sin(u * Math.PI) * t] as V3; })), 0.005), paint, { thin: 0.45 });
      });
    });
  });
}

function head(k: Kit): void {
  k.part("head", [0, 0.915, 0.33], () => {
    k.group({ y: 0.945, z: 0.37, rx: 0.3, s: 1.3 }, () => {
      // A narrow head with a beak-like snout; the horns sweep straight back.
      k.add(sweep([{ at: [0, -0.004, -0.045], w: 0.038, h: 0.038 }, { at: [0, 0.01, 0], w: 0.056, h: 0.046 }, { at: [0, 0.008, 0.045], w: 0.045, h: 0.036 }, { at: [0, 0.002, 0.1], w: 0.029, h: 0.026 }, { at: [0, -0.012, 0.146], w: 0.014, h: 0.018 }, { at: [0, -0.034, 0.158], w: 0.003, h: 0.004 }], { sides: 8, ends: [0.01, "open"], square: 2.3 }), (_x, y) => (y > 0.03 ? BACK : GREEN));
      both((s) => {
        k.add(sweep([{ at: [s * 0.02, 0.042, 0.07], w: 0.008 }, { at: [s * 0.044, 0.047, 0.032], w: 0.0135 }, { at: [s * 0.058, 0.044, -0.014], w: 0.006 }], { sides: 5, ends: [0.004, 0.01] }), BACK);
        k.add(shape.rock(0.014), 0xffb52a, { x: s * 0.044, y: 0.026, z: 0.04, s: [0.65, 0.9, 1.2], glow: true });
        k.add(shape.box(0.004, 0.018, 0.006), 0x14120a, { x: s * 0.0525, y: 0.026, z: 0.044, ry: s * 0.3 });
        for (const [z, h] of [[0.07, 0.022], [0.105, 0.026]] as const) k.add(shape.cone(0.0065, h, 3), 0xfbf4e0, { x: s * (0.031 - (z - 0.07) * 0.2), y: -0.024, z, rx: Math.PI });
        k.add(sweep([{ at: [s * 0.034, 0.034, -0.026], w: 0.02 }, { at: [s * 0.052, 0.062, -0.09], w: 0.015 }, { at: [s * 0.06, 0.062, -0.165], w: 0.001 }], { sides: 5, ends: ["open", "open"] }), HORN, { shine: 0.3 });
        // A frill of skin on the cheeks.
        k.add(sheet([[[s * 0.05, 0.02, -0.005], [s * 0.102, 0.034, -0.07]], [[s * 0.052, -0.01, 0], [s * 0.112, -0.012, -0.06]], [[s * 0.044, -0.036, 0.004], [s * 0.088, -0.062, -0.04]]], 0.004), SKIN);
      });
      k.part("jaw", [0, -0.014, 0], () => k.group({ y: -0.018, rx: 0.32 }, () => {
        k.add(sweep([{ at: [0, -0.006, -0.02], w: 0.04, h: 0.018 }, { at: [0, -0.01, 0.045], w: 0.031, h: 0.016 }, { at: [0, -0.008, 0.108], w: 0.016, h: 0.01 }], { sides: 7, ends: [0.01, 0.01] }), (_x, _y, _z, n) => (n.y < -0.2 ? BELLY : GREEN));
        k.add(sweep([{ at: [0, 0.006, 0], w: 0.022, h: 0.006 }, { at: [0, 0.006, 0.09], w: 0.008, h: 0.004 }], { sides: 5 }), 0xd8485a);
        both((s) => k.add(shape.cone(0.006, 0.024, 3), 0xfbf4e0, { x: s * 0.017, y: 0.008, z: 0.085 }));
      }));
    });
  });
}

const SET: EquipmentSet = {
  ...CAVALRY,
  gait: { walk: "fly", strike: "bite", own: { strike: swoop } },
  stance: { ...CAVALRY.stance, handR: [-0.5, -0.45, 0.42], handL: [-0.12, -0.62, 0.62] },
  dress: (banner) => ({ tunic: banner }),
  head: ORCS.own!.swordsmen!.head!,
  chest(k, f) {
    const { shoulder } = f.m;
    both((s) => {
      k.add(cap(0.068, 0.054, 7), STEEL, { x: s * shoulder.x * 1.04, y: shoulder.y + 0.01, rz: -s * 0.35, facet: true, shine: 0.7 });
      k.add(shape.cone(0.017, 0.07, 4), 0xf6ecd2, { x: s * (shoulder.x * 1.04 + 0.03), y: shoulder.y + 0.075, rz: -s * 0.45 });
    });
  },
  weapon: (k, f) => riderSpear(k, f.m, { wood: 0x8a5c38, long: 0.44, flag: f.banner, blade: 1.35 }),
};

export const wyvernRiders: Finished = {
  gait: SET.gait,
  wide: true,
  build(k, banner) {
    k.add(sweep(smooth(rings(TRUNK), 8), { sides: 12, ends: ["open", "open"] }), hide);
    k.part("neck", [0, 0.6, 0.18], () => {
      k.soft((_x, y) => (y - 0.57) / 0.14, () => {
        k.add(sweep(smooth(rings(NECK), 8), { sides: 10, ends: ["open", 0.02] }), hide);
        crest(k, NECK, [0, 0.05, 0.052, 0.05, 0.046].slice(1));
      });
      head(k);
    });
    k.part("tail", [0, 0.42, -0.23], () => {
      k.soft((_x, _y, z) => (-0.2 - z) / 0.14, () => {
        k.add(sweep(smooth(rings(TAIL), 6), { sides: 10, ends: ["open", "open"] }), hide);
        crest(k, TAIL, [0.05, 0.046, 0.042]);
      });
      k.part("tailEnd", [0, 0.31, -0.48], () => {
        k.soft((_x, y, z) => Math.hypot(y - 0.31, z + 0.48) / 0.1, () => k.add(sweep(smooth(rings(TAIL_END), 9), { sides: 8, ends: ["open", 0.004] }), hide));
        // The sting: a swollen bulb with a hooked point.
        k.add(sweep([{ at: [0, 0.53, -0.747], w: 0.017 }, { at: [0, 0.585, -0.735], w: 0.043 }, { at: [0, 0.64, -0.7], w: 0.036 }, { at: [0, 0.685, -0.64], w: 0.014 }, { at: [0, 0.68, -0.575], w: 0.001 }], { sides: 7, ends: ["open", "open"] }), (_x, _y, z) => (z > -0.68 ? HORN : STING), { shine: 0.3 });
      });
    });
    both((s) => {
      leg(k, s);
      wing(k, s);
    });
    // The owner's cloth over the back, held by two straps.
    const cloth = [-0.17, -0.09, 0, 0.08].map((z, i) => [1.75, 1.2, 0.6, 0, -0.6, -1.2, -1.75].map((a): V3 => { const w = [0.118, 0.13, 0.139, 0.142][i]!; const y = [0.435, 0.455, 0.478, 0.505][i]!; return [Math.sin(a) * w * 1.03, y + Math.cos(a) * w * 1.08 - (Math.abs(a) > 1.5 ? 0.07 : 0), z]; }));
    k.add(sheet(cloth, 0), (_x, y) => (y < 0.41 ? 0xc9a36a : banner), { crisp: true });
    k.group({ y: 0.602, z: -0.03, rx: -0.2 }, () => saddle(k, 0, 0, shade(0x7a5438, 1.1), 1.1));
    soldier(k, ORCS, SET, banner, { y: 0.618, z: -0.035, spread: 0.172 });
  },
};
