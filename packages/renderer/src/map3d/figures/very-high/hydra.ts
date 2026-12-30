// Very-high-detail Hydra: heavy sculpted reptile trunk with scalloped dorsal fin-crest,
// flank osteoderm armor scales and overlapping chest plastron scutes; nine smooth S-curved necks with ringed
// ventral throat plates and scalloped amber nape crests; nine horned dragon-heads with glowing eyes, brow
// crests, claw-lined open jaws, forked tongues and spined cheek frills; muscular legs with articulated
// clawed toes; and a sweeping crested tail ending in a spade fin.
import { SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import type { PartName } from "../../rig";
import { type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { lerp, mix, ring, spike } from "../chaos";
import type { Finished } from "../finished";
import { HEADS, HYDRA_GAIT } from "../hydra";
import { both, shade } from "../soldier";

const HIDE = 0x6cc06a;
const BACK = 0x3f8f58;
const DEEP = 0x1f5f4c;
const BELLY = 0xe2dc9c;
const HORN = 0xe9dfbd;
const IVORY = 0xf7efdc;
const FIN = 0xc9803a;
const FIN_TIP = 0xeba958;

interface Neck {
  parts: readonly [PartName, PartName];
  root: V3;
  by: V3;
  end: V3;
  look: readonly [number, number];
  size: number;
}

const NECKS: readonly Neck[] = [
  { parts: ["x1", "x10"], root: [0, 0.47, 0.06], by: [0, 0.86, -0.06], end: [0, 1.07, 0.12], look: [0, 0.18], size: 1.14 },
  { parts: ["x2", "x11"], root: [0.075, 0.45, 0.1], by: [0.16, 0.8, 0.0], end: [0.215, 0.94, 0.19], look: [0.22, 0.2], size: 1.05 },
  { parts: ["x3", "x12"], root: [-0.075, 0.45, 0.1], by: [-0.17, 0.78, 0.0], end: [-0.21, 0.91, 0.2], look: [-0.22, 0.24], size: 1.05 },
  { parts: ["x4", "x13"], root: [0.03, 0.41, 0.19], by: [0.075, 0.68, 0.17], end: [0.09, 0.74, 0.34], look: [0.1, 0.22], size: 1 },
  { parts: ["x5", "x14"], root: [-0.045, 0.4, 0.19], by: [-0.1, 0.6, 0.2], end: [-0.105, 0.66, 0.36], look: [-0.12, 0.2], size: 1 },
  { parts: ["x6", "x15"], root: [0.135, 0.42, 0.05], by: [0.33, 0.66, -0.05], end: [0.41, 0.8, 0.09], look: [0.5, 0.15], size: 1 },
  { parts: ["x7", "x16"], root: [-0.135, 0.42, 0.05], by: [-0.33, 0.68, -0.05], end: [-0.41, 0.83, 0.08], look: [-0.5, 0.15], size: 1 },
  { parts: ["x8", "head"], root: [0.13, 0.36, 0.15], by: [0.29, 0.5, 0.14], end: [0.315, 0.53, 0.29], look: [0.42, 0.18], size: 0.95 },
  { parts: ["x9", "neck"], root: [-0.13, 0.36, 0.15], by: [-0.28, 0.46, 0.15], end: [-0.31, 0.49, 0.29], look: [-0.42, 0.18], size: 0.95 },
];

const TRUNK: readonly Ring[] = [
  ring(0, 0.29, -0.34, 0.1, 0.09),
  ring(0, 0.31, -0.24, 0.175, 0.145),
  ring(0, 0.325, -0.1, 0.215, 0.18),
  ring(0, 0.335, 0.05, 0.215, 0.185),
  ring(0, 0.34, 0.16, 0.17, 0.15),
  ring(0, 0.34, 0.225, 0.1, 0.1),
];

const hidePaint: Paint = (_x, _y, _z, n) => (n.y < -0.45 ? BELLY : mix(mix(HIDE, BACK, (n.y - 0.2) * 1.6), DEEP, n.y > 0.55 ? 0.55 : 0));

/** Sculpted hydra head: plated skull, brow crests, glowing eyes, open claw-lined jaw, forked tongue, ringed horns & spined cheek frills. */
function buildHead(k: Kit): void {
  k.add(sweep(smooth([
    ring(0, 0, -0.032, 0.031, 0.031),
    ring(0, 0.012, 0.012, 0.048, 0.039),
    ring(0, 0.006, 0.055, 0.039, 0.028),
    ring(0, 0.004, 0.1, 0.031, 0.021),
  ], 28), { sides: 44, ends: [0.01, 0.012], square: 2.4 }), (_x, _y, z, n) => mix(mix(HIDE, BACK, n.y * 1.1), DEEP, n.y > 0.4 && z < 0.03 ? 0.5 : 0), { shine: 0.16 });

  // Nasal crest hornlet & dark oral palate.
  k.add(shape.cone(0.009, 0.028, 12), HORN, { y: 0.026, z: 0.088, rx: 0.25, shine: 0.3 });
  k.add(sweep([ring(0, -0.022, 0.0, 0.025, 0.01), ring(0, -0.024, 0.086, 0.019, 0.006)], { sides: 14 }), 0xb03a3a);

  // Lower articulated open jaw with forked tongue & teeth.
  k.group({ y: -0.026, rx: 0.38 }, () => {
    k.add(sweep(smooth([
      ring(0, -0.012, -0.018, 0.033, 0.016),
      ring(0, -0.011, 0.045, 0.028, 0.014),
      ring(0, -0.007, 0.088, 0.02, 0.01),
    ], 16), { sides: 34, ends: [0.008, 0.008] }), (_x, _y, _z, n) => (n.y < -0.2 ? BELLY : HIDE));
    // Forked crimson tongue curling out of open jaw.
    k.add(sweep(smooth([
      { at: [0, 0.002, 0.01], w: 0.014, h: 0.004 },
      { at: [0, 0.004, 0.065], w: 0.009, h: 0.003 },
      { at: [0, 0.002, 0.092], w: 0.0045, h: 0.002 },
    ], 10), { sides: 12, ends: ["open", "open"] }), 0xd94e5a);
    both((s) => {
      k.add(sweep(smooth([
        { at: [0, 0.002, 0.091], w: 0.0035, h: 0.002 },
        { at: [s * 0.009, -0.003, 0.114], w: 0.001, h: 0.001 },
      ], 6), { sides: 8, ends: ["open", 0.001] }), 0xe8586c);
      spike(k, [s * 0.016, -0.001, 0.08], [s * 0.016, 0.021, 0.083], 0.0055, IVORY, 8);
      spike(k, [s * 0.022, -0.002, 0.052], [s * 0.022, 0.016, 0.054], 0.0048, IVORY, 8);
      spike(k, [s * 0.024, -0.003, 0.028], [s * 0.024, 0.012, 0.029], 0.0042, IVORY, 6);
    });
  });

  both((s) => {
    k.add(new SphereGeometry(0.0045, 10, 8), DEEP, { x: s * 0.013, y: 0.018, z: 0.098 });

    // Large glowing golden eyes with dark lower orbital rim for crisp contrast.
    k.add(new SphereGeometry(0.0138, 18, 14), 0xffd84a, { x: s * 0.034, y: 0.028, z: 0.035, s: [0.72, 0.94, 1.12], glow: true });
    k.add(sweep(smooth([
      { at: [s * 0.014, 0.034, 0.055], w: 0.007 },
      { at: [s * 0.034, 0.043, 0.035], w: 0.009 },
      { at: [s * 0.044, 0.044, 0.015], w: 0.008 },
    ], 10), { sides: 14, ends: [0.003, 0.005], side: [0, 1, 0] }), BACK);
    k.add(sweep(smooth([
      { at: [s * 0.027, 0.018, 0.05], w: 0.0042 },
      { at: [s * 0.036, 0.017, 0.034], w: 0.0048 },
    ], 8), { sides: 10, ends: [0.002, 0.002], side: [0, 1, 0] }), DEEP);

    // Upper fangs (front canine + three side teeth).
    spike(k, [s * 0.021, -0.01, 0.095], [s * 0.022, -0.042, 0.099], 0.0076, IVORY, 10);
    spike(k, [s * 0.026, -0.011, 0.068], [s * 0.027, -0.031, 0.07], 0.0054, IVORY, 8);
    spike(k, [s * 0.029, -0.011, 0.044], [s * 0.03, -0.027, 0.045], 0.0048, IVORY, 8);

    // Growth-ringed swept cranial horns + secondary cheek spur horn.
    k.add(sweep(smooth([
      { at: [s * 0.028, 0.028, -0.006], w: 0.0135 },
      { at: [s * 0.036, 0.04, -0.024], w: 0.0118 },
      { at: [s * 0.042, 0.054, -0.045], w: 0.0098 },
      { at: [s * 0.046, 0.07, -0.068], w: 0.0068 },
      { at: [s * 0.046, 0.088, -0.092], w: 0.0012 },
    ], 18), { sides: 20, ends: ["open", 0.001] }), (_x, y) => (y < 0.042 ? shade(HORN, 0.78) : HORN), { shine: 0.32 });

    // Scalloped amber-orange cheek frill with supportive spine ribs.
    const frill: V3[][] = [
      [[s * 0.038, 0.024, -0.008], [s * 0.04, 0.013, -0.01], [s * 0.042, 0.002, -0.012], [s * 0.04, -0.008, -0.011], [s * 0.038, -0.018, -0.01]],
      [[s * 0.06, 0.026, -0.024], [s * 0.059, 0.013, -0.026], [s * 0.058, 0.0, -0.028], [s * 0.056, -0.012, -0.026], [s * 0.054, -0.024, -0.024]],
      [[s * 0.085, 0.022, -0.054], [s * 0.08, 0.008, -0.054], [s * 0.076, -0.006, -0.054], [s * 0.072, -0.02, -0.049], [s * 0.068, -0.034, -0.044]],
    ];
    k.add(sheet(s > 0 ? frill : frill.map((r) => [...r].reverse()), 0.004), (x) => (Math.abs(x) > 0.062 ? FIN_TIP : FIN), { thin: 0.35 });
    for (const colIdx of [0, 2, 4]) {
      k.add(sweep(smooth(frill.map((r, rIdx) => ({ at: r[colIdx]!, w: 0.0036 - rIdx * 0.0008 })), 8), { sides: 8, ends: ["open", 0.001], side: [0, 0, 1] }), DEEP);
    }
  });
}

/** One sinuous hydra neck with crisp sculpted ventral throat plates, scalloped dorsal fin-crest, and articulated head. */
function buildNeck(k: Kit, { parts, root, by, end, look, size }: Neck): void {
  const at = (t: number): V3 => lerp(lerp(root, by, t), lerp(by, end, t), t);
  const w = (t: number): number => (0.064 - t * 0.032 + Math.max(0, 0.2 - t) * 0.06) * size;
  const steps = Array.from({ length: 48 }, (_, i) => -0.12 + (i / 47) * 1.12);
  const line = steps.map((t): Ring => ({ at: at(t), w: w(t), h: w(t) }));
  const way: V3 = [by[0] - root[0], by[1] - root[1], by[2] - root[2]];
  const long = Math.hypot(...way);

  k.part(parts[0], root, () => {
    k.soft((x, y, z) => ((x - root[0]) * way[0] + (y - root[1]) * way[1] + (z - root[2]) * way[2]) / (long * 0.13) + 0.35, () => {
      // Smooth shaded neck body.
      k.add(sweep(line, { sides: 44, ends: ["open", 0.01] }), (_x, _y, _z, n) => {
        if (n.z > 0.48) return BELLY;
        return mix(mix(HIDE, BACK, 0.35 - n.z * 0.85), DEEP, n.z < -0.55 ? 0.5 : 0);
      }, { shine: 0.16 });

      // Crisp sculpted overlapping ventral belly-scute rings along the front of each neck.
      for (let i = 0; i < 12; i++) {
        const t0 = 0.08 + i * 0.07;
        const t1 = t0 + 0.062;
        const [p0, p1] = [at(t0), at(t1)];
        const [dy, dz] = [p1[1] - p0[1], p1[2] - p0[2]];
        const segLen = Math.hypot(dy, dz) || 1;
        const r0 = w(t0);
        const r1 = w(t1);
        const scuteCol = i % 2 ? BELLY : shade(BELLY, 0.87);
        k.add(sweep([
          { at: [p0[0], p0[1] - (dz / segLen) * r0 * 0.36, p0[2] + (dy / segLen) * r0 * 0.36], w: r0 * 0.7, h: r0 * 0.66 },
          { at: [p1[0], p1[1] - (dz / segLen) * r1 * 0.38, p1[2] + (dy / segLen) * r1 * 0.38], w: r1 * 0.76, h: r1 * 0.72 },
        ], { sides: 20, ends: ["open", 0.003] }), scuteCol, { crisp: true, shine: 0.1 });
      }

      // Scalloped dorsal fin-crest with alternating tall/medium fin rays along the back of each neck.
      const finTs = Array.from({ length: 17 }, (_, i) => 0.16 + (i / 16) * 0.78);
      const basePts: V3[] = [];
      const tipPts: V3[] = [];
      for (let i = 0; i < finTs.length; i++) {
        const t = finTs[i]!;
        const [p, q] = [at(t - 0.04), at(t + 0.04)];
        const [dy, dz] = [q[1] - p[1], q[2] - p[2]];
        const len = Math.hypot(dy, dz) || 1;
        const back: V3 = [0, dz / len, -dy / len];
        const m = at(t);
        const r = w(t) * 0.92;
        const h = (i % 2 === 0 ? 0.048 : 0.021) * size;
        const b: V3 = [m[0], m[1] + back[1] * r, m[2] + back[2] * r];
        const tp: V3 = [b[0], b[1] + back[1] * h, b[2] + back[2] * h];
        basePts.push(b);
        tipPts.push(tp);
        if (i % 2 === 0) {
          k.add(sweep([{ at: b, w: 0.0065 * size }, { at: tp, w: 0.0015 }], { sides: 8, ends: ["open", 0.001], side: [1, 0, 0] }), BACK);
        }
      }
      k.add(sheet([basePts, tipPts], 0.004), (x, y, z) => {
        const isTip = tipPts.some((p) => Math.hypot(p[0] - x, p[1] - y, p[2] - z) < 0.015);
        return isTip ? FIN_TIP : FIN;
      }, { thin: 0.32 });
    });

    k.part(parts[1], end, () => k.group({ x: end[0], y: end[1] + 0.008, z: end[2] + 0.02, ry: look[0], rx: look[1], s: size * 1.2 }, () => buildHead(k)));
  });
}

/** Heavy muscled hydra limb with bevelled osteoderm armor plates and articulated clawed toes. */
function buildLeg(k: Kit, s: 1 | -1, front: boolean): void {
  const hip: V3 = front ? [s * 0.15, 0.27, 0.1] : [s * 0.15, 0.28, -0.2];
  const knee: V3 = front ? [s * 0.27, 0.205, 0.13] : [s * 0.275, 0.215, -0.16];
  const foot: V3 = front ? [s * 0.27, 0.045, 0.18] : [s * 0.28, 0.045, -0.17];
  const big = front ? 1 : 1.12;

  k.part(front ? (s > 0 ? "legL" : "legR") : s > 0 ? "legBL" : "legBR", hip, () => {
    k.add(sweep(smooth([
      { at: hip, w: 0.088 * big },
      { at: lerp(hip, knee, 0.45), w: 0.096 * big },
      { at: lerp(hip, knee, 0.78), w: 0.072 * big },
      { at: knee, w: 0.056 * big },
    ], 22), { sides: 36, ends: [0.02, 0.025], side: [0, 0, 1] }), hidePaint);

    // Bevelled hexagonal osteoderm scale plates along the outer shoulder/thigh.
    for (const [t, pw] of [[0.26, 0.032], [0.52, 0.028], [0.76, 0.022]] as const) {
      const p = lerp(hip, knee, t);
      k.add(sweep([
        { at: [p[0] + s * 0.015, p[1] + 0.044 * big, p[2] - pw], w: pw * big, h: 0.01 * big },
        { at: [p[0] + s * 0.015, p[1] + 0.048 * big, p[2] + pw], w: pw * 0.88 * big, h: 0.008 * big },
      ], { sides: 14, ends: [0.004, 0.004], side: [1, 0, 0] }), (_x, y) => (y > p[1] + 0.046 * big ? shade(BACK, 1.14) : DEEP), { shine: 0.24 });
    }

    k.part(front ? (s > 0 ? "shinL" : "shinR") : s > 0 ? "shinBL" : "shinBR", knee, () => {
      k.add(sweep(smooth([
        { at: [knee[0], knee[1] + 0.02, knee[2]], w: 0.054 * big, h: 0.06 * big },
        { at: lerp(knee, foot, 0.35), w: 0.058 * big, h: 0.064 * big },
        { at: lerp(knee, foot, 0.7), w: 0.049 * big, h: 0.052 * big },
        { at: foot, w: 0.04 * big, h: 0.044 * big },
      ], 22), { sides: 36, ends: ["open", "open"] }), (_x, y) => mix(BACK, HIDE, (y - 0.06) * 9));

      // Broad padded reptilian foot + 3 articulated front toes with curved claws + rear spur.
      k.add(sweep([
        ring(foot[0], 0.034, foot[2] - 0.05, 0.05 * big, 0.034),
        ring(foot[0], 0.036, foot[2] + 0.04, 0.068 * big, 0.034),
      ], { sides: 32, ends: [0.01, 0.012], square: 2.6 }), HIDE);

      for (const x of [-0.046, 0, 0.046]) {
        const toeA: V3 = [foot[0] + x * big, 0.03, foot[2] + 0.035];
        const toeB: V3 = [foot[0] + x * 1.15 * big, 0.022, foot[2] + 0.068];
        const clawTip: V3 = [foot[0] + x * 1.28 * big, 0.004, foot[2] + 0.114];
        k.add(sweep(smooth([{ at: toeA, w: 0.018 * big }, { at: toeB, w: 0.015 * big }], 8), { sides: 16, ends: ["open", 0.005] }), BACK);
        k.add(sweep(smooth([
          { at: toeB, w: 0.015 * big },
          { at: [lerp(toeB, clawTip, 0.5)[0], lerp(toeB, clawTip, 0.5)[1] + 0.006, lerp(toeB, clawTip, 0.5)[2]], w: 0.01 * big },
          { at: clawTip, w: 0.001 },
        ], 10), { sides: 14, ends: ["open", 0.001] }), (_x, y) => (y > 0.016 ? shade(HORN, 0.8) : HORN), { shine: 0.3 });
      }
      spike(k, [foot[0], 0.028, foot[2] - 0.048], [foot[0], 0.01, foot[2] - 0.088], 0.012 * big, HORN, 12);
    });
  });
}

function buildOrdered(k: Kit): void {
  k.group({ s: 1.07 }, () => {
    // Muscular sculpted reptilian trunk.
    k.add(sweep(smooth(TRUNK, 48), { sides: 56, ends: [0.03, 0.04] }), hidePaint, { shine: 0.16 });

    // Overlapping chest & belly plastron scute plates sweeping smoothly up between the forelegs.
    for (let i = 0; i < 9; i++) {
      const z0 = -0.2 + i * 0.048;
      const z1 = z0 + 0.044;
      const y0 = 0.21 + i * 0.008;
      k.add(sweep([
        { at: [0, y0, z0], w: 0.135 - Math.abs(i - 4) * 0.008, h: 0.045 },
        { at: [0, y0 + 0.008, z1], w: 0.14 - Math.abs(i - 4) * 0.008, h: 0.048 },
      ], { sides: 24, ends: ["open", 0.004] }), i % 2 ? BELLY : shade(BELLY, 0.87), { crisp: true, shine: 0.12 });
    }

    // Scalloped dorsal fin-crest with spine rays running down the hydra's back.
    const dorsalBase: V3[] = [];
    const dorsalTip: V3[] = [];
    const crestPts: readonly [number, number, number][] = [
      [-0.31, 0.382, 0.048],
      [-0.28, 0.408, 0.062],
      [-0.25, 0.432, 0.076],
      [-0.22, 0.455, 0.056],
      [-0.19, 0.472, 0.042],
      [-0.16, 0.488, 0.068],
      [-0.13, 0.5, 0.088],
      [-0.1, 0.51, 0.065],
      [-0.07, 0.518, 0.048],
      [-0.04, 0.523, 0.068],
      [-0.01, 0.526, 0.084],
      [0.02, 0.524, 0.062],
      [0.05, 0.52, 0.044],
    ];
    for (let i = 0; i < crestPts.length; i++) {
      const [z, y, h] = crestPts[i]!;
      const b: V3 = [0, y - 0.01, z];
      const tp: V3 = [0, y + h, z - h * 0.45];
      dorsalBase.push(b);
      dorsalTip.push(tp);
      if (i % 2 === 0) {
        k.add(sweep([{ at: b, w: 0.01 }, { at: tp, w: 0.002 }], { sides: 10, ends: ["open", 0.001], side: [1, 0, 0] }), BACK);
      }
    }
    k.add(sheet([dorsalBase, dorsalTip], 0.006), (_x, y) => (y > 0.53 ? FIN_TIP : FIN), { thin: 0.3 });

    // Twin rows of crisp bevelled osteoderm armor plates hugging the curve of the back.
    both((s) => {
      for (const [x, y, z, pw] of [
        [0.085, 0.474, -0.02, 0.034],
        [0.095, 0.46, -0.1, 0.038],
        [0.088, 0.428, -0.18, 0.034],
        [0.072, 0.385, -0.25, 0.028],
      ] as const) {
        k.add(sweep([
          { at: [s * x, y, z - pw], w: pw * 0.72, h: 0.012 },
          { at: [s * x, y + 0.006, z + pw], w: pw * 0.62, h: 0.01 },
        ], { sides: 14, ends: [0.004, 0.004], side: [1, 0, 0] }), (_px, py) => (py > y + 0.003 ? shade(BACK, 1.15) : DEEP), { shine: 0.25 });
      }
    });

    both((s) => {
      buildLeg(k, s, true);
      buildLeg(k, s, false);
    });
    for (const n of NECKS) buildNeck(k, n);

    k.part("tail", [0, 0.29, -0.31], () => {
      const near: Ring[] = [
        ring(0, 0.29, -0.3, 0.125, 0.11),
        ring(0.01, 0.25, -0.41, 0.09, 0.082),
        ring(0.05, 0.19, -0.51, 0.067, 0.062),
        ring(0.12, 0.14, -0.59, 0.05, 0.047),
      ];
      const far: Ring[] = [
        ring(0.12, 0.14, -0.59, 0.05, 0.047),
        ring(0.22, 0.115, -0.63, 0.037, 0.035),
        ring(0.32, 0.13, -0.61, 0.026, 0.025),
        ring(0.39, 0.19, -0.56, 0.014, 0.014),
        ring(0.41, 0.25, -0.53, 0.003, 0.003),
      ];
      k.soft((_x, _y, z) => (-0.29 - z) / 0.13, () => {
        k.add(sweep(smooth(near, 30), { sides: 40, ends: ["open", "open"] }), hidePaint);
        k.add(sheet([
          [[0, 0.36, -0.34], [0.01, 0.31, -0.41], [0.03, 0.27, -0.47], [0.08, 0.21, -0.53], [0.12, 0.175, -0.59]],
          [[0, 0.425, -0.36], [0.015, 0.365, -0.43], [0.035, 0.32, -0.49], [0.088, 0.25, -0.55], [0.125, 0.2, -0.6]],
        ], 0.005), (_x, y) => (y > 0.33 ? FIN_TIP : FIN), { thin: 0.3 });
      });

      k.part("tailEnd", [0.12, 0.14, -0.59], () => {
        k.add(sweep(smooth(far, 32), { sides: 34, ends: ["open", 0.001] }), hidePaint);
        k.add(sheet([
          [[0.12, 0.175, -0.59], [0.22, 0.142, -0.63], [0.32, 0.148, -0.61], [0.39, 0.195, -0.56]],
          [[0.125, 0.2, -0.6], [0.225, 0.178, -0.645], [0.335, 0.178, -0.625], [0.405, 0.218, -0.565]],
        ], 0.004), FIN, { thin: 0.3 });
        k.group({ x: 0.41, y: 0.25, z: -0.53, rx: 0.35, ry: 0.45 }, () => {
          k.add(sweep(smooth([
            { at: [0, -0.01, 0], w: 0.012, h: 0.006 },
            { at: [0, 0.025, 0], w: 0.034, h: 0.006 },
            { at: [0, 0.068, 0], w: 0.002, h: 0.002 },
          ], 10), { sides: 10, ends: [0, 0.001] }), FIN_TIP, { facet: true });
        });
      });
    });
  });
}

export const hydra: Finished = { gait: HYDRA_GAIT, build: buildOrdered, plain: true, wide: true, whole: HEADS };
