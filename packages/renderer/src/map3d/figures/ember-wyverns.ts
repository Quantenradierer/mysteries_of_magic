// Ember wyverns (docs/art/models-3d.md, D): small, thickset dragons of dark red with plum-coloured wings. Against the Great
// Drake: the body lies level, the neck is short, head and jaw are heavy, and embers show between the scales.
import { type Kit, shape } from "../kit";
import { curve } from "../motion";
import type { Pose } from "../rig";
import { type Ring, smooth, sweep, type V3 } from "../shapes";
import { mix } from "./body";
import type { Finished } from "./finished";
import { blend, leatherWing } from "./leather-wing";
import { flesh } from "./pelt";
import { both, shade } from "./soldier";

const HIDE = 0xa0343a;
const BACK = 0x54222e;
const BELLY = 0xd9ad72;
const HORN = 0xefe0bf;
const CREST = 0x4a2440;
const EMBER = 0xff8a2a;

const hide = (_x: number, _y: number, _z: number, n: { x: number; y: number; z: number }): number => blend(HIDE, BACK, (n.y - 0.3) * 1.9);

interface Spot { y: number; z: number; w: number; h: number }
const TRUNK: readonly Spot[] = [{ y: 0.4, z: -0.27, w: 0.09, h: 0.09 }, { y: 0.41, z: -0.19, w: 0.137, h: 0.13 }, { y: 0.415, z: -0.07, w: 0.158, h: 0.15 }, { y: 0.44, z: 0.06, w: 0.165, h: 0.162 }, { y: 0.485, z: 0.16, w: 0.15, h: 0.155 }, { y: 0.545, z: 0.235, w: 0.115, h: 0.12 }];
const NECK: readonly Spot[] = [{ y: 0.505, z: 0.18, w: 0.128, h: 0.132 }, { y: 0.575, z: 0.245, w: 0.105, h: 0.108 }, { y: 0.645, z: 0.285, w: 0.092, h: 0.09 }, { y: 0.71, z: 0.315, w: 0.086, h: 0.082 }];
const TAIL: readonly Spot[] = [{ y: 0.405, z: -0.2, w: 0.125, h: 0.12 }, { y: 0.39, z: -0.3, w: 0.094, h: 0.09 }, { y: 0.35, z: -0.4, w: 0.071, h: 0.068 }, { y: 0.325, z: -0.49, w: 0.052, h: 0.05 }, { y: 0.345, z: -0.575, w: 0.037, h: 0.036 }, { y: 0.41, z: -0.635, w: 0.024, h: 0.024 }];
const rings = (line: readonly Spot[]): Ring[] => line.map(({ y, z, w, h }) => ({ at: [0, y, z], w, h }));
const between = (line: readonly Spot[], t: number): Spot => {
  const p = t * (line.length - 1);
  const i = Math.min(line.length - 2, Math.floor(p));
  const [a, b, f] = [line[i]!, line[i + 1]!, p - i];
  return { y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, w: a.w + (b.w - a.w) * f, h: a.h + (b.h - a.h) * f };
};
/** Which way the belly looks at `t`, as a unit vector (y, z). */
const under = (line: readonly Spot[], t: number): readonly [number, number] => {
  const [a, b] = [between(line, Math.max(0, t - 0.08)), between(line, Math.min(1, t + 0.08))];
  const n = Math.hypot(b.y - a.y, b.z - a.z);
  return [-Math.abs(b.z - a.z) / n, ((b.y - a.y) / n) * Math.sign(b.z - a.z)];
};

/** Broad plates under the belly, embers glowing in the seams. */
function scutes(k: Kit, line: readonly Spot[], count: number, from: number, seams: boolean): void {
  const at = (t: number, grow: number): Ring => {
    const p = between(line, t);
    const [dy, dz] = under(line, t);
    return { at: [0, p.y + dy * p.h * 0.36, p.z + dz * p.h * 0.36], w: p.w * 0.74 * grow, h: p.h * 0.72 * grow };
  };
  for (let i = 0; i < count; i++) {
    const [a, b] = [from + (i / count) * (1 - from), from + ((i + 0.86) / count) * (1 - from)];
    k.add(sweep([at(a, 0.97), at(b, 1.03)], { sides: 9, ends: ["open", "open"] }), i % 2 ? BELLY : shade(BELLY, 0.9), { shine: 0.15 });
  }
  if (seams) k.add(sweep([0, 0.33, 0.66, 1].map((t) => at(from + t * (1 - from), 0.955)), { sides: 9, ends: ["open", "open"] }), EMBER, { glow: true });
}

/** Two-edged plates along the back. */
function crest(k: Kit, line: readonly Spot[], ts: readonly number[], size: (t: number) => number): void {
  for (const t of ts) {
    const p = between(line, t);
    const [dy, dz] = under(line, t);
    const s = size(t);
    k.add(shape.cone(s * 0.55, s * 1.5, 4), CREST, { y: p.y - dy * (p.h + s * 0.5), z: p.z - dz * (p.h + s * 0.5), rx: Math.atan2(-dz, -dy) - 0.45, s: [0.45, 1, 1], facet: true });
  }
}

function claws(k: Kit, at: V3, tilt: number): void {
  k.group({ x: at[0], y: at[1], z: at[2], rx: tilt }, () => {
    k.add(sweep([{ at: [0, 0, -0.035], w: 0.036, h: 0.03 }, { at: [0, 0, 0.02], w: 0.05, h: 0.033 }, { at: [0, -0.006, 0.05], w: 0.046, h: 0.024 }], { sides: 8, ends: [0.01, 0.012], square: 2.5 }), HIDE);
    for (const i of [-1, 0, 1]) k.add(sweep([{ at: [i * 0.03, 0, 0.052], w: 0.0145 }, { at: [i * 0.036, -0.004, 0.084], w: 0.011 }, { at: [i * 0.038, -0.03, 0.106], w: 0.001 }], { sides: 5, ends: ["open", "open"] }), HORN, { shine: 0.35 });
  });
}

function legs(k: Kit, s: 1 | -1): void {
  const [hip, knee, ankle]: V3[] = [[s * 0.1, 0.39, -0.16], [s * 0.168, 0.25, -0.095], [s * 0.16, 0.12, -0.19]];
  k.part(s > 0 ? "legBL" : "legBR", hip!, () => {
    k.add(flesh([{ at: [s * 0.085, 0.45, -0.18], w: 0.05, h: 0.07 }, { at: [s * 0.13, 0.36, -0.15], w: 0.073, h: 0.1 }, { at: knee!, w: 0.045, h: 0.05 }], 5, { sides: 9, ends: [0.02, 0.02] }), hide);
    k.part(s > 0 ? "shinBL" : "shinBR", knee!, () => {
      k.add(sweep([{ at: knee!, w: 0.046, h: 0.048 }, { at: mix(knee!, ankle!, 0.5), w: 0.045, h: 0.047 }, { at: ankle!, w: 0.034 }, { at: [s * 0.16, 0.075, -0.175], w: 0.034 }], { sides: 8, ends: [0.012, 0.01] }), HIDE);
      claws(k, [s * 0.16, 0.055, -0.155], 0.18);
    });
  });
  const [shoulder, elbow, wrist]: V3[] = [[s * 0.125, 0.45, 0.13], [s * 0.19, 0.31, 0.105], [s * 0.18, 0.185, 0.185]];
  k.part(s > 0 ? "legL" : "legR", shoulder!, () => {
    k.add(flesh([{ at: [s * 0.108, 0.5, 0.13], w: 0.045, h: 0.062 }, { at: [s * 0.152, 0.41, 0.12], w: 0.06, h: 0.076 }, { at: elbow!, w: 0.04 }], 5, { sides: 9, ends: [0.02, 0.018] }), hide);
    k.part(s > 0 ? "shinL" : "shinR", elbow!, () => {
      k.add(sweep([{ at: elbow!, w: 0.04 }, { at: mix(elbow!, wrist!, 0.5), w: 0.042 }, { at: wrist!, w: 0.033 }], { sides: 8, ends: [0.012, 0.01] }), HIDE);
      claws(k, [wrist![0], wrist![1] - 0.02, wrist![2] + 0.022], 0.5);
    });
  });
}

function head(k: Kit): void {
  k.part("head", [0, 0.71, 0.31], () => k.group({ y: 0.745, z: 0.33, rx: 0.16, s: 1.08 }, () => {
    k.add(sweep([{ at: [0, -0.01, -0.07], w: 0.07, h: 0.066 }, { at: [0, 0.014, -0.01], w: 0.096, h: 0.078 }, { at: [0, 0.012, 0.055], w: 0.088, h: 0.064 }, { at: [0, 0.002, 0.115], w: 0.068, h: 0.045 }, { at: [0, 0.002, 0.175], w: 0.066, h: 0.042 }, { at: [0, -0.002, 0.208], w: 0.05, h: 0.03 }], { sides: 11, ends: [0.01, 0.01], square: 2.7 }), hide);
    both((s) => {
      // Heavy brows over the eyes, nostrils on a bump, thick horns swept back, spikes at the cheeks.
      k.add(sweep([{ at: [s * 0.03, 0.06, 0.106], w: 0.013 }, { at: [s * 0.068, 0.073, 0.058], w: 0.0215 }, { at: [s * 0.092, 0.064, -0.01], w: 0.011 }], { sides: 5, ends: [0.006, 0.012] }), BACK);
      k.add(shape.rock(0.021), 0xffd034, { x: s * 0.0775, y: 0.038, z: 0.066, s: [0.6, 0.85, 1.15], glow: true });
      k.add(shape.box(0.006, 0.026, 0.008), 0x1a0b08, { x: s * 0.0905, y: 0.037, z: 0.069, ry: s * 0.25 });
      k.add(shape.ball(0.019, 6), HIDE, { x: s * 0.032, y: 0.036, z: 0.184 });
      k.add(shape.gem(0.011), 0x2a0e0a, { x: s * 0.036, y: 0.039, z: 0.202 });
      k.add(sweep([{ at: [s * 0.052, 0.062, -0.03], w: 0.034 }, { at: [s * 0.088, 0.112, -0.078], w: 0.03 }, { at: [s * 0.112, 0.138, -0.145], w: 0.022 }, { at: [s * 0.108, 0.186, -0.205], w: 0.001 }], { sides: 7, ends: ["open", "open"] }), (_x, y) => (y < 0.085 ? shade(HORN, 0.72) : HORN), { shine: 0.3 });
      k.add(sweep([{ at: [s * 0.08, 0.004, -0.02], w: 0.022 }, { at: [s * 0.122, 0.0, -0.06], w: 0.015 }, { at: [s * 0.146, 0.014, -0.112], w: 0.001 }], { sides: 5, ends: ["open", "open"] }), HORN, { shine: 0.3 });
      for (const [x, z, h] of [[0.061, 0.115, 0.03], [0.058, 0.155, 0.024], [0.034, 0.198, 0.036]] as const) k.add(shape.cone(0.0105, h, 4), 0xf7efdc, { x: s * x, y: -0.036 - h * 0.25, z, rx: Math.PI });
    });
    k.add(shape.cone(0.02, 0.06, 5), HORN, { y: 0.058, z: 0.16, rx: 0.2, shine: 0.3 });
    k.add(sweep([{ at: [0, -0.034, 0.02], w: 0.052, h: 0.016 }, { at: [0, -0.034, 0.12], w: 0.045, h: 0.011 }, { at: [0, -0.034, 0.175], w: 0.03, h: 0.005 }], { sides: 6 }), EMBER, { glow: true });
    k.part("jaw", [0, -0.03, -0.01], () => k.group({ y: -0.034, rx: 0.26 }, () => {
      k.add(sweep([{ at: [0, -0.012, -0.03], w: 0.076, h: 0.034 }, { at: [0, -0.022, 0.05], w: 0.073, h: 0.033 }, { at: [0, -0.022, 0.13], w: 0.062, h: 0.029 }, { at: [0, -0.014, 0.195], w: 0.05, h: 0.022 }], { sides: 9, ends: [0.01, 0.012], square: 2.7 }), (_x, _y, _z, n) => (n.y < -0.4 ? BELLY : HIDE));
      // Two tusks stand up from the lower jaw.
      both((s) => k.add(sweep([{ at: [s * 0.046, 0, 0.172], w: 0.0135 }, { at: [s * 0.054, 0.036, 0.18], w: 0.01 }, { at: [s * 0.05, 0.066, 0.176], w: 0.001 }], { sides: 5, ends: ["open", "open"] }), HORN));
      k.add(shape.cone(0.02, 0.055, 5), CREST, { y: -0.062, z: 0.13, rx: 2.75 });
    }));
  }));
}

/** It draws back and breathes fire at once (the flame flies in the first half), then lunges and snaps. */
function scorch(p: number): Pose {
  const breath = curve(p, [[0, 0], [0.1, 1], [0.36, 0.9], [0.46, 0]]);
  const lunge = curve(p, [[0, 0], [0.1, -0.12], [0.3, 0.1], [0.4, -0.35], [0.57, 0.7], [0.7, 0.6], [1, 0]]);
  const up = curve(p, [[0, 0], [0.36, 0.5], [0.6, -0.45], [1, 0]]);
  return {
    body: { rx: lunge * 0.3, y: curve(p, [[0, 0], [0.38, 0.06], [0.58, -0.03], [1, 0]]) },
    neck: { rx: lunge * 0.7 + breath * 0.18 },
    head: { rx: -lunge * 0.6 - breath * 0.2 },
    jaw: { rx: Math.max(breath * 0.5, curve(p, [[0.36, 0], [0.5, 0.55], [0.6, -0.15], [0.72, -0.12], [1, 0]])) },
    wingL: { rz: up }, wingR: { rz: -up }, tipL: { rz: up * 0.6 }, tipR: { rz: -up * 0.6 },
    legL: { rx: -Math.max(0, lunge) * 0.9 }, legR: { rx: -Math.max(0, lunge) * 0.9 },
    tail: { rx: -lunge * 0.35 },
    tailEnd: { rx: -lunge * 0.3 },
  };
}

function build(k: Kit): void {
  k.add(sweep(smooth(rings(TRUNK), 8), { sides: 13, ends: [0.02, "open"] }), hide);
  scutes(k, TRUNK, 6, 0.06, true);
  crest(k, TRUNK, [0.1, 0.3, 0.5, 0.7, 0.9], () => 0.072);
  k.part("neck", [0, 0.52, 0.2], () => {
    k.soft((_x, y) => (y - 0.5) / 0.13, () => {
      k.add(sweep(rings(NECK), { sides: 12, ends: ["open", 0.02] }), hide);
      scutes(k, NECK, 4, 0, true);
      crest(k, NECK, [0.3, 0.68], () => 0.066);
    });
    head(k);
  });
  k.part("tail", [0, 0.4, -0.25], () => {
    k.soft((_x, _y, z) => (-0.21 - z) / 0.12, () => {
      k.add(sweep(smooth(rings(TAIL.slice(0, 4)), 6), { sides: 10, ends: ["open", "open"] }), hide);
      crest(k, TAIL.slice(0, 4), [0.35, 0.62, 0.9], (t) => 0.07 - t * 0.018);
    });
    k.part("tailEnd", [0, 0.33, -0.46], () => {
      k.soft((_x, _y, z) => (-0.43 - z) / 0.1, () => k.add(sweep(smooth(rings(TAIL.slice(2)), 7), { sides: 9, ends: ["open", 0.01] }), hide));
      // A broad arrowhead.
      k.group({ y: 0.415, z: -0.638, rx: -0.62 }, () => k.add(sweep([{ at: [0, -0.01, 0], w: 0.02, h: 0.016 }, { at: [0, 0.024, 0], w: 0.098, h: 0.018 }, { at: [0, 0.07, 0], w: 0.062, h: 0.016 }, { at: [0, 0.155, 0], w: 0.002 }], { sides: 4, ends: [0, "open"] }), CREST, { facet: true }));
    });
  });
  both((s) => {
    legs(k, s);
    leatherWing(k, s, {
      root: [0.12, 0.545, 0.03], elbow: [0.27, 0.79, -0.07], wrist: [0.4, 0.96, 0.05],
      tips: [[0.72, 1.17, -0.05], [0.86, 0.9, -0.17], [0.79, 0.62, -0.27], [0.52, 0.45, -0.32]], foot: [0.11, 0.46, -0.2],
      arm: 0.054, finger: 0.018, bone: BACK, skin: [0x6a3a6c, 0xb4607c], claw: HORN, cut: 0.22, bow: 0.05,
    });
  });
}

export const emberWyverns: Finished = { gait: { walk: "fly", strike: "bite", own: { strike: scorch } }, build, plain: true, wide: true };
