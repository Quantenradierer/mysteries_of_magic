// High-detail Ember Wyverns (docs/art/high-detail.md): muscular thickset crimson dragon with glowing volcanic
// ember seams between overlapping belly scutes and shoulder scales, webbed plum dorsal spine-crest and
// bevelled flank osteoderms, heavy armored dragon skull with growth-ringed horns, cheek clusters, claw-lined
// jaws, forked tongue and molten throat, corrugated cambered plum-rose leather wings with knuckle joints and
// wrist claws, splayed clawed limbs, and barbed ember-veined arrowhead tail.
import { SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { mix } from "../body";
import { emberWyverns as ordinaryEmberWyverns } from "../ember-wyverns";
import type { Finished } from "../finished";
import { blend } from "../leather-wing";
import { flesh, followsFinger, nearBone } from "../pelt";
import { both, shade } from "../soldier";

const HIDE = 0xa0343a;
const BACK = 0x54222e;
const BELLY = 0xd9ad72;
const HORN = 0xefe0bf;
const IVORY = 0xf7efdc;
const CREST = 0x4a2440;
const CREST_LIGHT = 0x733a60;
const EMBER = 0xff8a24;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const hidePaint: Paint = (_x, _y, _z, n) => blend(HIDE, BACK, (n.y - 0.3) * 1.9);

interface Spot {
  y: number;
  z: number;
  w: number;
  h: number;
}
const TRUNK: readonly Spot[] = [
  { y: 0.4, z: -0.27, w: 0.09, h: 0.09 },
  { y: 0.41, z: -0.19, w: 0.137, h: 0.13 },
  { y: 0.415, z: -0.07, w: 0.158, h: 0.15 },
  { y: 0.44, z: 0.06, w: 0.165, h: 0.162 },
  { y: 0.485, z: 0.16, w: 0.15, h: 0.155 },
  { y: 0.545, z: 0.235, w: 0.115, h: 0.12 },
];
const NECK: readonly Spot[] = [
  { y: 0.505, z: 0.18, w: 0.128, h: 0.132 },
  { y: 0.575, z: 0.245, w: 0.105, h: 0.108 },
  { y: 0.645, z: 0.285, w: 0.092, h: 0.09 },
  { y: 0.71, z: 0.315, w: 0.086, h: 0.082 },
];
const TAIL: readonly Spot[] = [
  { y: 0.405, z: -0.2, w: 0.125, h: 0.12 },
  { y: 0.39, z: -0.3, w: 0.094, h: 0.09 },
  { y: 0.35, z: -0.4, w: 0.071, h: 0.068 },
  { y: 0.325, z: -0.49, w: 0.052, h: 0.05 },
  { y: 0.345, z: -0.575, w: 0.037, h: 0.036 },
  { y: 0.41, z: -0.635, w: 0.024, h: 0.024 },
];
const rings = (line: readonly Spot[]): Ring[] => line.map(({ y, z, w, h }) => ({ at: [0, y, z], w, h }));
const between = (line: readonly Spot[], t: number): Spot => {
  const p = t * (line.length - 1);
  const i = Math.min(line.length - 2, Math.floor(p));
  const [a, b, f] = [line[i]!, line[i + 1]!, p - i];
  return { y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, w: a.w + (b.w - a.w) * f, h: a.h + (b.h - a.h) * f };
};
const under = (line: readonly Spot[], t: number): readonly [number, number] => {
  const [a, b] = [between(line, Math.max(0, t - 0.08)), between(line, Math.min(1, t + 0.08))];
  const n = Math.hypot(b.y - a.y, b.z - a.z);
  return [-Math.abs(b.z - a.z) / n, ((b.y - a.y) / n) * Math.sign(b.z - a.z)];
};

/** Overlapping ventral belly scutes with glowing volcanic ember seams peeking between plates. */
function buildScutes(k: Kit, line: readonly Spot[], count: number, from: number, seams: boolean): void {
  const at = (t: number, grow: number): Ring => {
    const p = between(line, t);
    const [dy, dz] = under(line, t);
    return { at: [0, p.y + dy * p.h * 0.36, p.z + dz * p.h * 0.36], w: p.w * 0.74 * grow, h: p.h * 0.72 * grow };
  };
  for (let i = 0; i < count; i++) {
    const t0 = from + (i / count) * (1 - from);
    const t1 = from + ((i + 0.8) / count) * (1 - from);
    const col = i % 2 ? BELLY : shade(BELLY, 0.89);
    k.add(sweep([at(t0, 0.97), at(t1, 1.05)], { sides: 16, ends: ["open", 0.004] }), (_x, y) => (y < at(t0, 1).at[1] - 0.008 ? shade(col, 0.84) : col), { crisp: true, shine: 0.16 });
    if (seams) {
      const gapT = from + ((i + 0.88) / count) * (1 - from);
      k.add(sweep([at(gapT - 0.02, 0.99), at(gapT + 0.02, 0.99)], { sides: 12, ends: ["open", "open"] }), EMBER, { glow: true });
    }
  }
}

/** Webbed, spiky plum dorsal spine-crest along the spine. */
function buildWebbedCrest(k: Kit, line: readonly Spot[], count: number, from: number, to: number, size: (t: number) => number): void {
  const basePts: V3[] = [];
  const tipPts: V3[] = [];
  const steps = count * 2;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const t = from + (to - from) * u;
    const p = between(line, t);
    const [dy, dz] = under(line, t);
    const isRay = i % 2 === 0;
    const s = size(t) * (isRay ? 1.15 : 0.45);
    const b: V3 = [0, p.y - dy * (p.h * 0.88), p.z - dz * (p.h * 0.88)];
    const tp: V3 = [0, b[1] - dy * s * 1.12, b[2] - dz * s * 1.12 - s * 0.6];
    basePts.push(b);
    tipPts.push(tp);
    if (isRay) {
      k.add(sweep([
        { at: b, w: size(t) * 0.16, h: size(t) * 0.3 },
        { at: lerp(b, tp, 0.55), w: size(t) * 0.09, h: size(t) * 0.18 },
        { at: tp, w: 0.002, h: 0.002 },
      ], { sides: 5, ends: ["open", 0.001], side: [1, 0, 0] }), CREST);
    }
  }
  k.add(sheet([basePts, tipPts], 0.005), (_x, y, z) => {
    const isTip = tipPts.some((p) => Math.hypot(p[1] - y, p[2] - z) < 0.014);
    return isTip ? CREST_LIGHT : CREST;
  }, { thin: 0.28 });
}

/** Splayed reptilian paw with articulated scaled toes, knuckle ridges and curved ivory talons. */
function buildClaws(k: Kit, at: V3, tilt: number): void {
  k.group({ x: at[0], y: at[1], z: at[2], rx: tilt }, () => {
    k.add(sweep([
      { at: [0, 0, -0.035], w: 0.036, h: 0.03 },
      { at: [0, 0, 0.02], w: 0.052, h: 0.033 },
      { at: [0, -0.006, 0.048], w: 0.048, h: 0.024 },
    ], { sides: 14, ends: [0.01, 0.012], square: 2.5 }), HIDE);
    for (const i of [-1, 0, 1]) {
      const ang = i * 0.22;
      const [sx, sz] = [Math.sin(ang), Math.cos(ang)];
      const base: V3 = [i * 0.028, 0, 0.036];
      const knuckle: V3 = [base[0] + sx * 0.022, -0.001, base[2] + sz * 0.022];
      const mid: V3 = [knuckle[0] + sx * 0.026, -0.003, knuckle[2] + sz * 0.026];
      const tip: V3 = [knuckle[0] + sx * 0.048, -0.034, knuckle[2] + sz * 0.048];
      k.add(sweep([{ at: base, w: 0.0155 }, { at: knuckle, w: 0.0145 }], { sides: 8, ends: ["open", "open"] }), BACK);
      k.add(sweep([
        { at: knuckle, w: 0.0145 },
        { at: mid, w: 0.0105 },
        { at: tip, w: 0.0012 },
      ], { sides: 8, ends: ["open", 0.001] }), (_px, py) => (py > -0.006 ? shade(HORN, 0.8) : HORN), { shine: 0.36 });
    }
    k.add(sweep([
      { at: [0, 0.004, -0.028], w: 0.01 },
      { at: [0, -0.014, -0.056], w: 0.001 },
    ], { sides: 5, ends: ["open", 0.001] }), HORN, { shine: 0.35 });
  });
}

/** Heavy thickset limbs with bevelled osteoderm armor plates and splayed clawed paws. */
function buildLegs(k: Kit, s: 1 | -1): void {
  const [hip, knee, ankle]: V3[] = [[s * 0.1, 0.39, -0.16], [s * 0.168, 0.25, -0.095], [s * 0.16, 0.12, -0.19]];
  k.part(s > 0 ? "legBL" : "legBR", hip!, () => {
    k.add(flesh([
      { at: [s * 0.085, 0.45, -0.18], w: 0.05, h: 0.07 },
      { at: [s * 0.13, 0.36, -0.15], w: 0.074, h: 0.102 },
      { at: knee!, w: 0.045, h: 0.05 },
    ], 10, { sides: 18, ends: [0.02, 0.02] }), hidePaint);
    for (const [y, z, pw] of [[0.4, -0.17, 0.026], [0.34, -0.135, 0.022]] as const) {
      k.add(sweep([
        { at: [s * 0.148, y + 0.016, z - pw], w: pw * 0.72, h: 0.01 },
        { at: [s * 0.168, y - 0.01, z + pw], w: pw * 0.62, h: 0.008 },
      ], { sides: 6, ends: [0.003, 0.003], side: [1, 0, 0] }), CREST);
    }

    k.part(s > 0 ? "shinBL" : "shinBR", knee!, () => {
      k.add(sweep(smooth([
        { at: knee!, w: 0.046, h: 0.048 },
        { at: mix(knee!, ankle!, 0.5), w: 0.046, h: 0.048 },
        { at: ankle!, w: 0.035 },
        { at: [s * 0.16, 0.075, -0.175], w: 0.034 },
      ], 9), { sides: 16, ends: [0.012, 0.01] }), HIDE);
      buildClaws(k, [s * 0.16, 0.055, -0.155], 0.18);
    });
  });

  const [shoulder, elbow, wrist]: V3[] = [[s * 0.125, 0.45, 0.13], [s * 0.19, 0.31, 0.105], [s * 0.18, 0.185, 0.185]];
  k.part(s > 0 ? "legL" : "legR", shoulder!, () => {
    k.add(flesh([
      { at: [s * 0.108, 0.5, 0.13], w: 0.045, h: 0.062 },
      { at: [s * 0.152, 0.41, 0.12], w: 0.061, h: 0.078 },
      { at: elbow!, w: 0.04 },
    ], 10, { sides: 18, ends: [0.02, 0.018] }), hidePaint);
    for (const [y, z, pw] of [[0.44, 0.125, 0.022], [0.375, 0.115, 0.018]] as const) {
      k.add(sweep([
        { at: [s * 0.166, y + 0.014, z - pw], w: pw * 0.72, h: 0.009 },
        { at: [s * 0.184, y - 0.008, z + pw], w: pw * 0.62, h: 0.007 },
      ], { sides: 6, ends: [0.003, 0.003], side: [1, 0, 0] }), CREST);
    }

    k.part(s > 0 ? "shinL" : "shinR", elbow!, () => {
      k.add(sweep(smooth([
        { at: elbow!, w: 0.04 },
        { at: mix(elbow!, wrist!, 0.5), w: 0.043 },
        { at: wrist!, w: 0.034 },
      ], 8), { sides: 16, ends: [0.012, 0.01] }), HIDE);
      buildClaws(k, [wrist![0], wrist![1] - 0.02, wrist![2] + 0.022], 0.5);
    });
  });
}

/** High-detail cambered & corrugated plum-rose leather wings with osteoderm leading scales, knuckle joints, elbow spur and wrist claw. */
function buildWing(k: Kit, s: 1 | -1): void {
  const m = ([x, y, z]: V3): V3 => [s * x, y, z];
  const root = m([0.12, 0.545, 0.03]);
  const elbow = m([0.27, 0.79, -0.07]);
  const wrist = m([0.4, 0.96, 0.05]);
  const tips: V3[] = ([
    [0.72, 1.17, -0.05],
    [0.86, 0.9, -0.17],
    [0.79, 0.62, -0.27],
    [0.52, 0.45, -0.32],
  ] as const).map(m);
  const foot = m([0.11, 0.46, -0.2]);
  const arm = 0.054;
  const thick = 0.0185;
  const cut = 0.22;
  const bow = 0.054;
  const reach = Math.max(...tips.map((t) => Math.hypot(t[0] - wrist[0], t[1] - wrist[1], t[2] - wrist[2])));
  const near = nearBone([...tips.map((t) => [wrist, t] as const), [root, elbow], [elbow, wrist]], reach * 0.16);
  const paint: Paint = (x, y, z) => {
    const far = Math.hypot(x - wrist[0], y - wrist[1], z - wrist[2]) / reach;
    const base = blend(0x6a3a6c, 0xb4607c, (far - 0.18) * 1.25);
    return blend(base, BACK, near(x, y, z) * 0.62);
  };
  const finger = (i: number, t: number): V3 => {
    const p = mix(wrist, tips[i]!, t);
    const b = Math.sin(t * Math.PI) * bow * (1 - (i / tips.length) * 0.48);
    return [p[0] + s * b * 0.35, p[1] + b, p[2] - b * 0.3];
  };
  const last = tips.length - 1;

  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    k.add(sweep(smooth([
      { at: mix(root, elbow, -0.12), w: arm * 1.15 },
      { at: mix(root, elbow, 0.42), w: arm * 0.88 },
      { at: elbow, w: arm * 0.56 },
    ], 7), { sides: 14, ends: ["open", arm * 0.3], side: [0, 0, 1] }), BACK);
    k.add(sweep(smooth([
      { at: elbow, w: arm * 0.56 },
      { at: mix(elbow, wrist, 0.5), w: arm * 0.54 },
      { at: wrist, w: arm * 0.42 },
    ], 7), { sides: 14, ends: ["open", arm * 0.3], side: [0, 0, 1] }), BACK);

    // Armored osteoderm leading-edge plates hugging the wing humerus & elbow spur.
    for (const t of [0.28, 0.56]) {
      const p = mix(root, elbow, t);
      const q = mix(root, elbow, t + 0.14);
      k.add(sweep([
        { at: [p[0], p[1] + 0.016, p[2] + 0.018], w: 0.018, h: 0.01 },
        { at: [q[0], q[1] + 0.022, q[2] + 0.014], w: 0.013, h: 0.008 },
      ], { sides: 6, ends: [0.003, 0.003], side: [0, 0, 1] }), CREST);
    }
    k.add(sweep([
      { at: elbow, w: arm * 0.42 },
      { at: [elbow[0] - s * 0.02, elbow[1] + 0.025, elbow[2] - 0.045], w: arm * 0.18 },
      { at: [elbow[0] - s * 0.028, elbow[1] + 0.032, elbow[2] - 0.084], w: 0.002 },
    ], { sides: 6, ends: ["open", 0.001], side: [0, 1, 0] }), CREST);

    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      // Knuckled wing fingers with joint bosses.
      tips.forEach((_, i) => {
        const ringsF = [0, 0.2, 0.42, 0.5, 0.68, 0.85, 1].map((t) => {
          const swell = Math.abs(t - 0.46) < 0.06 ? 1.24 : 1;
          return { at: finger(i, t), w: thick * (1 - t * 0.76) * swell };
        });
        k.add(sweep(ringsF, { sides: 8, ends: ["open", thick * 0.55], side: [0, 0, 1] }), BACK);
      });

      // High-res cambered & subtly pleated wing membranes (11x13 grid per panel).
      const tSteps = Array.from({ length: 11 }, (_, idx) => idx / 10);
      const uSteps = Array.from({ length: 13 }, (_, idx) => idx / 12);
      for (let i = 0; i < last; i++) {
        const rows = tSteps.map((t) => uSteps.map((u): V3 => {
          const arc = Math.sin(u * Math.PI);
          const pleat = Math.sin(u * Math.PI * 3) * 0.0045 * t * arc;
          const [a, b] = [finger(i, t * (1 - cut * arc)), finger(i + 1, t * (1 - cut * arc))];
          const p = mix(a, b, u);
          return [p[0], p[1] - 0.018 * arc * t + pleat, p[2] - 0.044 * arc * t - pleat * 0.5];
        }));
        if (s < 0) for (const r of rows) r.reverse();
        k.add(sheet(rows, 0.004), paint, { thin: 0.45 });
      }

      // Curved ringed wrist claw.
      k.add(sweep([
        { at: wrist, w: arm * 0.36 },
        { at: [wrist[0], wrist[1] + arm * 1.1, wrist[2] + arm * 0.82], w: arm * 0.24 },
        { at: [wrist[0] - s * arm * 0.32, wrist[1] + arm * 1.75, wrist[2] + arm * 1.95], w: 0.002 },
      ], { sides: 8, ends: ["open", 0.001] }), (_x, y) => (y < wrist[1] + arm * 0.8 ? shade(HORN, 0.78) : HORN), { shine: 0.34 });

      // Inner wing membrane to flank with smooth `followsFinger` soft joint.
      k.soft(followsFinger([foot, root, elbow, wrist], (t) => finger(last, t)), () => {
        const along = (u: number): V3 => (u < 0.5 ? mix(root, elbow, u * 2) : mix(elbow, wrist, u * 2 - 1));
        const rows = tSteps.map((t) => uSteps.map((u): V3 => {
          const arc = Math.sin(u * Math.PI);
          const pleat = Math.sin(u * Math.PI * 3) * 0.004 * t * arc;
          const p = u >= 0.999 ? finger(last, t) : mix(along(u), mix(foot, tips[last]!, u), t * (1 - cut * arc));
          return [p[0], p[1] + pleat, p[2] - 0.032 * arc * t];
        }));
        if (s > 0) for (const r of rows) r.reverse();
        k.add(sheet(rows, 0.004), paint, { thin: 0.45 });
      });
    });
  });
}

/** Heavy armored Ember Wyvern skull, overlapping nasal/crown plates, ringed horns, cheek horn cluster, fangs, forked tongue & molten throat. */
function buildHead(k: Kit): void {
  k.part("head", [0, 0.71, 0.31], () => k.group({ y: 0.745, z: 0.33, rx: 0.16, s: 1.08 }, () => {
    k.add(sweep(smooth([
      { at: [0, -0.01, -0.07], w: 0.07, h: 0.066 },
      { at: [0, 0.014, -0.01], w: 0.096, h: 0.078 },
      { at: [0, 0.012, 0.055], w: 0.088, h: 0.064 },
      { at: [0, 0.002, 0.115], w: 0.068, h: 0.045 },
      { at: [0, 0.002, 0.175], w: 0.066, h: 0.042 },
      { at: [0, -0.002, 0.208], w: 0.05, h: 0.03 },
    ], 16), { sides: 22, ends: [0.01, 0.01], square: 2.7 }), hidePaint);

    // Overlapping bevelled dorsal nasal & crown armor plates + nasal horn.
    for (const [z0, z1, y0, y1, w] of [
      [0.06, 0.125, 0.052, 0.046, 0.034],
      [-0.005, 0.065, 0.076, 0.06, 0.046],
      [-0.058, 0.002, 0.066, 0.078, 0.04],
    ] as const) {
      k.add(sweep([
        { at: [0, y0, z0], w, h: 0.01 },
        { at: [0, y1, z1], w: w * 0.85, h: 0.008 },
      ], { sides: 6, ends: [0.003, 0.003], side: [1, 0, 0] }), (_x, y) => (y > (y0 + y1) * 0.5 ? CREST_LIGHT : BACK), { shine: 0.28 });
    }
    k.add(sweep([
      { at: [0, 0.032, 0.155], w: 0.022 },
      { at: [0, 0.062, 0.164], w: 0.014 },
      { at: [0, 0.098, 0.172], w: 0.002 },
    ], { sides: 12, ends: ["open", 0.001] }), (_x, y) => (y < 0.048 ? shade(HORN, 0.78) : HORN), { shine: 0.34 });

    // Glowing molten ember throat & palate.
    k.add(sweep([
      { at: [0, -0.034, 0.02], w: 0.052, h: 0.016 },
      { at: [0, -0.034, 0.12], w: 0.045, h: 0.011 },
      { at: [0, -0.034, 0.175], w: 0.03, h: 0.005 },
    ], { sides: 8 }), EMBER, { glow: true });

    both((s) => {
      // Heavy brow armor & lower orbital rim.
      k.add(sweep(smooth([
        { at: [s * 0.028, 0.058, 0.106], w: 0.0135 },
        { at: [s * 0.068, 0.074, 0.058], w: 0.0225 },
        { at: [s * 0.092, 0.064, -0.01], w: 0.0115 },
      ], 9), { sides: 10, ends: [0.006, 0.012], side: [0, 1, 0] }), BACK);
      k.add(sweep([
        { at: [s * 0.062, 0.018, 0.092], w: 0.0095 },
        { at: [s * 0.078, 0.016, 0.062], w: 0.0105 },
        { at: [s * 0.08, 0.02, 0.032], w: 0.0085 },
      ], { sides: 6, ends: [0.003, 0.003], side: [0, 1, 0] }), BACK);

      // Large glowing golden eyes with crisp vertical dark pupils.
      k.add(new SphereGeometry(0.022, 10, 8), 0xffd034, { x: s * 0.0775, y: 0.038, z: 0.066, s: [0.62, 0.86, 1.18], glow: true });
      k.add(shape.box(0.006, 0.027, 0.0085), 0x1a0b08, { x: s * 0.091, y: 0.037, z: 0.069, ry: s * 0.25 });

      // Nostril boss & pit.
      k.add(new SphereGeometry(0.02, 8, 6), HIDE, { x: s * 0.032, y: 0.036, z: 0.184 });
      k.add(shape.gem(0.011), 0x2a0e0a, { x: s * 0.036, y: 0.039, z: 0.202 });

      // Swept growth-ringed heavy dragon horns with subtle sculpted annuli.
      const hornRings = smooth([
        { at: [s * 0.052, 0.062, -0.03], w: 0.035 },
        { at: [s * 0.088, 0.112, -0.078], w: 0.03 },
        { at: [s * 0.112, 0.138, -0.145], w: 0.022 },
        { at: [s * 0.108, 0.186, -0.205], w: 0.002 },
      ], 14).map((r, i) => (i > 0 && i < 12 && i % 2 === 1 ? { ...r, w: r.w * 1.07 } : r));
      k.add(sweep(hornRings, { sides: 14, ends: ["open", 0.001] }), (_x, y) => {
        if (y < 0.086) return shade(HORN, 0.72);
        return Math.sin(y * 175) > 0.4 ? shade(HORN, 0.8) : HORN;
      }, { shine: 0.34 });

      // Swept cheek horns + secondary lower cheek spur cluster.
      k.add(sweep(smooth([
        { at: [s * 0.08, 0.004, -0.02], w: 0.023 },
        { at: [s * 0.122, 0.0, -0.06], w: 0.0155 },
        { at: [s * 0.146, 0.014, -0.112], w: 0.0015 },
      ], 8), { sides: 10, ends: ["open", 0.001] }), (_x, _y, z) => (z > -0.04 ? shade(HORN, 0.78) : HORN), { shine: 0.32 });
      k.add(sweep([
        { at: [s * 0.074, -0.022, -0.015], w: 0.014 },
        { at: [s * 0.108, -0.028, -0.065], w: 0.001 },
      ], { sides: 6, ends: ["open", 0.001] }), CREST);
      k.add(sweep([
        { at: [s * 0.068, 0.028, -0.036], w: 0.013 },
        { at: [s * 0.098, 0.042, -0.084], w: 0.001 },
      ], { sides: 6, ends: ["open", 0.001] }), CREST);

      // Upper fangs & side teeth.
      for (const [x, z, h] of [[0.062, 0.088, 0.024], [0.061, 0.118, 0.031], [0.058, 0.155, 0.025], [0.034, 0.198, 0.038]] as const) {
        k.add(shape.cone(0.0105, h, 6), IVORY, { x: s * x, y: -0.036 - h * 0.25, z, rx: Math.PI });
      }
    });

    k.part("jaw", [0, -0.03, -0.01], () => k.group({ y: -0.034, rx: 0.26 }, () => {
      k.add(sweep(smooth([
        { at: [0, -0.012, -0.03], w: 0.076, h: 0.034 },
        { at: [0, -0.022, 0.05], w: 0.073, h: 0.033 },
        { at: [0, -0.022, 0.13], w: 0.062, h: 0.029 },
        { at: [0, -0.014, 0.195], w: 0.05, h: 0.022 },
      ], 12), { sides: 18, ends: [0.01, 0.012], square: 2.7 }), (_x, _y, _z, n) => (n.y < -0.4 ? BELLY : HIDE));

      // Forked dragon tongue & chin crest horn.
      k.add(sweep([
        { at: [0, -0.006, 0.03], w: 0.034, h: 0.009 },
        { at: [0, -0.004, 0.12], w: 0.022, h: 0.007 },
        { at: [0, 0.002, 0.168], w: 0.01, h: 0.004 },
      ], { sides: 7, ends: ["open", "open"] }), 0xb4323c);
      both((s) => {
        k.add(sweep([
          { at: [0, 0.002, 0.166], w: 0.007, h: 0.004 },
          { at: [s * 0.016, -0.006, 0.198], w: 0.001, h: 0.001 },
        ], { sides: 5, ends: ["open", 0.001] }), 0xc8404a);
        k.add(sweep([
          { at: [s * 0.046, 0, 0.172], w: 0.014 },
          { at: [s * 0.054, 0.036, 0.18], w: 0.01 },
          { at: [s * 0.05, 0.068, 0.176], w: 0.0015 },
        ], { sides: 8, ends: ["open", 0.001] }), (_x, y) => (y < 0.02 ? shade(HORN, 0.84) : IVORY), { shine: 0.3 });
        for (const [x, z, h] of [[0.056, 0.095, 0.022], [0.054, 0.132, 0.024]] as const) {
          k.add(shape.cone(0.0085, h, 5), IVORY, { x: s * x, y: 0.006, z });
        }
      });
      k.add(sweep([
        { at: [0, -0.04, 0.12], w: 0.022 },
        { at: [0, -0.068, 0.138], w: 0.01 },
        { at: [0, -0.094, 0.152], w: 0.002 },
      ], { sides: 6, ends: ["open", 0.001] }), CREST);
    }));
  }));
}

function build(k: Kit): void {
  k.add(sweep(smooth(rings(TRUNK), 22), { sides: 28, ends: [0.02, "open"] }), hidePaint, { shine: 0.15 });
  buildScutes(k, TRUNK, 9, 0.06, true);
  buildWebbedCrest(k, TRUNK, 5, 0.08, 0.92, () => 0.076);

  // Twin rows of flush bevelled plum osteoderm armor plates following the exact back curve, with ember seams tucked beneath.
  both((s) => {
    for (const t of [0.22, 0.44, 0.66, 0.84]) {
      const p0 = between(TRUNK, Math.max(0, t - 0.06));
      const p1 = between(TRUNK, Math.min(1, t + 0.06));
      const pw = ((p0.w + p1.w) * 0.5) * 0.24;
      k.add(sweep([
        { at: [s * p0.w * 0.54, p0.y + p0.h * 0.72, p0.z], w: pw * 0.85, h: 0.012 },
        { at: [s * p1.w * 0.52, p1.y + p1.h * 0.72, p1.z], w: pw * 0.72, h: 0.01 },
      ], { sides: 6, ends: [0.003, 0.003], side: [1, 0, 0] }), (_x, y) => (y > (p0.y + p0.h * 0.72 + p1.y + p1.h * 0.72) * 0.5 ? CREST_LIGHT : CREST), { shine: 0.26 });
    }
    // Subtle glowing volcanic ember fissures tucked flush under the shoulder plates.
    k.add(sweep([
      { at: [s * 0.132, 0.468, 0.02], w: 0.0045 },
      { at: [s * 0.138, 0.484, 0.1], w: 0.0055 },
      { at: [s * 0.122, 0.506, 0.17], w: 0.004 },
    ], { sides: 5 }), EMBER, { glow: true });
  });

  k.part("neck", [0, 0.52, 0.2], () => {
    k.soft((_x, y) => (y - 0.5) / 0.13, () => {
      k.add(sweep(smooth(rings(NECK), 16), { sides: 26, ends: ["open", 0.02] }), hidePaint);
      buildScutes(k, NECK, 6, 0, true);
      buildWebbedCrest(k, NECK, 3, 0.2, 0.82, () => 0.068);
    });
    buildHead(k);
  });

  k.part("tail", [0, 0.4, -0.25], () => {
    k.soft((_x, _y, z) => (-0.21 - z) / 0.12, () => {
      k.add(sweep(smooth(rings(TAIL.slice(0, 4)), 12), { sides: 18, ends: ["open", "open"] }), hidePaint);
      buildScutes(k, TAIL.slice(0, 4), 4, 0.1, false);
      buildWebbedCrest(k, TAIL.slice(0, 4), 3, 0.25, 0.92, (t) => 0.072 - t * 0.018);
    });
    k.part("tailEnd", [0, 0.33, -0.46], () => {
      k.soft((_x, _y, z) => (-0.43 - z) / 0.1, () => {
        k.add(sweep(smooth(rings(TAIL.slice(2)), 12), { sides: 14, ends: ["open", 0.01] }), hidePaint);
        buildWebbedCrest(k, TAIL.slice(2), 2, 0.2, 0.7, (t) => 0.048 - t * 0.014);
      });
      // Sculpted bevelled barbed arrowhead tail blade with glowing ember central vein.
      k.group({ y: 0.415, z: -0.638, rx: -0.62 }, () => {
        k.add(sweep([
          { at: [0, -0.015, 0], w: 0.024, h: 0.016 },
          { at: [0, 0.012, 0], w: 0.098, h: 0.018 },
          { at: [0, 0.032, 0], w: 0.104, h: 0.018 },
          { at: [0, 0.074, 0], w: 0.064, h: 0.015 },
          { at: [0, 0.16, 0], w: 0.002, h: 0.002 },
        ], { sides: 8, ends: [0, "open"] }), (x) => (Math.abs(x) < 0.022 ? BACK : Math.abs(x) > 0.072 ? CREST_LIGHT : CREST), { facet: true, shine: 0.28 });
        k.add(sweep([
          { at: [0, 0.006, 0], w: 0.007, h: 0.0195 },
          { at: [0, 0.068, 0], w: 0.004, h: 0.0155 },
          { at: [0, 0.11, 0], w: 0.001, h: 0.005 },
        ], { sides: 6 }), EMBER, { glow: true });
      });
    });
  });

  both((s) => {
    buildLegs(k, s);
    buildWing(k, s);
  });
}

export const emberWyverns: Finished = { gait: ordinaryEmberWyverns.gait, build, plain: true, wide: true };
