// The Storm Drake (docs/art/models-3d.md, E): a long, slender dragon that hangs in the air like a ribbon. Feathers instead of
// skin on narrow, swept wings, a feathered crest, whiskers, and a tail as long as the rest of it that ends in a fan.
import { type Kit, shape } from "../kit";
import { add, curve, drawnBack, envelope, letGo, poseOf, TAU } from "../motion";
import type { Gait, Pose } from "../rig";
import { sheet, sweep, type V3 } from "../shapes";
import type { Finished } from "./finished";
import { both } from "./soldier";
import { between, blend, flow, type Knot } from "./sorcery";

const HIDE = 0x8fc2f6;
const BACK = 0x4a86d4;
const BELLY = 0xeef5fb;
const FEATHER = 0xa6d2fb;
const WHITE = 0xfafdff;
const HORN = 0xe9dfc4;
const GOLDEN = 0xffcf4a;

const TRUNK: readonly Knot[] = [[0, 0.5, -0.3, 0.075, 0.08], [0, 0.505, -0.2, 0.1, 0.108], [0, 0.53, -0.06, 0.112, 0.128], [0, 0.575, 0.08, 0.122, 0.145], [0, 0.63, 0.2, 0.1, 0.118], [0, 0.69, 0.28, 0.078, 0.086]];
const NECK: readonly Knot[] = [[0, 0.64, 0.22, 0.095, 0.112], [0, 0.71, 0.3, 0.074, 0.08], [0, 0.81, 0.34, 0.063, 0.066], [0, 0.915, 0.325, 0.056, 0.058], [0, 1.0, 0.335, 0.054, 0.055], [0, 1.05, 0.385, 0.05, 0.05]];
const TAIL: readonly Knot[] = [[0, 0.505, -0.22, 0.096, 0.102], [0, 0.49, -0.34, 0.072, 0.076], [0, 0.42, -0.47, 0.057, 0.06], [0, 0.335, -0.6, 0.046, 0.048], [0, 0.29, -0.75, 0.037, 0.038], [0, 0.32, -0.9, 0.029, 0.03], [0, 0.42, -1.02, 0.021, 0.022], [0, 0.52, -1.1, 0.014, 0.014]];
/** Rings of the tail where its two joints are. */
const [STEPS, BEND] = [24, 10];

const flying = (motion: Parameters<typeof poseOf>[1]): Pose => poseOf({ walk: "fly", strike: "bite" }, motion);
const BREATH: Gait = { walk: "fly", strike: "bite", before: "breathe" };
const GAIT: Gait = {
  walk: "fly",
  strike: "bite",
  before: "breathe",
  own: {
    // Slow, deep beats, and a wave that runs through the whole length of it.
    walk: (at, cells, offset) => {
      const [k, a] = [envelope(at, cells, 0.3), (at + offset * 0.2) * TAU];
      return add(flying({ walk: { at, cells } }), { chest: {}, neck: { rx: Math.sin(a) * 0.08 * k }, tail: { rx: Math.sin(a - 1) * 0.16 * k }, tailEnd: { rx: Math.sin(a - 2) * 0.24 * k }, x1: { rx: Math.sin(a - 3) * 0.3 * k } });
    },
    // The storm gathers between its teeth, and the tail whips as it breaks loose.
    before: (p) => {
      const whip = letGo(p) * 0.3 - drawnBack(p) * 0.25;
      return add(poseOf(BREATH, { before: p }), { tail: { rx: -whip }, tailEnd: { rx: -whip * 0.8 }, x1: { rx: -whip * 0.7 }, spark: { s: 1 + drawnBack(p) * 2.4 + letGo(p) } });
    },
    strike: (p) => {
      const whip = curve(p, [[0, 0], [0.34, -0.25], [0.58, 0.35], [1, 0]]);
      return add(flying({ strike: p }), { neck: { rx: curve(p, [[0, 0], [0.34, -0.18], [0.56, 0.22], [1, 0]]) }, tail: { rx: -whip }, tailEnd: { rx: -whip * 0.8 }, x1: { rx: -whip * 0.7 }, spark: { s: curve(p, [[0, 1], [0.45, 2.3], [0.7, 1.4], [1, 1]]) } });
    },
  },
};

const hide = (_x: number, _y: number, _z: number, n: { y: number; z: number }): number => (n.y < -0.35 ? blend(HIDE, BELLY, (-n.y - 0.35) * 4) : blend(HIDE, BACK, (n.y - 0.35) * 1.8));
/** The neck stands upright: its pale side is the front. */
const throat = (_x: number, _y: number, _z: number, n: { x: number; y: number; z: number }): number => blend(blend(HIDE, BACK, (-n.z - 0.2) * 1.5), BELLY, (n.z - 0.3) * 4);

/**
 * One feather from `root` to `tip`: a pointed blade, folded along its quill, `out` to its sides. Without
 * `thick` it casts no shadow: enough for what lies on the wing or the body.
 */
function feather(k: Kit, root: V3, tip: V3, out: V3, w: number, colour: (t: number) => number, thick = 0): void {
  const long = Math.hypot(tip[0] - root[0], tip[1] - root[1], tip[2] - root[2]);
  const rows = ([[0, 0.55], [0.4, 1], [0.84, 0.76], [1, 0.04]] as const).map(([t, f]) => {
    const [x, y, z] = between(root, tip, t);
    return [-1, 0, 1].map((e): V3 => [x + out[0] * e * w * f, y + out[1] * e * w * f + (e === 0 ? w * 0.22 : 0), z + out[2] * e * w * f]);
  });
  k.add(sheet(rows, thick), (x, y, z) => colour(Math.hypot(x - root[0], y - root[1], z - root[2]) / long), { thin: 0.5 });
}

function wing(k: Kit, s: 1 | -1): void {
  const at = (x: number, y: number, z: number): V3 => [s * x, y, z];
  const [root, elbow, wrist, end] = [at(0.085, 0.68, 0.14), at(0.27, 0.86, 0.03), at(0.46, 1.03, 0.12), at(0.66, 1.14, 0.06)];
  const tone = (from: number) => (t: number): number => (t < 0.3 ? blend(BACK, FEATHER, from + t) : t > 0.72 ? 0xf6fcff : blend(FEATHER, 0xc8e6ff, (t - 0.3) * 2));
  const cover = (t: number): number => blend(FEATHER, WHITE, t * 0.9 - 0.1);
  const row = (n: number, build: (t: number) => void): void => {
    for (let i = 0; i < n; i++) build(n === 1 ? 0 : i / (n - 1));
  };
  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    k.add(sweep(flow([[s * 0.04, 0.63, 0.13, 0.05, 0.055], [s * 0.15, 0.755, 0.08, 0.042, 0.05], [...elbow, 0.03] as unknown as Knot, [...wrist, 0.026] as unknown as Knot], 9), { sides: 8, ends: [0.01, 0.014], side: [0, 0, 1] }), (_x, _y, _z, n) => blend(HIDE, BACK, n.y));
    // The feathers of the arm hang down and back, each lapping over the next.
    row(6, (t) => {
      const from = t < 0.5 ? between(root, elbow, t * 2) : between(elbow, wrist, t * 2 - 1);
      feather(k, from, [from[0] + s * (0.02 + t * 0.12), from[1] - 0.24 - t * 0.09, from[2] - 0.2 - t * 0.1], [s * 0.85, 0.35, 0.35], 0.056, tone(0.2), 0.006);
    });
    row(5, (t) => {
      const from = t < 0.5 ? between(root, elbow, t * 2) : between(elbow, wrist, t * 2 - 1);
      feather(k, [from[0] + s * 0.01, from[1] + 0.022, from[2] + 0.022], [from[0] + s * (0.03 + t * 0.06), from[1] - 0.1 - t * 0.03, from[2] - 0.075], [s * 0.85, 0.4, 0.3], 0.05, cover);
    });
    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      k.add(sweep(flow([[...wrist, 0.027] as unknown as Knot, [...between(wrist, end, 0.55), 0.022] as unknown as Knot, [...end, 0.01] as unknown as Knot], 5), { sides: 7, ends: [0.012, 0.01], side: [0, 0, 1] }), HIDE);
      // The long feathers of the hand spread like fingers, up and out to the tip.
      row(8, (t) => {
        const from = between(wrist, end, t * 0.98);
        const a = -1.25 + t * 1.75;
        const long = 0.38 + Math.sin(t * 2.2) * 0.12;
        feather(k, from, [from[0] + s * Math.cos(a) * long, from[1] + Math.sin(a) * long * 0.9, from[2] - 0.2 + t * 0.03], [s * -Math.sin(a) * 0.9, Math.cos(a) * 0.9, 0.3], 0.05, tone(0.35), 0.006);
      });
      row(5, (t) => {
        const from = between(wrist, end, t * 0.95);
        const a = -1.1 + t * 1.4;
        feather(k, [from[0], from[1] + 0.012, from[2] + 0.024], [from[0] + s * Math.cos(a) * 0.17, from[1] + Math.sin(a) * 0.17, from[2] - 0.05], [s * -Math.sin(a) * 0.9, Math.cos(a) * 0.9, 0.3], 0.046, cover);
      });
    });
  });
}

/** Legs drawn up under the body, with slim claws. */
function leg(k: Kit, s: 1 | -1, front: boolean): void {
  const [hip, knee, foot]: [V3, V3, V3] = front ? [[s * 0.095, 0.55, 0.14], [s * 0.15, 0.4, 0.09], [s * 0.14, 0.3, 0.2]] : [[s * 0.08, 0.48, -0.2], [s * 0.145, 0.32, -0.13], [s * 0.13, 0.17, -0.25]];
  const w = front ? 0.042 : 0.055;
  k.part(front ? (s > 0 ? "legL" : "legR") : s > 0 ? "legBL" : "legBR", hip, () => {
    k.add(sweep([{ at: hip, w, h: w * 1.3 }, { at: between(hip, knee, 0.5), w: w * 1.02, h: w * 1.25 }, { at: knee, w: w * 0.6 }], { sides: 8, ends: [0.02, 0.015] }), HIDE);
    k.part(front ? (s > 0 ? "shinL" : "shinR") : s > 0 ? "shinBL" : "shinBR", knee, () => {
      k.add(sweep([{ at: knee, w: w * 0.6 }, { at: between(knee, foot, 0.45), w: w * 0.58 }, { at: foot, w: w * 0.44 }], { sides: 7, ends: [0.01, 0.01] }), HIDE);
      if (!front) feather(k, between(knee, foot, 0.4), [s * 0.15, 0.27, -0.42], [0.2, 0.8, 0.5], 0.03, cover0);
      k.group({ x: foot[0], y: foot[1], z: foot[2], rx: front ? 0.7 : 0.75, ry: s * 0.15, s: front ? 0.9 : 1.15 }, () => {
        k.add(shape.ball(0.03, 7), HIDE, { s: [1.05, 0.8, 1.15] });
        for (const a of [-0.5, 0, 0.5, Math.PI]) {
          const [x, z] = [Math.sin(a), Math.cos(a)];
          k.add(sweep([{ at: [x * 0.01, 0, z * 0.01], w: 0.017 }, { at: [x * 0.06, 0.008, z * 0.06], w: 0.014 }, { at: [x * 0.08, 0, z * 0.08], w: 0.011 }], { sides: 5, ends: ["open", 0.004] }), HIDE);
          k.add(sweep([{ at: [x * 0.075, 0.002, z * 0.075], w: 0.012 }, { at: [x * 0.105, -0.006, z * 0.105], w: 0.008 }, { at: [x * 0.12, -0.034, z * 0.12], w: 0.001 }], { sides: 4, ends: ["open", 0.001] }), HORN, { shine: 0.3 });
        }
      });
    });
  });
}
const cover0 = (t: number): number => blend(FEATHER, WHITE, t);

function head(k: Kit): void {
  k.part("head", [0, 1.03, 0.37], () => {
    k.group({ y: 1.06, z: 0.42, rx: 0.12, s: 1.5 }, () => {
      // Long and narrow, the snout drawn out like a heron's.
      k.add(sweep(flow([[0, -0.006, -0.05, 0.036, 0.036], [0, 0.01, 0, 0.05, 0.044], [0, 0.008, 0.05, 0.042, 0.035], [0, -0.002, 0.11, 0.026, 0.021], [0, -0.005, 0.165, 0.02, 0.015]], 9), { sides: 10, ends: [0.01, 0.008], square: 2.2 }), (_x, _y, _z, n) => blend(HIDE, BACK, n.y * 1.4 - 0.5));
      both((s) => {
        k.add(shape.ball(0.012, 8), GOLDEN, { x: s * 0.04, y: 0.022, z: 0.045, s: [0.7, 0.9, 1.3], glow: true });
        k.add(shape.box(0.004, 0.017, 0.006), 0x101828, { x: s * 0.0475, y: 0.022, z: 0.049, ry: s * 0.3 });
        k.add(sweep([{ at: [s * 0.018, 0.034, 0.085], w: 0.006 }, { at: [s * 0.039, 0.043, 0.04], w: 0.011 }, { at: [s * 0.054, 0.046, -0.02], w: 0.004 }], { sides: 5, ends: [0.003, 0.004] }), BELLY);
        // Slim horns, almost straight, laid back.
        k.add(sweep(flow([[s * 0.026, 0.038, -0.015, 0.014], [s * 0.038, 0.072, -0.085, 0.0115], [s * 0.048, 0.088, -0.165, 0.007], [s * 0.05, 0.12, -0.245, 0.001]], 8), { sides: 6, ends: ["open", 0.001] }), HORN, { shine: 0.3 });
        // Feathers behind the cheek, and whiskers that trail from the snout.
        for (const [y, z, l] of [[0.02, -0.02, 1], [-0.005, -0.015, 0.85], [-0.028, -0.005, 0.65]] as const) feather(k, [s * 0.04, y, z], [s * (0.04 + 0.075 * l), y + (y + 0.005) * 1.8, z - 0.13 * l], [0, 1, 0], 0.017, cover0);
        k.add(sweep(flow([[s * 0.018, -0.006, 0.155, 0.005], [s * 0.06, -0.03, 0.15, 0.0048], [s * 0.1, -0.055, 0.09, 0.0042], [s * 0.125, -0.05, 0.01, 0.001]], 7), { sides: 4, ends: ["open", 0.001], side: [0, 1, 0] }), WHITE);
        for (const z of [0.09, 0.125, 0.158]) k.add(shape.cone(0.0055, 0.02, 4), WHITE, { x: s * (0.027 - (z - 0.09) * 0.14), y: -0.022, z, rx: Math.PI });
      });
      k.part("jaw", [0, -0.014, 0.0], () => k.group({ y: -0.016, rx: 0.26 }, () => k.add(sweep([{ at: [0, -0.006, -0.02], w: 0.036, h: 0.017 }, { at: [0, -0.01, 0.05], w: 0.029, h: 0.014 }, { at: [0, -0.008, 0.115], w: 0.018, h: 0.009 }, { at: [0, -0.006, 0.145], w: 0.012, h: 0.007 }], { sides: 8, ends: [0.01, 0.006] }), (_x, _y, _z, n) => (n.y > 0.4 ? 0xd98a9a : BELLY))));
      // A spark of the storm between the teeth.
      k.part("spark", [0, -0.024, 0.13], () => {
        k.add(shape.rock(0.012, 1), 0xffffff, { y: -0.026, z: 0.13, glow: true });
        for (let i = 0; i < 3; i++) k.add(shape.cone(0.006, 0.05, 3), 0x9fe4ff, { y: -0.026, z: 0.13, rz: i * 2.09 + 0.5, rx: i, glow: true });
      });
    });
  });
}

/** A row of feathers along the back that stand up and lie back. */
function crest(k: Kit, line: readonly Knot[], from: number, to: number, n: number, size: number): void {
  const rings = flow(line, n * 2);
  for (let i = from; i < Math.min(n, to); i++) {
    const [r, q] = [rings[i * 2]!, rings[i * 2 + 1]!];
    const [dy, dz] = [q.at[1] - r.at[1], q.at[2] - r.at[2]];
    const len = Math.hypot(dy, dz);
    // Along the line towards the tail, and away from it on the side of the back.
    const [ty, tz] = dz > 0 || dy > 0.7 * len ? [-dy / len, -dz / len] : [dy / len, dz / len];
    const [uy, uz] = [-tz, ty];
    const y = r.at[1] + uy * (r.h ?? r.w) * 0.8;
    const z = r.at[2] + uz * (r.h ?? r.w) * 0.8;
    feather(k, [0, y, z], [0, y + (ty * 0.75 + uy * 0.75) * size, z + (tz * 0.75 + uz * 0.75) * size], [0, uy * 0.4 - ty * 0.4, uz * 0.4 - tz * 0.4], size * 0.24, (t) => blend(BACK, WHITE, t * 1.5 - 0.35));
  }
}

function build(k: Kit): void {
  k.add(sweep(flow(TRUNK, 10), { sides: 11, ends: ["open", "open"] }), hide);
  crest(k, TRUNK, 0, 5, 5, 0.11);
  k.part("neck", [0, 0.68, 0.25], () => {
    k.soft((_x, y) => (y - 0.64) / 0.14, () => {
      k.add(sweep(flow(NECK, 12), { sides: 11, ends: ["open", 0.02] }), throat);
      crest(k, NECK, 1, 6, 6, 0.12);
    });
    head(k);
  });
  k.part("tail", [0, 0.5, -0.27], () => {
    const rings = flow(TAIL, STEPS);
    const piece = (from: number, to: number, sides: number, last = false): void => void k.add(sweep(rings.slice(from, to + 1), { sides, ends: ["open", last ? 0.008 : "open"] }), hide);
    const past = (ring: number) => (_x: number, y: number, z: number): number => {
      const [p, q] = [rings[ring]!.at, rings[ring + 1]!.at];
      return ((y - p[1]) * (q[1] - p[1]) + (z - p[2]) * (q[2] - p[2])) / Math.hypot(q[1] - p[1], q[2] - p[2]) / 0.12;
    };
    k.soft((_x, _y, z) => (-0.22 - z) / 0.14, () => {
      piece(0, BEND, 10);
      crest(k, TAIL, 1, 4, 9, 0.09);
    });
    k.part("tailEnd", rings[BEND]!.at, () => {
      k.soft(past(BEND), () => {
        piece(BEND, 17, 8);
        crest(k, TAIL, 4, 6, 9, 0.075);
      });
      k.part("x1", rings[17]!.at, () => {
        k.soft(past(17), () => piece(17, STEPS, 7, true));
        // The fan at the end of the tail.
        for (const [a, long] of [[-1.05, 0.2], [-0.55, 0.27], [0, 0.32], [0.55, 0.27], [1.05, 0.2]] as const) feather(k, [Math.sin(a) * 0.01, 0.49, -1.075], [Math.sin(a) * long, 0.49 + Math.cos(a) * long * 0.8, -1.075 - Math.cos(a) * long * 0.62], [Math.cos(a), -Math.sin(a) * 0.8, Math.sin(a) * 0.6], 0.05, (t) => (t > 0.75 ? BACK : blend(FEATHER, WHITE, t * 1.4)), 0.006);
      });
    });
  });
  both((s) => {
    wing(k, s);
    leg(k, s, true);
    leg(k, s, false);
  });
}

export const stormDrake: Finished = { gait: GAIT, build, plain: true, wide: true };
