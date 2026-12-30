// High-detail Slingers (docs/art/high-detail.md): sculpted curly-haired halfling in a 28-sided coiled straw hat
// with banner ribbon bow and feather; woolly-trimmed sheepskin waistcoat with brass buttons and red kerchief;
// 20-sided sleeves with rolled cuffs; folded banner skirt; buckled pouch heaped with river stones;
// hairy 5-toed bare feet; and braided leather sling cradling a faceted river stone.
import { BufferAttribute, BufferGeometry, SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { finished } from "..";
import { brow, hair, inHead, mix, neck, rosy, skull } from "../body";
import type { Finished } from "../finished";
import { HALFLINGS } from "../halflings";
import { baldric } from "../sets";
import { both, CREAM, DARK_LEATHER, type Fit, GOLD, LEATHER, type Measures, shade, withLeg } from "../soldier";

const STRAW = 0xeccb6e;
const STONE = 0xb9bcc2;
const HAIR = 0xa0622c;
const SKIN = HALFLINGS.skin;
const CUFF = 0xf1e2c0;
const LEGS = 0x8a7550;
const BELT = 0x7a4e2c;
const ASIDE = 1.2;
const M = HALFLINGS.m;
const TWIST = -0.2;
const STANCE = {
  twist: TWIST,
  handR: [-0.62, 0.66, 0.3] as V3,
  handL: [0.36, -0.42, 0.74] as V3,
  elbowR: [-1, 0, -0.3] as V3,
  elbowL: [1, -0.6, 0] as V3,
  feet: { left: 0.035, right: -0.03 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

function folds(g: BufferGeometry, n: number, deep: (y: number) => number): BufferGeometry {
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(z, x);
    const f = 1 + deep(y) * (Math.cos(a * n + Math.sin(a * 2) * 0.6) - 0.3);
    p.setXYZ(i, x * f, y, z * f);
  }
  g.computeVertexNormals();
  return g;
}

function halves(g: BufferGeometry): readonly [BufferGeometry, BufferGeometry] {
  const flat = g.toNonIndexed();
  g.dispose();
  const [p, n] = [flat.getAttribute("position"), flat.getAttribute("normal")];
  const half = (side: 1 | -1): BufferGeometry => {
    const [pts, nms]: [number[], number[]] = [[], []];
    for (let i = 0; i < p.count; i += 3) {
      if ((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) * side < 0) continue;
      for (let j = i; j < i + 3; j++) {
        pts.push(p.getX(j), p.getY(j), p.getZ(j));
        nms.push(n.getX(j), n.getY(j), n.getZ(j));
      }
    }
    return new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(pts), 3)).setAttribute("normal", new BufferAttribute(new Float32Array(nms), 3));
  };
  const out = [half(1), half(-1)] as const;
  flat.dispose();
  return out;
}

function buildHead(k: Kit, banner: number): void {
  inHead(k, M, () => {
    skull(k, rosy(SKIN), 20, 1.3);
    neck(k, SKIN, 0.03);
    k.add(new SphereGeometry(0.013, 9, 7), 0xe79a78, { y: -0.018, z: 0.07 });
    k.add(sweep([-0.016, 0, 0.016].map((x): Ring => ({ at: [x, -0.045 + Math.abs(x) * 0.1, 0.056 - x * x * 12], w: 0.003 })), { sides: 5, ends: ["open", "open"], side: [0, 1, 0] }), 0xa85a48);
    both((s) => {
      k.add(new SphereGeometry(0.013, 8, 6), 0xf3ece0, { x: s * 0.027, y: 0, z: 0.0565, s: [1.05, 0.95, 0.55] });
      k.add(new SphereGeometry(0.0085, 7, 5), 0x4b2f1c, { x: s * 0.027, y: 0, z: 0.0605, s: [0.9, 1.05, 0.5] });
      k.add(shape.gem(0.0036), 0x15100e, { x: s * 0.027, y: 0, z: 0.063 });
      brow(k, s, HAIR, -0.12);
      k.add(shape.cone(0.017, 0.05, 7), SKIN, { x: s * 0.077, y: 0.002, z: -0.006, rz: -s * 0.85, s: [1, 1, 0.55] });
    });

    // Woven 28-sided straw hat with spiral coil texture, broad brim, banner ribbon bow and pheasant feather.
    const crown = lathe(smooth([[0.076, 0.03], [0.072, 0.055], [0.066, 0.075], [0.048, 0.094]].map(([w, y]) => ({ at: [0, y, 0] as V3, w })), 10).map(({ at, w }) => [w, at[1]] as const), 26, { ends: ["open", 0.01] });
    k.add(crown, (_x, y) => shade(STRAW, Math.floor(y * 150) % 2 ? 0.95 : 1.05), { z: -0.004, crisp: true });
    k.add(lathe([[0.074, 0.018], [0.102, 0.012], [0.131, 0.008], [0.13, 0.015], [0.076, 0.036]], 28, { ends: ["open", "open"] }), (x, y, z) => (y < 0.012 || Math.hypot(x, z) > 0.118 ? shade(STRAW, 0.84) : shade(STRAW, Math.floor(Math.hypot(x, z) * 160) % 2 ? 0.96 : 1.04)), { z: -0.002, rx: -0.08, crisp: true });
    k.add(lathe([[0.079, 0.034], [0.076, 0.052]], 24, { ends: ["open", "open"] }), banner, { z: -0.004 });
    k.add(new SphereGeometry(0.0115, 7, 5), shade(banner, 1.15), { x: -0.076, y: 0.04, z: -0.01 });
    for (const dy of [-0.012, 0.005]) {
      k.add(sweep([{ at: [-0.076, 0.04, -0.01], w: 0.006, h: 0.003 }, { at: [-0.092, 0.02 + dy, -0.032], w: 0.008, h: 0.003 }], { sides: 4, ends: ["open", 0.002] }), shade(banner, 1.08));
    }

    // Curly copper hair under the hat brim.
    hair(k, [{ at: [0, -0.064, -0.028], w: 0.06, h: 0.036 }, { at: [0, 0.024, -0.016], w: 0.077, h: 0.06 }], HAIR, 18, [0.006, "open"], 0.15);
    for (const [x, z, r] of [
      [-0.058, 0.03, 0.02], [-0.045, -0.03, 0.02], [-0.02, -0.052, 0.02], [0.01, -0.056, 0.02],
      [0.038, -0.042, 0.02], [0.06, 0.026, 0.022], [0.045, -0.028, 0.02], [0.026, 0.056, 0.017], [-0.02, 0.06, 0.016],
    ] as const) {
      k.add(new SphereGeometry(r, 8, 6), shade(HAIR, 1.12), { x, y: 0.018, z });
    }
    // Layered pheasant feather with quill.
    k.add(sweep(smooth([
      { at: [-0.074, 0.036, -0.012], w: 0.007, h: 0.004 },
      { at: [-0.092, 0.092, -0.05], w: 0.021, h: 0.004 },
      { at: [-0.088, 0.144, -0.112], w: 0.002, h: 0.002 },
    ], 9), { sides: 6, side: [0, 0, 1] }), (_x, y) => (Math.floor(y * 95) % 2 ? 0xc8573a : 0x8e3824), { crisp: true });
  });
}

function buildTrunkAndChest(k: Kit, fit: Fit, banner: number): void {
  const { waist, chest, shoulder, unit } = M;
  const hem = waist.y - 0.074 * unit;
  const middle: Ring = { at: [0, waist.y, 0], w: waist.w, h: waist.h };
  const hips: Ring = { at: [0, waist.y - 0.035 * unit, 0], w: waist.w * 1.16, h: waist.h * 1.16 };
  const skirtCol: Paint = (_x, y) => (y < hem + 0.014 ? CUFF : banner);

  // Fluted banner skirt split per leg (omitting hidden inner upper tunic underneath the waistcoat!).
  const g = folds(sweep([
    { at: [0, hem, 0], w: waist.w * 1.26, h: waist.h * 1.3 },
    { at: [0, hem + 0.015 * unit, 0], w: waist.w * 1.23, h: waist.h * 1.26 },
    { ...hips, w: hips.w * 1.05, h: hips.h! * 1.05 },
    { ...middle, at: [0, waist.y - 0.012 * unit, 0] },
  ], { sides: 24, ends: ["open", "open"], square: 2.3 }), 7, (y) => 0.085 * Math.min(1, Math.max(0, (waist.y - 0.01 - y) / 0.07)));
  halves(g).forEach((half, right) => k.follow(right ? "legR" : "legL", withLeg(M), () => k.add(half, skirtCol, { crisp: true })));

  // Sheepskin waistcoat with crisp horizontal woolly fleece band (no sawtooth!) and brass buttons.
  const vestRings: Ring[] = [
    { at: [0, waist.y + 0.012, 0], w: (waist.w + chest.w) * 0.58, h: (waist.h + chest.h) * 0.62 },
    { at: [0, waist.y + 0.025, 0], w: (waist.w + chest.w) * 0.58, h: (waist.h + chest.h) * 0.62 },
    { at: [0, waist.y + 0.036, 0], w: (waist.w + chest.w) * 0.585, h: (waist.h + chest.h) * 0.625 },
    ...smooth([
      { at: [0, waist.y + 0.044, 0], w: (waist.w + chest.w) * 0.58, h: (waist.h + chest.h) * 0.62 },
      { at: [0, chest.y, 0.003], w: chest.w * 1.08, h: chest.h * 1.11 },
      { at: [0, shoulder.y + 0.006, 0], w: chest.w * 1.04, h: chest.h * 0.99 },
      { at: [0, shoulder.y + 0.027, 0], w: 0.038, h: 0.035 },
    ], 8),
  ];
  k.add(sweep(vestRings, { sides: 26, ends: ["open", "open"], square: 2.3 }), (x, y, z) => {
    if (z > 0 && Math.abs(x) < chest.w * 0.28) return banner;
    if (y < waist.y + 0.026) return CREAM;
    return 0xa06c40;
  }, { crisp: true });
  both((s) => {
    for (const by of [waist.y + 0.04, chest.y - 0.004, chest.y + 0.02]) {
      k.add(new SphereGeometry(0.0046, 6, 4), GOLD, { x: s * chest.w * 0.34, y: by, z: chest.h * 1.11, shine: 0.72 });
    }
  });

  // Stitched belt with gold buckle and studs.
  k.add(lathe([[1.03, -0.013 * unit], [1.03, 0.013 * unit]], 20, { square: 2.3, ends: ["open", "open"] }), BELT, { y: waist.y, s: [waist.w * 1.05, 1, waist.h * 1.05] });
  k.add(shape.box(0.028, 0.028, 0.012), GOLD, { y: waist.y, z: waist.h * 1.1, s: unit, shine: 0.7 });

  // Red neck kerchief with knotted ends, plus leather baldric.
  k.add(lathe([[0.034, -0.012], [0.048, 0.0], [0.034, 0.014]], 18, { ends: ["open", "open"] }), 0xd8573c, { y: shoulder.y + 0.026, s: [1.1, 1, 1.05] });
  k.add(plate([[-0.02, 0.012], [-0.004, -0.034], [0.02, 0.012]], 0.007, 0.002), 0xd8573c, { y: shoulder.y + 0.012, z: chest.h * 0.98, rx: -0.3 });
  baldric(k, fit, LEATHER);

  // Detailed stone pouch at the left hip with buckled flap and 7 heaped sling stones.
  k.group({ x: waist.w * 1.16, y: waist.y - 0.026, z: 0.012, ry: 0.35, rz: 0.1, s: unit }, () => {
    k.add(sweep(smooth([
      { at: [0, -0.052, 0], w: 0.034, h: 0.046 },
      { at: [0, -0.02, 0], w: 0.045, h: 0.062 },
      { at: [0, 0.024, 0], w: 0.035, h: 0.052 },
    ], 8), { sides: 16, ends: [0.012, 0] }), 0xa8794a);
    k.add(lathe([[1, 0.014], [1.05, 0.022], [1, 0.031]], 16, { ends: ["open", "open"] }), DARK_LEATHER, { s: [0.039, 1, 0.055] });
    k.add(shape.box(0.012, 0.016, 0.006), GOLD, { x: 0.041, y: 0.018, shine: 0.68 });
    for (const [x, y, z, r] of [
      [0.004, 0.036, 0.022, 0.021], [-0.008, 0.038, -0.02, 0.022], [0.014, 0.046, 0, 0.023],
      [-0.012, 0.044, 0.008, 0.018], [0.004, 0.052, -0.012, 0.017], [0.012, 0.048, 0.018, 0.015], [-0.002, 0.055, 0.004, 0.016],
    ] as const) {
      k.add(shape.rock(r, 1), STONE, { x, y, z });
    }
  });
}

function buildHand(k: Kit, at: V3, from: V3): void {
  const size = 0.031 * M.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.82, 8, 6), SKIN, { x: c * 0.3, z: d * 0.3 });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => void k.add(sweep([0, 0.35, 0.7, 1].map((t): Ring => {
      const e = wrist + a + (b - a) * t;
      return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.18) };
    }), { sides: 7, ends: ["open", w * 0.4], side: [0, 1, 0] }), shade(SKIN, 1.02));
    [-0.68, -0.25, 0.2, 0.64].forEach((y, i) => finger(y, 0.7, 3.9 - Math.abs(i - 1.6) * 0.15, 0.84, 0.24));
    finger(0.55, -0.4, -2.1, 0.9, 0.24, 0.15);
  });
}

function buildFoot(k: Kit, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const cut = ankle[1] + 0.034;
  k.add(sweep(smooth([
    { at: [x, y - 0.014 * M.unit, z], w: 0.021 * M.leg },
    { at: [mix(ankle, knee, 0.6)[0], mix(ankle, knee, 0.6)[1], mix(ankle, knee, 0.6)[2] - 0.004 * M.unit], w: 0.035 * M.leg },
    { at: [knee[0], knee[1] + 0.004, knee[2]], w: 0.0315 * M.leg },
  ], 7), { sides: 14, ends: ["open", 0.015 * M.leg] }), (_px, py) => (py > cut ? LEGS : SKIN));
  k.add(lathe([[0.036 * M.leg, -0.007], [0.039 * M.leg, 0], [0.035 * M.leg, 0.007]], 14, { ends: ["open", "open"] }), shade(LEGS, 1.12), { x: mix(ankle, knee, 0.55)[0], y: cut, z: mix(ankle, knee, 0.55)[2] });
  k.group({ x, y: y - 0.04 * M.unit, z, ry: Math.sign(x) * 0.22, s: M.unit }, () => {
    const wide = 1.5;
    const long = 1.4;
    k.add(sweep([
      { at: [0, 0.022, -0.028], w: 0.017 * M.leg, h: 0.018 },
      { at: [0, 0.024, 0.004], w: 0.025 * M.leg, h: 0.023 },
      { at: [0, 0.013, 0.036], w: 0.036 * wide * M.leg, h: 0.012 },
    ], { sides: 12, ends: [0.008, 0.006], square: 2.5 }), SKIN);
    for (let i = -2; i <= 2; i++) {
      const tx = i * 0.0155;
      const len = 0.045 * long + 0.016 - Math.abs(i) * 0.0045;
      k.add(sweep([{ at: [tx * 0.75, 0.011, 0.034], w: 0.0062 }, { at: [tx, 0.0075, len], w: 0.0052 }], { sides: 7, ends: ["open", 0.003] }), SKIN);
    }
    for (const [hx, hz] of [[0, 0.018], [-0.014, 0.022], [0.014, 0.022]] as const) {
      k.add(new SphereGeometry(0.012, 7, 5), HAIR, { x: hx, y: 0.024, z: hz, s: [1.1, 0.55, 1.2] });
    }
  });
}

function buildSling(k: Kit): void {
  k.group({ ry: ASIDE }, () => {
    const far: V3 = [-0.2, 0.2, 0];
    for (const d of [-1, 1]) {
      k.add(sweep(smooth([
        { at: [0, 0.01, 0], w: 0.006 },
        { at: [far[0] * 0.55 + d * 0.013, far[1] * 0.55 + d * 0.013, 0], w: 0.0055 },
        { at: [far[0] + d * 0.026, far[1] + d * 0.026, 0], w: 0.0075 },
      ], 8), { sides: 8, ends: ["open", "open"], side: [0, 0, 1] }), (_x, y) => (Math.floor(y * 120) % 2 ? 0x9a6a3c : DARK_LEATHER), { crisp: true });
    }
    k.add(sweep(smooth([
      { at: [far[0] - 0.034, far[1] - 0.034, 0], w: 0.01 },
      { at: [far[0] - 0.012, far[1] + 0.012, 0], w: 0.026, h: 0.01 },
      { at: [far[0] + 0.034, far[1] + 0.034, 0], w: 0.01 },
    ], 8), { sides: 10, ends: [0.002, 0.002], side: [0, 0, 1] }), LEATHER);
    k.part("arrow", far, () => k.add(shape.rock(0.034, 2), STONE, { x: far[0] + 0.004, y: far[1] - 0.004 }));
    k.add(lathe([[0.0085, -0.05], [0.0085, 0.02]], 8), 0x9a6a3c);
  });
}

function buildSlinger(k: Kit, banner: number): void {
  const reach = M.upper + M.fore;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, 0], TWIST);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -TWIST);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -TWIST);
  const hintL = turned(STANCE.elbowL, -TWIST);
  const left = elbow([M.shoulder.x, M.shoulder.y, 0], hands.L, M.upper, M.fore, hintL);
  const seen = (from: V3, to: V3): V3 => turned([(to[0] - from[0]) / M.unit, (to[1] - from[1]) / M.unit, (to[2] - from[2]) / M.unit], TWIST);
  const sleeve = shade(banner, 0.86);
  const fit: Fit = {
    m: M,
    banner,
    handR: hands.R,
    handL: hands.L,
    dress: { tunic: banner, sleeve, cuff: CUFF, legs: LEGS, boots: SKIN, belt: BELT },
    skin: SKIN,
    foreL: seen(left.end, left.mid),
    shaft: seen(hands.R, hands.L),
    trunk: -TWIST * 0.3,
    twoHands: false,
  };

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
      ], 10), { sides: 18, ends: ["open", 0.014 * M.leg] }), LEGS);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, end, mid));
    });
  });

  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: TWIST * 0.7 }, () => buildTrunkAndChest(k, fit, banner)));
    k.group({ ry: TWIST }, () => {
      k.group({ ry: -TWIST }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k, banner)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: () => void): void => {
        const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, 0];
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
            ], 18);
            k.soft(bent, () => {
              k.add(sweep(rings, { sides: 20, ends: [0.014 * M.arm, "open"] }), (x, y, z) => (past(x, y, z) > 0.145 ? CUFF : sleeve), { crisp: true });
              // Rolled forearm shirt cuff ring.
              k.add(sweep([
                { at: lerp(mid, end, 0.14), w: 0.0345 * M.arm },
                { at: lerp(mid, end, 0.24), w: 0.036 * M.arm },
              ], { sides: 14, ends: ["open", "open"] }), shade(CUFF, 1.04));
            });
            buildHand(k, end, mid);
            hold();
          });
        });
      };

      buildArm(-1, hands.R, hintR, () => {
        k.part("weapon", hands.R, () => k.group({ x: hands.R[0], y: hands.R[1], z: hands.R[2], ry: -TWIST, s: M.unit }, () => buildSling(k)));
      });
      buildArm(1, hands.L, hintL, () => {});
    });
  });
}

export const slingers: Finished = { gait: finished("slingers")!.gait, build: buildSlinger };
