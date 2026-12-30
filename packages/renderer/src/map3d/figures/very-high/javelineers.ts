// Very-high-detail Javelineers: scaled reptilian with webbed yellow head crest,
// sculpted snout scales & nostril ridges, 16 jaw teeth and golden slit eyes; high-resolution scaled limbs
// with leather wrist wraps and green clawed hands; claw necklace, tortoise-shell bone-spiked pauldron,
// folded banner tunic and loin strips; scute-crested articulated tail; and leather back quiver of 4 broadhead javelins.
import { BufferAttribute, SphereGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { finished } from "..";
import { inHead, tail } from "../body";
import type { Finished } from "../finished";
import { REPTILIANS } from "../reptilians";
import { tone } from "../pelt";
import { baldric } from "../sets";
import { both, DARK_LEATHER, DARK_STEEL, type Fit, LEATHER, type Measures, pauldron, shade, STEEL, WOOD } from "../soldier";

const SCALE = 0x74b455;
const DARK_SCALE = 0x4f843a;
const BELLY = 0xe2dc9c;
const BONE = 0xefe5cb;
const SPINE = 0xd9703a;
const FIN = 0xffe25e;
const BELT = 0x9a7448;
const M: Measures = REPTILIANS.m;
const TWIST = -0.5;
const STANCE = {
  twist: TWIST,
  handR: [-0.52, 0.66, -0.1] as V3,
  handL: [0.1, -0.5, 0.66] as V3,
  elbowR: [-1, -0.1, -0.3] as V3,
  elbowL: [1, -0.5, -0.2] as V3,
  feet: { left: 0.06, right: -0.05 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

function javelin(k: Kit, from: number, to: number): void {
  k.add(sweep(smooth([{ at: [0, from, 0], w: 0.0085 }, { at: [0, to, 0], w: 0.0105 }], 12), { sides: 22, ends: [0.006, "open"] }), WOOD);
  k.add(lathe(Array.from({ length: 13 }, (_, i) => [i % 2 ? 0.013 : 0.011, -0.04 + i * 0.0065] as const), 22, { ends: ["open", "open"] }), DARK_LEATHER);
  k.add(lathe([[0.014, to - 0.025], [0.0155, to - 0.005]], 22, { ends: ["open", "open"] }), DARK_STEEL, { shine: 0.72 });
  k.add(sweep([
    { at: [0, to - 0.008, 0], w: 0.0155, h: 0.01 },
    { at: [0, to + 0.032, 0], w: 0.027, h: 0.013 },
    { at: [0, to + 0.128, 0], w: 0.0018, h: 0.0018 },
  ], { sides: 8, ends: [0, "open"] }), STEEL, { facet: true, shine: 0.92 });
}

function buildHead(k: Kit): void {
  inHead(k, M, () => {
    k.add(sweep(smooth([
      { at: [0, -0.06, -0.01], w: 0.043, h: 0.045 },
      { at: [0, -0.02, 0], w: 0.058, h: 0.061 },
      { at: [0, 0.022, 0], w: 0.057, h: 0.061 },
      { at: [0, 0.046, -0.004], w: 0.042, h: 0.046 },
    ], 32), { sides: 52, ends: [0.004, 0.01] }), (_x, y) => (y > 0.02 ? tone(SCALE, DARK_SCALE, 0.45) : SCALE));
    k.group({ rx: 0.35 }, () => k.add(sweep(smooth([{ at: [0, -0.15, -0.012], w: 0.056 }, { at: [0, -0.03, -0.008], w: 0.047 }], 14), { sides: 34, ends: ["open", "open"] }), (_x, _y, z) => (z > 0.02 ? BELLY : SCALE)));

    // Sculpted flat snout with scale plates and nostril ridges.
    const snout = sweep(smooth([
      { at: [0, -0.006, 0.03], w: 0.053, h: 0.034 },
      { at: [0, -0.014, 0.1], w: 0.039, h: 0.022 },
      { at: [0, -0.016, 0.17], w: 0.029, h: 0.018 },
    ], 34), { sides: 52, ends: ["open", 0.012], square: 2.6 });
    const sp = snout.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < sp.count; i++) {
      const [x, y, z] = [sp.getX(i), sp.getY(i), sp.getZ(i)];
      if (y > 0 && z > 0.04) sp.setY(i, y + Math.sin(z * 145) * 0.002);
      if (Math.abs(x) < 0.015 && y > 0.005) sp.setY(i, y + 0.0022);
    }
    snout.computeVertexNormals();
    k.add(snout, (_x, y, z) => (y > 0.006 ? tone(SCALE, DARK_SCALE, (z - 0.03) * 4) : SCALE));

    k.add(sweep(smooth([
      { at: [0, -0.042, 0.02], w: 0.044, h: 0.018 },
      { at: [0, -0.044, 0.1], w: 0.032, h: 0.012 },
      { at: [0, -0.042, 0.16], w: 0.022, h: 0.009 },
    ], 22), { sides: 34, ends: ["open", 0.01], square: 2.6 }), BELLY);

    both((s) => {
      // Bright golden-amber eyes with slit pupils under scaled brow ridges.
      k.add(new SphereGeometry(0.016, 20, 14), 0xffd23c, { x: s * 0.045, y: 0.026, z: 0.044, s: [0.85, 1.3, 0.65], glow: true });
      k.add(new SphereGeometry(0.0085, 12, 8), 0x1c1a10, { x: s * 0.0518, y: 0.026, z: 0.0535, s: [0.8, 1.7, 0.7] });
      k.add(sweep(smooth([{ at: [s * 0.032, 0.04, 0.03], w: 0.0085 }, { at: [s * 0.048, 0.042, 0.058], w: 0.0065 }], 10), { sides: 14, ends: ["open", 0.002] }), DARK_SCALE);
      k.add(new SphereGeometry(0.0065, 12, 8), DARK_SCALE, { x: s * 0.014, y: -0.002, z: 0.156 });
      for (const z of [0.068, 0.088, 0.108, 0.128, 0.146, 0.16]) {
        k.add(shape.cone(0.0052, 0.018, 10), BONE, { x: s * (0.038 - (z - 0.068) * 0.14), y: -0.032, z, rx: Math.PI });
      }
      for (const z of [0.082, 0.112, 0.142]) {
        k.add(shape.cone(0.0044, 0.014, 8), BONE, { x: s * (0.03 - (z - 0.082) * 0.12), y: -0.034, z });
      }
    });

    // Webbed yellow-amber dorsal crest with 7 sculpted bone rays.
    const rays: readonly (readonly [V3, V3])[] = [
      [[0, 0.036, 0.048], [0, 0.108, 0.072]],
      [[0, 0.05, 0.03], [0, 0.146, 0.044]],
      [[0, 0.054, 0.01], [0, 0.182, 0.004]],
      [[0, 0.046, -0.018], [0, 0.174, -0.056]],
      [[0, 0.032, -0.04], [0, 0.142, -0.118]],
      [[0, 0.0, -0.054], [0, 0.082, -0.172]],
      [[0, -0.06, -0.064], [0, -0.03, -0.164]],
    ];
    const base: V3[] = [];
    const edge: V3[] = [];
    rays.forEach(([foot, tip], i) => {
      base.push(foot);
      edge.push(tip);
      const next = rays[i + 1];
      if (!next) return;
      base.push([foot[0], (foot[1] + next[0][1]) * 0.5, (foot[2] + next[0][2]) * 0.5]);
      edge.push([0, (foot[1] + next[0][1]) * 0.07 + (tip[1] + next[1][1]) * 0.43, (foot[2] + next[0][2]) * 0.07 + (tip[2] + next[1][2]) * 0.43]);
    });
    k.add(sheet([0, 0.15, 0.35, 0.55, 0.72, 0.88, 1].map((t) => base.map((p, i) => [p[0] + (edge[i]![0] - p[0]) * t, p[1] + (edge[i]![1] - p[1]) * t, p[2] + (edge[i]![2] - p[2]) * t] as V3)), 0), (_x, y, z) => (Math.hypot(y, z) > 0.08 ? FIN : 0xffb347), { thin: 0.45 });
    for (const [foot, tip] of rays) k.add(sweep(smooth([{ at: foot, w: 0.0095 }, { at: tip, w: 0.002 }], 10), { sides: 16, ends: ["open", "open"], side: [1, 0, 0] }), 0xffc24a);
  });
}

function buildTrunk(k: Kit, banner: number): void {
  const { waist, chest, shoulder, unit, lean = 0 } = M;
  const hem = waist.y - 0.07 * unit;
  const trunkRings: Ring[] = [
    { at: [0, waist.y, 0], w: waist.w, h: waist.h },
    { at: [0, chest.y, 0.003 + lean], w: chest.w, h: chest.h },
    { at: [0, shoulder.y + 0.004, lean], w: chest.w * 0.96, h: chest.h * 0.86 },
    { at: [0, shoulder.y + 0.036 * unit, lean * 1.3], w: 0.052 * unit, h: 0.048 * unit },
  ];
  k.add(sweep(smooth(trunkRings, 44), { sides: 68, ends: ["open", "open"], square: 2.3 }), (x, y, z) => (z > 0.042 && Math.abs(x) < 0.035 ? tone(BELLY, SCALE, 0.35) : y < hem + 0.015 ? 0xa07a4c : banner), { crisp: true });
  k.add(lathe([[1.03, -0.014 * unit], [1.03, 0.014 * unit]], 48, { square: 2.3, ends: ["open", "open"] }), BELT, { y: waist.y, s: [waist.w * 1.05, 1, waist.h * 1.05] });
  k.add(shape.box(0.032, 0.032, 0.012), BONE, { y: waist.y, z: waist.h * 1.11, s: unit, shine: 0.3 });

  // Dorsal spine ridges down the back.
  const back = -chest.h - 0.002;
  for (const [y, z, h] of [
    [shoulder.y + 0.028, -0.04 + lean, 0.068],
    [shoulder.y - 0.008, -0.055 + lean, 0.066],
    [chest.y + 0.012, back + lean, 0.064],
    [chest.y - 0.03, back + 0.008 + lean * 0.5, 0.058],
    [waist.y + 0.02, back + 0.014, 0.05],
  ] as const) {
    k.add(shape.cone(0.021, h, 14), SPINE, { y, z, rx: -1.2 - (shoulder.y - y) * 2, s: [0.42, 1, 1.2] });
  }
}

function buildChest(k: Kit, fit: Fit): void {
  const { m } = fit;
  baldric(k, fit, LEATHER);
  // Trophy tortoise-shell pauldron with bone rim and 5 spikes on the throwing shoulder.
  k.group({ x: -m.shoulder.x * 1.06, y: m.shoulder.y + 0.01, rz: 0.4 }, () => {
    pauldron(k, 0.063, 0.058, 0xb8743c, BONE, 44);
    for (const a of [-1.05, -0.52, 0, 0.52, 1.05]) {
      k.add(shape.cone(0.0105, 0.032, 14), BONE, { x: -Math.cos(a) * 0.036, y: 0.044, z: Math.sin(a) * 0.036, rz: 0.7, rx: a * 0.5 });
    }
  });
  // Prominent claw necklace seated clearly in front of the chest tunic and baldric!
  const str = Array.from({ length: 17 }, (_, i) => -1.45 + (i / 16) * 2.9).map((a): V3 => [
    Math.sin(a) * m.chest.w * 0.88,
    m.shoulder.y + 0.02 - Math.cos(a) * 0.044,
    Math.cos(a) * m.chest.h * 1.24,
  ]);
  k.add(sheet([str, str.map(([x, y, z]): V3 => [x, y + 0.009, z - 0.002])], 0), 0x7a4a2c);
  for (const [x, y, z] of [str[2]!, str[5]!, str[8]!, str[11]!, str[14]!]) {
    k.add(shape.cone(0.012, 0.044, 16), BONE, { x, y: y - 0.018, z: z + 0.006, rx: Math.PI + 0.12 });
  }

  // Laced leather back quiver with bone collar and 4 fanned broadhead javelins.
  k.group({ x: 0.01, y: m.chest.y - 0.02, z: -m.chest.h - 0.05, rz: -0.34, rx: -0.08, s: m.unit }, () => {
    k.add(sweep(smooth([{ at: [0, -0.1, 0], w: 0.034, h: 0.026 }, { at: [0, 0.08, 0], w: 0.052, h: 0.034 }], 14), { sides: 36 }), LEATHER);
    k.add(lathe([[0.054, 0.066], [0.054, 0.082]], 36, { ends: ["open", "open"] }), DARK_LEATHER, { s: [1, 1, 0.68] });
    k.add(lathe([[0.051, -0.015], [0.052, -0.002]], 36, { ends: ["open", "open"] }), BONE, { s: [1, 1, 0.68] });
    for (const [x, z, to] of [[-0.032, 0.004, 0.24], [-0.01, -0.012, 0.29], [0.014, 0.01, 0.275], [0.032, -0.004, 0.25]] as const) {
      k.group({ x, z, rz: -x * 4.5 }, () => javelin(k, 0.06, to));
    }
  });
}

function buildHand(k: Kit, at: V3, from: V3): void {
  // Green-scaled reptilian hand with bone claws ONLY at the tips!
  const size = 0.03 * M.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.8, 18, 14), shade(SCALE, 0.88), { x: c * 0.3, z: d * 0.3 });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const midE = wrist + a + (b - a) * 0.65;
      const tipE = wrist + b;
      k.add(sweep([0, 0.17, 0.35, 0.52, 0.68].map((t): Ring => {
        const e = wrist + a + (b - a) * t;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.15) };
      }), { sides: 14, ends: ["open", "open"], side: [0, 1, 0] }), SCALE);
      k.add(sweep([
        { at: [Math.cos(midE) * r, y + rise * 0.68, Math.sin(midE) * r], w: w * 0.78 },
        { at: [Math.cos(tipE) * r * 1.05, y + rise, Math.sin(tipE) * r * 1.05], w: 0.04 },
      ], { sides: 12, ends: [0, "open"], side: [0, 1, 0] }), BONE, { shine: 0.25 });
    };
    [-0.6, -0.15, 0.3, 0.68].forEach((y, i) => finger(y, 0.7, 3.8 - Math.abs(i - 1.5) * 0.15, 0.84, 0.22));
    finger(0.55, -0.4, -2.0, 0.9, 0.22, 0.15);
  });
}

function buildFoot(k: Kit, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const mixV = (a: V3, b: V3, t: number): V3 => lerp(a, b, t);
  k.add(new SphereGeometry(0.032 * M.leg, 22, 16), SCALE, { x: knee[0], y: knee[1] + 0.002, z: knee[2] });
  k.add(sweep(smooth([
    { at: [x, y - 0.014 * M.unit, z], w: 0.021 * M.leg },
    { at: [mixV(ankle, knee, 0.6)[0], mixV(ankle, knee, 0.6)[1], mixV(ankle, knee, 0.6)[2] - 0.004 * M.unit], w: 0.036 * M.leg },
    { at: [knee[0], knee[1] + 0.01, knee[2]], w: 0.0315 * M.leg },
  ], 26), { sides: 40, ends: ["open", 0.015 * M.leg] }), (_px, py) => (py < y + 0.01 ? DARK_SCALE : SCALE));
  k.group({ x, y: y - 0.04 * M.unit, z, ry: Math.sign(x) * 0.22, s: M.unit }, () => {
    const wide = 1.2;
    const long = 1.2;
    k.add(sweep(smooth([
      { at: [0, 0.022, -0.028], w: 0.017 * M.leg, h: 0.018 },
      { at: [0, 0.024, 0.004], w: 0.025 * M.leg, h: 0.023 },
      { at: [0, 0.012, 0.045 * long], w: 0.036 * wide * M.leg, h: 0.012 },
    ], 12), { sides: 24, ends: [0.008, 0.008], square: 2.6 }), SCALE);
    for (const i of [-1, 0, 1]) {
      const tx = i * 0.024 * M.leg * wide;
      const tz = 0.045 * long + 0.012 - Math.abs(i) * 0.006;
      k.add(sweep(smooth([
        { at: [tx * 0.75, 0.01, tz - 0.014], w: 0.008 },
        { at: [tx, 0.009, tz + 0.006], w: 0.007 },
      ], 6), { sides: 14, ends: ["open", 0.002] }), SCALE);
      k.add(shape.cone(0.0085, 0.034, 12), BONE, { x: tx, y: 0.009, z: tz + 0.02, rx: Math.PI / 2 + 0.15, ry: i * 0.25 });
    }
  });
}

function buildJavelineer(k: Kit, banner: number): void {
  const reach = M.upper + M.fore;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0], TWIST);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -TWIST);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -TWIST);
  const hintL = turned(STANCE.elbowL, -TWIST);
  const left = elbow([M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0], hands.L, M.upper, M.fore, hintL);
  const seen = (from: V3, to: V3): V3 => turned([(to[0] - from[0]) / M.unit, (to[1] - from[1]) / M.unit, (to[2] - from[2]) / M.unit], TWIST);
  const fit: Fit = {
    m: M,
    banner,
    handR: hands.R,
    handL: hands.L,
    dress: { tunic: banner, sleeve: SCALE, cuff: shade(SCALE, 0.88), legs: SCALE, boots: SCALE, belt: BELT },
    skin: SCALE,
    foreL: seen(left.end, left.mid),
    shaft: seen(hands.R, hands.L),
    trunk: -TWIST * 0.3,
    twoHands: false,
  };

  // Legs first (right then left, matching soldier.ts).
  both((side) => {
    const hip: V3 = [side * M.hip.x, M.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * M.hip.x * 1.35, M.hip.y - (M.thigh + M.shin) * 0.985, forward], M.thigh, M.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      k.add(sweep(smooth([
        { at: lerp(hip, mid, 0.1), w: 0.036 * M.leg },
        { at: lerp(hip, mid, 0.45), w: 0.039 * M.leg },
        { at: lerp(hip, mid, 0.8), w: 0.034 * M.leg },
        { at: lerp(hip, mid, 1.05), w: 0.031 * M.leg },
      ], 38), { sides: 60, ends: ["open", 0.014 * M.leg] }), SCALE);
      // Owner-colour cloth strip & leather hide strip over thigh.
      const long = 0.128 * M.unit;
      k.soft((_x, y) => Math.min(1, Math.max(0, (M.waist.y - y) / long)) * 0.8, () => {
        const strip = (a0: number, a1: number, by: number, colour: number): void => {
          const as = [a0, a0 * 0.75 + a1 * 0.25, (a0 + a1) * 0.5, a0 * 0.25 + a1 * 0.75, a1];
          const row = (t: number): V3[] => as.map((a): V3 => [
            side * M.waist.w * a * (1.05 + t * 0.35),
            M.waist.y - 0.008 - t * long * by,
            M.waist.h * Math.sqrt(1 - a ** 2.4 * 0.8) * (1.2 + t * 0.42) + 0.008,
          ]);
          const ts = [1, 0.75, 0.5, 0.25, 0];
          k.add(sheet(side > 0 ? ts.map(row) : ts.map((t) => row(t).reverse()), 0.003), colour);
        };
        strip(0.02, 0.38, 1.15, banner);
        strip(0.42, 0.74, 0.88, shade(LEATHER, 1.1));
      });
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, end, mid));
    });
  });

  // Chest -> head, armR -> foreR -> weapon, armL -> foreL, plus tail -> tailEnd!
  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: TWIST * 0.7 }, () => buildTrunk(k, banner)));
    k.group({ ry: TWIST }, () => {
      k.group({ z: M.lean ?? 0 }, () => buildChest(k, { ...fit, m: { ...M, shoulder: { ...M.shoulder, z: 0 } } }));
      k.group({ ry: -TWIST }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: () => void): void => {
        const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0];
        const { mid, end } = elbow(shoulder, hand, M.upper, M.fore, hint);
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);
        const past = (x: number, y: number, z: number): number => ((x - mid[0]) * (end[0] - mid[0]) + (y - mid[1]) * (end[1] - mid[1]) + (z - mid[2]) * (end[2] - mid[2])) / (M.fore * M.fore);

        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            const rings = smooth([
              { at: lerp(shoulder, mid, -0.16), w: 0.029 * M.arm },
              { at: lerp(shoulder, mid, 0.2), w: 0.0385 * M.arm },
              { at: lerp(shoulder, mid, 0.86), w: 0.03 * M.arm },
              { at: lerp(mid, end, 0.15), w: 0.0305 * M.arm },
              { at: lerp(mid, end, 0.42), w: 0.0315 * M.arm },
              { at: lerp(mid, end, 0.82), w: 0.024 * M.arm },
            ], 64);
            k.soft(bent, () => {
              k.add(sweep(rings, { sides: 64, ends: [0.014 * M.arm, "open"] }), (x, y, z) => (past(x, y, z) > 0.145 ? shade(SCALE, 0.88) : SCALE), { crisp: true });
              // Leather & bone wrist cuffs on forearms.
              k.add(sweep([
                { at: lerp(mid, end, 0.58), w: 0.031 * M.arm },
                { at: lerp(mid, end, 0.78), w: 0.027 * M.arm },
              ], { sides: 32, ends: ["open", "open"] }), DARK_LEATHER);
            });
            buildHand(k, end, mid);
            hold();
          });
        });
      };

      buildArm(-1, hands.R, hintR, () => {
        k.part("weapon", hands.R, () => k.group({ x: hands.R[0], y: hands.R[1], z: hands.R[2], ry: -TWIST, s: M.unit }, () => k.group({ rx: 1.42 }, () => javelin(k, -0.24, 0.27))));
      });
      buildArm(1, hands.L, hintL, () => {});
    });
  });

  // Articulated reptilian tail with dorsal scute crests.
  const u = M.unit;
  const tailLine: V3[] = [
    [0, M.hip.y + 0.012, -0.036],
    [0, 0.155 * u, -0.115],
    [0.004, 0.09 * u, -0.19],
    [0.014, 0.048 * u, -0.27],
    [0.034, 0.04 * u, -0.345],
    [0.06, 0.06 * u, -0.405],
  ];
  tail(k, tailLine, 0.058 * u, (_x, _y, _z, n) => (n.y < -0.5 ? BELLY : SCALE), 64);
}

export const javelineers: Finished = { gait: finished("javelineers")!.gait, build: buildJavelineer };
