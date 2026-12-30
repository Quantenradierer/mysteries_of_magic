// The Rift Fiend (docs/art/models-3d.md, E): a floating lump of violet flesh that has too many of everything: eyes of all
// sizes, two mouths, and tentacles that each move by themselves.
import { type Kit, shape } from "../kit";
import { type Ring, sweep, type V3 } from "../shapes";
import { curve, envelope, TAU } from "../motion";
import type { Gait, PartName, Pose } from "../rig";
import { mix, spike } from "./chaos";

const FLESH = 0xa850ae;
const DEEP = 0x65307e;
const PALE = 0xf0b0b8;
const SUCKER = 0xc86a94;
const TIP = 0x4a2a78;
const LID = 0x7f3f92;
const GUM = 0xc23a5a;
const TOOTH = 0xf7efdc;
const WART = 0xf0b040;

/** The body: lumps that grow into each other. */
const LUMPS: readonly (readonly [x: number, y: number, z: number, r: number, tall: number])[] = [
  [0, 0.62, 0, 0.25, 0.9], [0.15, 0.7, -0.03, 0.155, 0.95], [-0.16, 0.66, 0.02, 0.16, 1], [0.03, 0.8, -0.05, 0.14, 0.85], [0.04, 0.52, -0.08, 0.2, 0.85], [-0.07, 0.75, 0.07, 0.13, 0.9], [0.13, 0.56, 0.08, 0.14, 0.9], [-0.1, 0.52, 0.09, 0.14, 0.8],
];

/** Mottled: dark folds, a rosy light on top, darker below. */
const flesh = (x: number, y: number, z: number, n: { y: number }): number => mix(mix(FLESH, DEEP, 0.4 + Math.sin(x * 26 + y * 17) * 0.4 + Math.cos(z * 29 - y * 21) * 0.35 - n.y * 0.5), 0xe07fb4, (n.y - 0.35) * 0.6);

/** An eye in its lids, looking along `way` (turns about y and x). */
function gaze(k: Kit, at: V3, r: number, ry: number, rx: number, iris: number, lid = 0.4): void {
  k.group({ x: at[0], y: at[1], z: at[2], ry, rx, s: r }, () => {
    k.add(shape.ball(1, r > 0.055 ? 10 : 7), 0xfff2da, { shine: 0.3 });
    k.add(shape.cone(0.6, 0.3, r > 0.055 ? 10 : 7), (_x, y) => (y > 0 ? 0xffd860 : iris), { z: 0.93, rx: Math.PI / 2, glow: true });
    k.add(sweep([{ at: [0, -0.3, 1.03], w: 0.07, h: 0.05 }, { at: [0, 0, 1.07], w: 0.17, h: 0.05 }, { at: [0, 0.3, 1.03], w: 0.07, h: 0.05 }], { sides: 5, ends: [0.08, 0.08] }), 0x1a0b12);
    // The lids: a hood over it, a roll under it.
    k.add(sweep([-1.25, -0.7, 0, 0.7, 1.25].map((a): Ring => ({ at: [Math.sin(a) * 1.0, 0.45 + (1 - lid) * 0.5 - Math.abs(a) * 0.34, Math.cos(a) * 0.72 + 0.08], w: 0.34, h: 0.4 })), { sides: 6, ends: [0.1, 0.1], side: [0, 1, 0] }), LID);
    k.add(sweep([-1.2, 0, 1.2].map((a): Ring => ({ at: [Math.sin(a) * 0.95, -0.72 + Math.abs(a) * 0.3, Math.cos(a) * 0.55 + 0.12], w: 0.26, h: 0.32 })), { sides: 5, ends: [0.1, 0.1], side: [0, 1, 0] }), FLESH);
  });
}

/** A mouth full of teeth, its middle at `at`, `wide` from corner to corner. */
function mouth(k: Kit, at: V3, wide: number, tall: number, ry: number, rz: number, teeth: number): void {
  k.group({ x: at[0], y: at[1], z: at[2], ry, rz }, () => {
    k.add(shape.ball(1, 8), 0x43102a, { s: [wide * 0.5, tall * 0.5, 0.05] });
    const rim = Array.from({ length: 11 }, (_, i): Ring => { const a = (i / 10) * TAU; return { at: [Math.cos(a) * wide * 0.52, Math.sin(a) * tall * 0.54, 0.018 - Math.abs(Math.cos(a)) * 0.03], w: 0.021, h: 0.023 }; });
    k.add(sweep(rim, { sides: 5, ends: ["open", "open"], side: [0, 0, 1] }), GUM);
    for (let i = 0; i < teeth; i++) {
      const u = ((i + 0.5) / teeth) * 2 - 1;
      const h = Math.sqrt(1 - u * u * 0.9) * tall * 0.5;
      const z = 0.045 - Math.abs(u) * 0.02;
      const long = tall * (0.36 + ((i * 5) % 3) * 0.05);
      spike(k, [u * wide * 0.47, h, z - 0.012], [u * wide * 0.44, h - long, z + 0.012], wide * 0.42 / teeth, TOOTH, 4);
      spike(k, [(u + 0.5 / teeth) * wide * 0.43, -h, z - 0.012], [(u + 0.5 / teeth) * wide * 0.41, -h + long * 0.8, z + 0.01], wide * 0.36 / teeth, TOOTH, 4);
    }
  });
}

interface Arm {
  names: readonly [PartName, PartName];
  root: V3;
  /** Where it points to, round the body: 0 is forward, a quarter turn is +x. */
  away: number;
  /** Its first slope, up or down, and how far it turns on its way, both in radians: it curls closer towards its tip. */
  slope: number;
  curl: number;
  long: number;
  w: number;
  /** Which way it bends when it writhes, in radians round the body. */
  way: number;
}
const TENTACLES: readonly Arm[] = [
  { names: ["x1", "x2"], root: [0.17, 0.66, 0.05], away: 1.2, slope: -0.1, curl: 4.6, long: 0.66, w: 0.06, way: 0.2 },
  { names: ["x3", "x4"], root: [-0.17, 0.62, 0.05], away: -1.15, slope: -0.55, curl: 4.9, long: 0.7, w: 0.062, way: 2.9 },
  { names: ["x5", "x6"], root: [0.12, 0.49, 0.1], away: 0.62, slope: -1.45, curl: 4.5, long: 0.96, w: 0.058, way: 1.1 },
  { names: ["x7", "x8"], root: [-0.1, 0.47, 0.11], away: -0.55, slope: -1.15, curl: 4.4, long: 0.6, w: 0.056, way: 2.0 },
  { names: ["x9", "x10"], root: [0.12, 0.5, -0.11], away: 2.2, slope: -0.95, curl: 4.5, long: 0.64, w: 0.056, way: -0.9 },
  { names: ["x11", "x12"], root: [-0.11, 0.5, -0.1], away: -2.35, slope: -0.6, curl: -4.2, long: 0.68, w: 0.058, way: -2.2 },
  { names: ["x13", "x14"], root: [0, 0.46, 0], away: -1.5, slope: -1.45, curl: 4.5, long: 0.92, w: 0.062, way: 1.6 },
  { names: ["x15", "x16"], root: [0.05, 0.82, -0.06], away: 0.5, slope: 1.75, curl: -4.7, long: 0.58, w: 0.05, way: -1.5 },
];

/** How many cross-sections a tentacle has, and at which of them its second part begins. */
const [STEPS, JOINT] = [13, 6] as const;

function tentacle(k: Kit, t: Arm): void {
  const [out, aside]: [V3, V3] = [[Math.sin(t.away), 0, Math.cos(t.away)], [Math.cos(t.away), 0, -Math.sin(t.away)]];
  const slope = (u: number): number => t.slope + t.curl * u ** 1.7;
  // Follow the slope in short steps.
  const line: V3[] = [t.root];
  let at = t.root;
  const fine = 8;
  for (let i = 1; i < STEPS; i++) {
    for (let j = 0; j < fine; j++) {
      const a = slope((i - 1 + (j + 0.5) / fine) / (STEPS - 1));
      const by = t.long / ((STEPS - 1) * fine);
      at = [at[0] + out[0] * Math.cos(a) * by, at[1] + Math.sin(a) * by, at[2] + out[2] * Math.cos(a) * by];
    }
    line.push(at);
  }
  const rings = line.map((p, i): Ring => { const u = i / (STEPS - 1); return { at: p, w: t.w * (1.4 * (1 - u) ** 1.15 + 0.16 + (i === 0 ? 0.15 : 0)) }; });
  const nearest = (x: number, y: number, z: number): number => line.reduce((best, p, i) => (Math.hypot(p[0] - x, p[1] - y, p[2] - z) < Math.hypot(line[best]![0] - x, line[best]![1] - y, line[best]![2] - z) ? i : best), 0);
  const paint = (x: number, y: number, z: number, n: { x: number; y: number; z: number }): number => {
    const i = nearest(x, y, z);
    const a = slope(i / (STEPS - 1));
    // The pale side, with a row of suckers, is the one it curls round.
    const inside = (-Math.sin(a) * (n.x * out[0] + n.z * out[2]) + Math.cos(a) * n.y) * Math.sign(t.curl);
    if (inside > 0.35) return i % 2 ? PALE : SUCKER;
    return mix(mix(FLESH, DEEP, i % 2 ? 0.75 : 0.1), TIP, (i - 7) * 0.14);
  };
  /** Rows of the middle line from `from` on, 0 to 1 over `over` steps. */
  const along = (from: number, over: number) => (x: number, y: number, z: number): number => {
    const i = Math.min(STEPS - 2, Math.max(0, nearest(x, y, z)));
    const [p, q] = [line[i]!, line[i + 1]!];
    const d: V3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    return (i + ((x - p[0]) * d[0] + (y - p[1]) * d[1] + (z - p[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2) - from) / over;
  };
  k.part(t.names[0], t.root, () => {
    k.soft(along(0, 2.5), () => k.add(sweep(rings.slice(0, JOINT + 1), { sides: 7, ends: ["open", "open"], side: aside }), paint, { shine: 0.12 }));
    k.part(t.names[1], line[JOINT]!, () => k.soft(along(JOINT, 2), () => k.add(sweep(rings.slice(JOINT), { sides: 7, ends: ["open", 0.008], side: aside }), paint, { shine: 0.12 })));
  });
}

export function riftFiend(k: Kit): void {
  LUMPS.forEach(([x, y, z, r, tall], i) => k.add(shape.ball(r, i === 0 ? 14 : 10), flesh, { shine: 0.12, x, y, z, s: [1, tall, 1], ry: i }));
  // Warts that glow, where they are seen.
  for (const [x, y, z, r] of [[0.235, 0.81, 0.045, 0.022], [0.265, 0.77, 0.045, 0.015], [-0.27, 0.77, 0.08, 0.02], [-0.02, 0.915, 0.015, 0.022], [-0.3, 0.6, -0.03, 0.021], [0.24, 0.62, -0.13, 0.024], [0.06, 0.66, -0.25, 0.026], [-0.12, 0.72, -0.17, 0.024], [-0.06, 0.55, -0.265, 0.02]] as const) k.add(shape.ball(r, 6), WART, { x, y, z, glow: true });
  gaze(k, [-0.105, 0.765, 0.175], 0.073, -0.25, -0.1, 0xd8342a, 0.5);
  gaze(k, [0.09, 0.79, 0.105], 0.057, 0.3, -0.25, 0xe88a1a, 0.35);
  gaze(k, [0.185, 0.665, 0.145], 0.047, 0.6, 0, 0xd8342a, 0.6);
  gaze(k, [-0.245, 0.625, 0.125], 0.042, -0.8, 0.05, 0x3aa86a, 0.3);
  gaze(k, [0.01, 0.89, 0.03], 0.034, 0.05, -0.6, 0x3aa86a, 0.3);
  gaze(k, [0.2, 0.79, -0.13], 0.045, 2.3, -0.2, 0xe88a1a, 0.4);
  gaze(k, [-0.15, 0.62, -0.2], 0.05, 3.7, 0, 0xd8342a, 0.4);
  k.part("jaw", [0, 0.55, 0.15], () => mouth(k, [-0.005, 0.56, 0.242], 0.27, 0.13, 0, 0.1, 6));
  mouth(k, [0.21, 0.525, 0.13], 0.11, 0.065, 0.95, -0.5, 4);
  for (const t of TENTACLES) tentacle(k, t);
}

/** All tentacles writhe: `a` is the phase, `k` how far. Each has its own time and its own direction. */
const writhe = (a: number, k: number): Pose =>
  Object.fromEntries(
    TENTACLES.flatMap(({ names, way }, i) => {
      const [s, t] = [Math.sin(a + i * 2.1) * k, Math.sin(a + i * 2.1 - 1.1) * k];
      const [c, d] = [Math.cos(way), Math.sin(way)];
      return [[names[0], { rz: c * s * 0.3, rx: -d * s * 0.3, ry: Math.cos(a + i * 1.3) * 0.12 * k }], [names[1], { rz: c * t * 0.5, rx: -d * t * 0.5, ry: t * 0.2 }]];
    }),
  ) as Pose;

/** `more` on top of `pose`, part by part. */
function plus(pose: Pose, more: Pose): Pose {
  const out: Pose = { ...pose };
  for (const [name, turn] of Object.entries(more) as [PartName, NonNullable<Pose[PartName]>][]) out[name] = { ...out[name], rx: (out[name]?.rx ?? 0) + (turn.rx ?? 0), ry: (out[name]?.ry ?? 0) + (turn.ry ?? 0), rz: (out[name]?.rz ?? 0) + (turn.rz ?? 0) };
  return out;
}

export const RIFT_FIEND_GAIT: Gait = {
  walk: "fly",
  strike: "bite",
  own: {
    walk: (at, cells, offset) => {
      const [a, k] = [(at + offset * 0.2) * TAU, envelope(at, cells, 0.25)];
      // It swims through the air: the arms trail and pull.
      return plus({ ...writhe(a, k), body: { y: Math.sin(a) * 0.035 * k, rx: 0.12 * k, rz: Math.sin(a * 0.5) * 0.06 * k } }, { x5: { rx: 0.35 * k }, x7: { rx: 0.35 * k }, x9: { rx: 0.3 * k }, x11: { rx: 0.3 * k }, x13: { rx: 0.4 * k } });
    },
    strike: (p) => {
      // The upper arms draw back and lash forward; the mouth gapes.
      const lash = curve(p, [[0, 0], [0.34, -0.7], [0.55, 1.1], [0.68, 1.0], [1, 0]]);
      const late = curve(p, [[0, 0], [0.4, -0.6], [0.6, 0.9], [0.72, 0.8], [1, 0]]);
      const gape = curve(p, [[0, 0], [0.4, 0.35], [0.56, 0.4], [0.68, -0.05], [1, 0]]);
      return plus({ ...writhe(p * TAU * 2, envelope(p, 1, 0.3) * 0.7), body: { z: lash * 0.07, rx: lash * 0.16 }, jaw: { s: 1 + gape } }, { x1: { ry: -lash * 1.0 }, x2: { ry: -late * 0.8 }, x3: { ry: lash * 1.0 }, x4: { ry: late * 0.8 }, x5: { rx: -Math.max(0, lash) * 0.9 }, x7: { rx: -Math.max(0, late) * 0.9 }, x13: { rx: -Math.max(0, lash) * 0.6 }, x15: { rx: lash * 0.7 }, x16: { rx: late * 0.6 } });
    },
    hit: (p) => {
      const k = curve(p, [[0, 0], [0.3, 1], [1, 0]]);
      return { ...writhe(p * TAU * 2, k * 0.9), body: { z: -k * 0.05, rx: -k * 0.2, s: 1 - k * 0.06 }, jaw: { s: 1 + k * 0.2 } };
    },
    idle: (p) => ({ ...writhe(p * TAU * 2, envelope(p, 1, 0.2)), body: { y: Math.sin(p * TAU * 2) * 0.02 * envelope(p, 1, 0.2) }, jaw: { s: 1 + Math.sin(p * Math.PI) ** 2 * 0.14 } }),
  },
};
