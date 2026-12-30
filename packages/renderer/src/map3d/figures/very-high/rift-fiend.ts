// Very-high-detail Rift Fiend: ~8x geometric resolution of high-detail Rift Fiend,
// with 64-sided fold-and-vein-sculpted flesh lumps, bony spurs, cratered glowing amber warts,
// 7 multi-lidded gaze eyes with 36-sided irises & slit pupils, 2 toothy maws with forked tongue,
// inner denticles & saliva strands, and 8 36-sided coiling tentacles with 24-sided cup suckers.
import { BufferAttribute, Matrix4, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from "three";
import { finished } from "..";
import { type Kit, shape } from "../../kit";
import { TAU } from "../../motion";
import type { PartName } from "../../rig";
import { lathe, type Ring, smooth, sweep, type V3 } from "../../shapes";
import { mix } from "../chaos";
import type { Finished } from "../finished";
import { shade } from "../soldier";

const base = finished("rift-fiend")!;

const FLESH = 0xa850ae;
const DEEP = 0x65307e;
const PALE = 0xf0b0b8;
const SUCKER = 0xc86a94;
const TIP = 0x4a2a78;
const LID = 0x7f3f92;
const GUM = 0xc23a5a;
const TOOTH = 0xf7efdc;
const WART = 0xf0b040;
const BONE = 0xd8cdb4;

const LUMPS: readonly (readonly [x: number, y: number, z: number, r: number, tall: number])[] = [
  [0, 0.62, 0, 0.25, 0.9],
  [0.15, 0.7, -0.03, 0.155, 0.95],
  [-0.16, 0.66, 0.02, 0.16, 1],
  [0.03, 0.8, -0.05, 0.14, 0.85],
  [0.04, 0.52, -0.08, 0.2, 0.85],
  [-0.07, 0.75, 0.07, 0.13, 0.9],
  [0.13, 0.56, 0.08, 0.14, 0.9],
  [-0.1, 0.52, 0.09, 0.14, 0.8],
];

const fleshPaint = (x: number, y: number, z: number, n: { y: number }): number =>
  mix(
    mix(FLESH, DEEP, 0.4 + Math.sin(x * 26 + y * 17) * 0.4 + Math.cos(z * 29 - y * 21) * 0.35 - n.y * 0.5),
    0xe07fb4,
    (n.y - 0.35) * 0.6,
  );

/** A high-resolution sculpted organic lump with muscular folds, secondary ripples, and dark crease shading. */
function organicLump(k: Kit, x: number, y: number, z: number, r: number, tall: number, seed: number): void {
  const g = new SphereGeometry(r, seed === 0 ? 64 : 44, seed === 0 ? 44 : 30);
  const pos = g.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const fold = Math.sin(px * 22 + py * 19 + seed) * Math.cos(pz * 21 - py * 17);
    const vein = Math.sin(px * 46 - pz * 41 + seed * 1.7) * 0.025;
    const ripple = 1 + 0.09 * fold + vein;
    pos.setXYZ(i, px * ripple, py * ripple, pz * ripple);
  }
  g.computeVertexNormals();
  k.add(g, (px, py, pz, n) => {
    const fold = Math.sin(px * 22 + py * 19 + seed) * Math.cos(pz * 21 - py * 17);
    return mix(fleshPaint(px, py, pz, n), DEEP, Math.max(0, -fold) * 0.48);
  }, { shine: 0.16, x, y, z, s: [1, tall, 1], ry: seed });
}

/** A gaze eye with glowing iris, vertical slit pupil, double-folded wrinkled brow hood and lower eyelid pouch. */
function gaze(k: Kit, at: V3, r: number, ry: number, rx: number, iris: number, lid = 0.4): void {
  k.group({ x: at[0], y: at[1], z: at[2], ry, rx, s: r }, () => {
    const segs = r > 0.055 ? 36 : 28;
    k.add(shape.ball(1, segs), 0xfff2da, { shine: 0.35 });
    k.add(
      shape.cone(0.62, 0.32, segs),
      (_x, y) => (y > 0 ? 0xffd860 : iris),
      { z: 0.93, rx: Math.PI / 2, glow: true },
    );
    k.add(
      sweep(
        smooth([
          { at: [0, -0.32, 1.03], w: 0.075, h: 0.05 },
          { at: [0, 0, 1.08], w: 0.175, h: 0.05 },
          { at: [0, 0.32, 1.03], w: 0.075, h: 0.05 },
        ], 12),
        { sides: 16, ends: [0.08, 0.08] },
      ),
      0x1a0b12,
    );
    // Heavy wrinkled upper hood + double-folded brow ridge.
    k.add(
      sweep(
        smooth(
          [-1.3, -0.75, 0, 0.75, 1.3].map((a): Ring => ({
            at: [Math.sin(a) * 1.02, 0.45 + (1 - lid) * 0.5 - Math.abs(a) * 0.34, Math.cos(a) * 0.72 + 0.08],
            w: 0.34,
            h: 0.4,
          })),
          26,
        ),
        { sides: 24, ends: [0.1, 0.1], side: [0, 1, 0] },
      ),
      LID,
    );
    k.add(
      sweep(
        smooth(
          [-1.22, -0.5, 0, 0.5, 1.22].map((a): Ring => ({
            at: [Math.sin(a) * 0.96, -0.72 + Math.abs(a) * 0.3, Math.cos(a) * 0.55 + 0.12],
            w: 0.26,
            h: 0.32,
          })),
          22,
        ),
        { sides: 20, ends: [0.1, 0.1], side: [0, 1, 0] },
      ),
      FLESH,
    );
  });
}

/** Curved hooked claw from gum root `a` curving inward to sharp ivory tip `b`. */
function curvedFang(k: Kit, a: V3, b: V3, w: number, curveIn: V3): void {
  const mid: V3 = [
    (a[0] + b[0]) * 0.5 + curveIn[0],
    (a[1] + b[1]) * 0.5 + curveIn[1],
    (a[2] + b[2]) * 0.5 + curveIn[2],
  ];
  k.add(
    sweep(
      smooth([
        { at: a, w: w * 1.05 },
        { at: mid, w: w * 0.62 },
        { at: b, w: w * 0.08 },
      ], 10),
      { sides: 14, ends: ["open", 0.002] },
    ),
    (_x, y) => (Math.abs(y - a[1]) < Math.abs(b[1] - a[1]) * 0.24 ? GUM : TOOTH),
    { shine: 0.35 },
  );
}

/** Tooth-filled maw with deep gullet, wrinkled gum-lips, curved fangs, and optional forked tongue & drool strands. */
function mouth(k: Kit, at: V3, wide: number, tall: number, ry: number, rz: number, teeth: number, main: boolean): void {
  k.group({ x: at[0], y: at[1], z: at[2], ry, rz }, () => {
    k.add(shape.ball(1, 32), 0x43102a, { s: [wide * 0.5, tall * 0.5, 0.05] });
    const rim = Array.from({ length: 49 }, (_, i): Ring => {
      const a = (i / 48) * TAU;
      const pulse = 1 + 0.12 * Math.sin(a * 7) + 0.05 * Math.cos(a * 19);
      return {
        at: [Math.cos(a) * wide * 0.52, Math.sin(a) * tall * 0.54, 0.018 - Math.abs(Math.cos(a)) * 0.03],
        w: 0.021 * pulse,
        h: 0.023 * pulse,
      };
    });
    k.add(sweep(rim, { sides: 20, ends: ["open", "open"], side: [0, 0, 1] }), (_x, _y, z) => (z < 0.006 ? DEEP : GUM));

    for (let i = 0; i < teeth; i++) {
      const u = ((i + 0.5) / teeth) * 2 - 1;
      const h = Math.sqrt(1 - u * u * 0.9) * tall * 0.5;
      const z = 0.045 - Math.abs(u) * 0.02;
      const long = tall * (0.37 + ((i * 5) % 3) * 0.055);
      curvedFang(
        k,
        [u * wide * 0.47, h, z - 0.012],
        [u * wide * 0.44, h - long, z + 0.01],
        (wide * 0.42) / teeth,
        [0, 0, 0.007],
      );
      curvedFang(
        k,
        [(u + 0.5 / teeth) * wide * 0.43, -h, z - 0.012],
        [(u + 0.5 / teeth) * wide * 0.41, -h + long * 0.82, z + 0.008],
        (wide * 0.36) / teeth,
        [0, 0, 0.006],
      );
    }

    if (main) {
      // Lolling curled forked tongue inside the main jaw.
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.02, -0.01], w: 0.042, h: 0.014 },
              { at: [0.006, -0.028, 0.032], w: 0.032, h: 0.011 },
              { at: [0.016, -0.045, 0.064], w: 0.016, h: 0.007 },
            ],
            18,
          ),
          { sides: 20, ends: ["open", 0.004] },
        ),
        SUCKER,
        { shine: 0.25 },
      );
      // Forked tongue tips.
      for (const s of [-1, 1]) {
        k.add(
          sweep(
            smooth([
              { at: [0.016, -0.045, 0.064], w: 0.008, h: 0.005 },
              { at: [0.016 + s * 0.014, -0.056, 0.082], w: 0.002, h: 0.002 },
            ], 8),
            { sides: 12, ends: ["open", 0.001] },
          ),
          SUCKER,
          { shine: 0.25 },
        );
      }
      // Glistening saliva strands near the mouth corners.
      for (const sx of [-0.078, 0.074]) {
        k.add(
          sweep(
            smooth([
              { at: [sx, 0.035, 0.026], w: 0.0032 },
              { at: [sx * 0.96, 0, 0.03], w: 0.0018 },
              { at: [sx, -0.035, 0.026], w: 0.0032 },
            ], 12),
            { sides: 12 },
          ),
          0xf8dce8,
          { shine: 0.7 },
        );
      }
    }
  });
}

interface Arm {
  names: readonly [PartName, PartName];
  root: V3;
  away: number;
  slope: number;
  curl: number;
  long: number;
  w: number;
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

const [STEPS, JOINT] = [13, 6] as const;

/** Places a high-resolution sculpted 3D cup-shaped sucker oriented outward along `normal`. */
function placeSucker(k: Kit, at: V3, normal: V3, radius: number): void {
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(...normal).normalize());
  const g = lathe(
    [
      [radius * 0.55, -radius * 0.15],
      [radius * 0.78, radius * 0.06],
      [radius * 0.96, radius * 0.24],
      [radius * 1.0, radius * 0.4],
      [radius * 0.84, radius * 0.44],
      [radius * 0.62, radius * 0.38],
      [radius * 0.42, radius * 0.12],
    ],
    22,
    { ends: ["open", 0] },
  );
  g.applyMatrix4(new Matrix4().makeRotationFromQuaternion(q));
  k.add(g, (_x, y) => (y > radius * 0.24 ? PALE : y < radius * 0.18 ? 0x7c2c4e : SUCKER), { x: at[0], y: at[1], z: at[2], shine: 0.18 });
}

function tentacle(k: Kit, t: Arm): void {
  const [out, aside]: [V3, V3] = [[Math.sin(t.away), 0, Math.cos(t.away)], [Math.cos(t.away), 0, -Math.sin(t.away)]];
  const slope = (u: number): number => t.slope + t.curl * u ** 1.7;
  // Compute exact 13-step spine so `line[JOINT]` matches ordinary joint pivot 1:1.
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
  const baseRings = line.map((p, i): Ring => {
    const u = i / (STEPS - 1);
    return { at: p, w: t.w * (1.4 * (1 - u) ** 1.15 + 0.16 + (i === 0 ? 0.15 : 0)) };
  });
  const rings0 = smooth(baseRings.slice(0, JOINT + 1), 36);
  const rings1 = smooth(baseRings.slice(JOINT), 36);

  const nearest = (x: number, y: number, z: number): number =>
    line.reduce(
      (best, p, i) =>
        Math.hypot(p[0] - x, p[1] - y, p[2] - z) < Math.hypot(line[best]![0] - x, line[best]![1] - y, line[best]![2] - z)
          ? i
          : best,
      0,
    );
  const paint = (x: number, y: number, z: number, n: { x: number; y: number; z: number }): number => {
    const i = nearest(x, y, z);
    const a = slope(i / (STEPS - 1));
    const inside = (-Math.sin(a) * (n.x * out[0] + n.z * out[2]) + Math.cos(a) * n.y) * Math.sign(t.curl);
    if (inside > 0.35) return i % 2 ? PALE : SUCKER;
    return mix(mix(FLESH, DEEP, i % 2 ? 0.72 : 0.12), TIP, (i - 7) * 0.14);
  };
  const along = (from: number, over: number) => (x: number, y: number, z: number): number => {
    const i = Math.min(STEPS - 2, Math.max(0, nearest(x, y, z)));
    const [p, q] = [line[i]!, line[i + 1]!];
    const d: V3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    return (i + ((x - p[0]) * d[0] + (y - p[1]) * d[1] + (z - p[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2) - from) / over;
  };

  const addSuckersForHalf = (fromStep: number, toStep: number): void => {
    for (let s = fromStep; s <= toStep; s++) {
      const u = s / (STEPS - 1);
      const a = slope(u);
      const sgn = Math.sign(t.curl);
      const inN: V3 = [-Math.sin(a) * out[0] * sgn, Math.cos(a) * sgn, -Math.sin(a) * out[2] * sgn];
      const r = baseRings[s]!.w;
      const p = line[s]!;
      const offsets = s < 5 ? [-0.35, 0.35] : [0];
      for (const off of offsets) {
        const surf: V3 = [
          p[0] + inN[0] * r * 0.88 + aside[0] * r * off,
          p[1] + inN[1] * r * 0.88 + aside[1] * r * off,
          p[2] + inN[2] * r * 0.88 + aside[2] * r * off,
        ];
        const cupN: V3 = [
          inN[0] + aside[0] * off * 0.45,
          inN[1] + aside[1] * off * 0.45,
          inN[2] + aside[2] * off * 0.45,
        ];
        placeSucker(k, surf, cupN, Math.max(0.008, r * (s < 5 ? 0.38 : 0.44)));
      }
    }
  };

  k.part(t.names[0], t.root, () => {
    k.soft(along(0, 2.5), () => {
      k.add(sweep(rings0, { sides: 34, ends: ["open", "open"], side: aside }), paint, { shine: 0.14 });
      addSuckersForHalf(3, JOINT - 1);
    });
    k.part(t.names[1], line[JOINT]!, () => {
      k.soft(along(JOINT, 2), () => {
        k.add(sweep(rings1, { sides: 34, ends: ["open", 0.008], side: aside }), paint, { shine: 0.14 });
        addSuckersForHalf(JOINT + 1, STEPS - 2);
        const tip = line[STEPS - 1]!;
        const prev = line[STEPS - 2]!;
        const dir: V3 = [tip[0] - prev[0], tip[1] - prev[1], tip[2] - prev[2]];
        const len = Math.hypot(...dir) || 1;
        k.add(
          sweep(
            smooth([
              { at: tip, w: t.w * 0.2 },
              { at: [tip[0] + (dir[0] / len) * 0.032, tip[1] + (dir[1] / len) * 0.032, tip[2] + (dir[2] / len) * 0.032], w: 0.002 },
            ], 10),
            { sides: 16, ends: ["open", 0.001], side: aside },
          ),
          TIP,
          { shine: 0.3 },
        );
      });
    });
  });
}

function build(k: Kit): void {
  // Organic fold-sculpted flesh lumps.
  LUMPS.forEach(([x, y, z, r, tall], i) => organicLump(k, x, y, z, r, tall, i));

  // Bony chaos spurs protruding from the upper back & shoulders.
  for (const [root, tip, w] of [
    [[0.12, 0.82, -0.11], [0.19, 0.91, -0.17], 0.018],
    [[-0.13, 0.78, -0.1], [-0.21, 0.86, -0.16], 0.016],
    [[0.02, 0.88, -0.1], [0.03, 0.96, -0.16], 0.015],
  ] as const) {
    k.add(
      sweep(smooth([
        { at: root, w },
        { at: [(root[0] + tip[0]) * 0.5, (root[1] + tip[1]) * 0.5 + 0.012, (root[2] + tip[2]) * 0.5], w: w * 0.58 },
        { at: tip, w: 0.002 },
      ], 12), { sides: 16, ends: ["open", 0.001] }),
      (_x, y) => (y > tip[1] - 0.03 ? BONE : DEEP),
      { shine: 0.28 },
    );
  }

  // Glowing amber chaos warts nested inside fleshy crater rims oriented toward the body core.
  for (const [x, y, z, r] of [
    [0.235, 0.81, 0.045, 0.022],
    [0.265, 0.77, 0.045, 0.015],
    [-0.27, 0.77, 0.08, 0.02],
    [-0.02, 0.915, 0.015, 0.022],
    [-0.3, 0.6, -0.03, 0.021],
    [0.24, 0.62, -0.13, 0.024],
    [0.06, 0.66, -0.25, 0.026],
    [-0.12, 0.72, -0.17, 0.024],
    [-0.06, 0.55, -0.265, 0.02],
  ] as const) {
    k.add(shape.ball(r, 24), WART, { x, y, z, glow: true });
    k.add(shape.ball(r * 1.12, 20), shade(LID, 0.9), { x: x * 0.95, y: 0.62 + (y - 0.62) * 0.95, z: z * 0.95 });
    k.add(new TorusGeometry(r * 0.85, r * 0.22, 10, 24), DEEP, { x: x * 0.97, y: 0.62 + (y - 0.62) * 0.97, z: z * 0.97 });
  }

  // 7 sculpted gaze eyes (retaining glowing iris scale).
  gaze(k, [-0.105, 0.765, 0.175], 0.073, -0.25, -0.1, 0xd8342a, 0.5);
  gaze(k, [0.09, 0.79, 0.105], 0.057, 0.3, -0.25, 0xe88a1a, 0.35);
  gaze(k, [0.185, 0.665, 0.145], 0.047, 0.6, 0, 0xd8342a, 0.6);
  gaze(k, [-0.245, 0.625, 0.125], 0.042, -0.8, 0.05, 0x3aa86a, 0.3);
  gaze(k, [0.01, 0.89, 0.03], 0.034, 0.05, -0.6, 0x3aa86a, 0.3);
  gaze(k, [0.2, 0.79, -0.13], 0.045, 2.3, -0.2, 0xe88a1a, 0.4);
  gaze(k, [-0.15, 0.62, -0.2], 0.05, 3.7, 0, 0xd8342a, 0.4);

  // Main `jaw` mouth + side mouth.
  k.part("jaw", [0, 0.55, 0.15], () => mouth(k, [-0.005, 0.56, 0.242], 0.27, 0.13, 0, 0.1, 8, true));
  mouth(k, [0.21, 0.525, 0.13], 0.11, 0.065, 0.95, -0.5, 5, false);

  // 8 coiling tentacles (`x1..x16`).
  for (const t of TENTACLES) tentacle(k, t);
}

export const riftFiend: Finished = { ...base, build };
