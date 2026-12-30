// High-detail Minotaurs (docs/art/high-detail.md): sculpted muscular bull-headed giant with ringed curved horns,
// glowing amber eyes, gold nose ring, lush layered shoulder and back mane, proud studded baldric over sculpted chest,
// 3-lame riveted iron shoulder pauldron with horn spike, pleated gold-trimmed banner kilt, double-bladed fuller axe,
// and riveted horned shield with gold mounts.
import { SphereGeometry, TorusGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, mix } from "../body";
import type { Finished } from "../finished";
import { minotaurs as ordinary } from "../minotaurs";
import { lock, pelt, tone } from "../pelt";
import { both, DARK_LEATHER, DARK_STEEL, GOLD, LEATHER, type Measures, shade, STEEL, WOOD } from "../soldier";

const HIDE = 0x96603c;
const MANE = 0x5d3d2c;
const MUZZLE = 0xd2a988;
const HORN = 0xf4e9cc;
const EDGE = 0xdfe6ec;

const M: Measures = {
  unit: 1.55,
  hip: { x: 0.088, y: 0.337 },
  thigh: 0.147,
  shin: 0.132,
  shoulder: { x: 0.2, y: 0.625, z: 0.03 },
  upper: 0.148,
  fore: 0.146,
  head: { y: 0.735, z: 0.115, r: 0.098 },
  chest: { y: 0.545, w: 0.19, h: 0.142 },
  waist: { y: 0.4, w: 0.118, h: 0.096 },
  arm: 2.2,
  leg: 2.15,
  lean: 0.03,
};

const STANCE = {
  twist: -0.2,
  handR: [-0.3, -0.34, 0.72] as V3,
  handL: [0.02, -0.5, 0.72] as V3,
  elbowR: [-1, -0.7, -0.4] as V3,
  elbowL: [1, -0.5, 0] as V3,
  feet: { left: 0.07, right: -0.06 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

/** Sculpted minotaur bull head with deeply ringed horns, riveted gold collars, nose ring, blazing eyes, and shaggy brow mane. */
function buildHead(k: Kit): void {
  inHead(k, M, () => {
    k.add(sweep(smooth([
      { at: [0, -0.078, -0.02], w: 0.052, h: 0.058 },
      { at: [0, -0.036, 0], w: 0.067, h: 0.069 },
      { at: [0, 0.014, 0], w: 0.074, h: 0.071 },
      { at: [0, 0.052, -0.002], w: 0.061, h: 0.059 },
    ], 11), { sides: 22, ends: ["open", 0.014], square: 2.4 }), (_x, y) => (y > 0.038 ? tone(HIDE, MANE, 0.35) : HIDE));

    // Heavy square muzzle with snout creases and pale tan nose pad.
    const muzzleRings = smooth([
      { at: [0, 0.008, 0.032], w: 0.056, h: 0.05 },
      { at: [0, -0.016, 0.082], w: 0.044, h: 0.038 },
      { at: [0, -0.034, 0.124], w: 0.046, h: 0.036 },
      { at: [0, -0.04, 0.146], w: 0.037, h: 0.027 },
    ], 10).map((r, i) => (i > 1 && i < 6 && i % 2 ? { ...r, w: r.w * 0.96, h: r.h! * 0.96 } : r));
    k.add(sweep(muzzleRings, { sides: 16, ends: ["open", 0.01], square: 2.7 }), (_x, _y, z) => (z > 0.095 ? tone(HIDE, MUZZLE, Math.min(1, (z - 0.095) * 28)) : HIDE));

    // Heavy lower jaw & chin with lip crease.
    k.add(sweep(smooth([
      { at: [0, -0.056, 0.03], w: 0.04, h: 0.026 },
      { at: [0, -0.072, 0.09], w: 0.035, h: 0.018 },
      { at: [0, -0.072, 0.128], w: 0.027, h: 0.014 },
    ], 7), { sides: 14, ends: ["open", 0.008] }), shade(MUZZLE, 0.85));

    // Thick gold nose ring with ornate septum clasp.
    k.add(new TorusGeometry(0.022, 0.0058, 9, 22), GOLD, { y: -0.066, z: 0.156, rx: -0.2, shine: 0.82 });
    k.add(shape.gem(0.007), shade(GOLD, 0.8), { y: -0.045, z: 0.16, shine: 0.7 });

    // Dense layered shaggy mane locks between the horns.
    const tuftRings: Ring[] = [
      { at: [0, 0.02, 0.02], w: 0.052, h: 0.058 },
      { at: [0, 0.056, 0.012], w: 0.057, h: 0.059 },
      { at: [0, 0.084, -0.004], w: 0.036, h: 0.042 },
    ];
    k.add(sweep(smooth(tuftRings, 7), { sides: 16, ends: ["open", 0.012] }), MANE);
    pelt(k, tuftRings, [
      { t: 0.2, from: 0.15, to: Math.PI - 0.15, n: 8 },
      { t: 0.5, from: 0.1, to: Math.PI - 0.1, n: 7 },
      { t: 0.8, from: 0.2, to: Math.PI - 0.2, n: 5 },
    ], () => ({ long: 0.05, w: 0.018, flow: [0, 0.18, 0.96], lift: 0.2, colour: MANE, tip: shade(MANE, 0.78), flat: true }));

    both((s) => {
      k.add(new SphereGeometry(0.011, 7, 5), 0x3a1f18, { x: s * 0.022, y: -0.024, z: 0.147, s: [0.85, 0.75, 0.7] });
      // Blazing amber-gold eyes framed by sculpted dark brow ridges.
      k.add(new SphereGeometry(0.0185, 10, 7), 0x26140e, { x: s * 0.051, y: 0.012, z: 0.049, s: [0.72, 0.92, 1.08] });
      k.add(new SphereGeometry(0.0165, 12, 8), 0xffb52e, { x: s * 0.055, y: 0.012, z: 0.051, s: [0.75, 0.9, 1.08], glow: true });
      k.add(shape.box(0.005, 0.017, 0.009), 0x24120c, { x: s * 0.061, y: 0.012, z: 0.056, ry: s * 0.6 });
      k.add(sweep(smooth([
        { at: [s * 0.022, 0.026, 0.078], w: 0.01, h: 0.008 },
        { at: [s * 0.05, 0.038, 0.062], w: 0.014, h: 0.01 },
        { at: [s * 0.072, 0.036, 0.026], w: 0.009, h: 0.007 },
      ], 7), { sides: 8, ends: [0.004, 0.004], side: [0, 1, 0] }), MANE);

      // Bull ears with dark inner ear crease.
      k.add(sweep(smooth([
        { at: [s * 0.062, 0.014, -0.012], w: 0.019, h: 0.01 },
        { at: [s * 0.1, 0.002, -0.022], w: 0.026, h: 0.011 },
        { at: [s * 0.144, -0.022, -0.026], w: 0.002, h: 0.002 },
      ], 6), { sides: 8, ends: ["open", "open"], side: [0, 1, 0] }), shade(HIDE, 0.88));
      k.add(shape.box(0.04, 0.006, 0.008), 0x4b2a1a, { x: s * 0.102, y: 0.001, z: -0.016, rz: -s * 0.25 });

      // Sweeping bull horns with carved growth rings and riveted gold base collars.
      const hornRings = smooth([
        { at: [s * 0.044, 0.05, -0.006], w: 0.031 },
        { at: [s * 0.098, 0.068, 0.0], w: 0.031 },
        { at: [s * 0.15, 0.078, 0.022], w: 0.026 },
        { at: [s * 0.182, 0.116, 0.052], w: 0.019 },
        { at: [s * 0.18, 0.174, 0.07], w: 0.002 },
      ], 18);
      const ridged = hornRings.map((r, i) => ({
        ...r,
        w: r.w * (i > 3 && i < 14 ? (i % 2 ? 1.08 : 0.92) : 1),
      }));
      k.add(sweep(ridged, { sides: 16, ends: ["open", 0.002], side: [0, 0, 1] }), (x) => (Math.abs(x) > 0.165 ? tone(HORN, 0x6b5a4c, Math.min(1, (Math.abs(x) - 0.165) * 40)) : HORN), { shine: 0.35 });
      k.add(sweep([
        { at: [s * 0.06, 0.055, -0.004], w: 0.037 },
        { at: [s * 0.08, 0.062, -0.002], w: 0.037 },
      ], { sides: 14, ends: ["open", "open"], side: [0, 0, 1] }), GOLD, { shine: 0.78 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        k.add(shape.gem(0.0045), shade(GOLD, 1.15), { x: s * 0.07, y: 0.059 + Math.cos(a) * 0.037, z: -0.003 + Math.sin(a) * 0.037, shine: 0.85 });
      }
    });
  });
}

/** Muscular trunk, lush combed shoulder/back mane, studded belt with horned boss, and hip pouch. */
function buildTrunk(k: Kit): void {
  const { waist, chest, shoulder, unit, lean = 0 } = M;
  const trunkRings = smooth([
    { at: [0, waist.y - 0.075, 0], w: waist.w * 1.18, h: waist.h * 1.15 },
    { at: [0, waist.y, 0], w: waist.w, h: waist.h },
    { at: [0, waist.y + 0.07, 0.012], w: waist.w * 1.26, h: waist.h * 1.2 },
    { at: [0, chest.y, 0.003 + lean], w: chest.w, h: chest.h },
    { at: [0, shoulder.y, lean], w: chest.w * 1.0, h: chest.h * 0.94 },
    { at: [0, shoulder.y + 0.06, lean * 1.5], w: 0.09, h: 0.088 },
  ], 14);
  k.add(sweep(trunkRings, { sides: 24, ends: ["open", 0.01], square: 2.3 }), (_x, y, z) => (z < 0 && y > chest.y ? tone(HIDE, MANE, 0.25) : HIDE));

  both((s) => {
    k.add(new SphereGeometry(0.088, 12, 8), shade(HIDE, 1.08), { x: s * chest.w * 0.45, y: chest.y + 0.022, z: chest.h * 0.76 + lean, s: [1.05, 0.68, 0.4] });
    for (const i of [0, 1]) {
      k.add(new SphereGeometry(0.035, 9, 6), shade(HIDE, 1.06), { x: s * 0.036, y: waist.y + 0.05 + i * 0.047, z: waist.h * 1.04 + 0.016 + i * 0.024, s: [1, 0.68, 0.38] });
    }
    for (const i of [0, 1, 2]) {
      k.add(new SphereGeometry(0.025, 7, 5), shade(HIDE, 0.94), { x: s * chest.w * 0.88, y: waist.y + 0.065 + i * 0.034, z: chest.h * 0.25 + lean, s: [0.4, 0.65, 1.1] });
    }
  });

  // Lush multi-tiered shaggy bull mane covering the neck, hump, and upper back.
  // Note: maneRings runs upward (+y), so turn in (0, PI) faces -z (the back & shoulders).
  const maneRings: Ring[] = [
    { at: [0, chest.y - 0.04, -0.024], w: chest.w * 0.98, h: chest.h * 1.02 },
    { at: [0, shoulder.y - 0.05, -0.012], w: chest.w * 1.08, h: chest.h * 1.12 },
    { at: [0, shoulder.y + 0.03, -0.004], w: chest.w * 0.98, h: chest.h * 1.05 },
    { at: [0, shoulder.y + 0.092, 0.016], w: 0.112, h: 0.108 },
    { at: [0, shoulder.y + 0.14, 0.05], w: 0.068, h: 0.066 },
  ];
  k.add(sweep(smooth(maneRings.slice(1), 9), { sides: 20, ends: ["open", "open"] }), (_x, y) => (y < shoulder.y - 0.01 ? shade(MANE, 0.88) : MANE));
  pelt(k, maneRings, [
    { t: 0.16, from: 0.45, to: Math.PI - 0.45, n: 10 },
    { t: 0.34, from: 0.25, to: Math.PI - 0.25, n: 12 },
    { t: 0.54, from: 0.15, to: Math.PI - 0.15, n: 12 },
    { t: 0.74, from: 0.2, to: Math.PI - 0.2, n: 10 },
    { t: 0.9, from: 0.3, to: Math.PI - 0.3, n: 8 },
  ], (t) => ({
    long: 0.088 - t * 0.02,
    w: 0.028,
    flow: [0, -1, -0.18],
    lift: 0.16,
    colour: MANE,
    tip: shade(MANE, 0.76),
    ridge: 0.38,
    flat: true,
  }));

  // Raised dorsal mane locks down the spine ridge.
  for (const [y, z, len, w] of [
    [shoulder.y + 0.135, -0.03, 0.09, 0.028],
    [shoulder.y + 0.085, -0.088, 0.105, 0.032],
    [shoulder.y + 0.025, -0.138, 0.1, 0.03],
    [shoulder.y - 0.035, -0.165, 0.088, 0.026],
  ] as const) {
    lock(k, { at: [0, y, z + lean], out: [0, 0.45, -0.89] }, {
      long: len, w, flow: [0, -0.85, -0.52], lift: 0.24, colour: shade(MANE, 1.06), tip: shade(MANE, 0.75), ridge: 0.45,
    });
  }

  // Bevelled studded leather belt with gold boss buckle and snug hip pouch.
  const beltCol = 0x6b4527;
  const s: V3 = [waist.w * 1.06, 1, waist.h * 1.06];
  k.add(lathe([[0.97, -0.016 * unit], [1.06, -0.012 * unit], [1.06, 0.012 * unit], [0.97, 0.016 * unit]], 24, { square: 2.3, ends: ["open", "open"] }), beltCol, { y: waist.y, s });
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    const [c, d] = [Math.cos(a), Math.sin(a)];
    if (d > 0.85 && Math.abs(c) < 0.25) continue;
    const f = (Math.abs(c) ** 2.3 + Math.abs(d) ** 2.3) ** (-1 / 2.3);
    k.add(new SphereGeometry(0.0065, 6, 4), GOLD, { x: c * f * s[0] * 1.06, y: waist.y, z: d * f * s[2] * 1.06, shine: 0.78 });
  }
  k.add(lathe([[0.036, 0], [0.032, 0.014], [0.012, 0.022]], 12, { ends: ["open", 0.002] }), GOLD, { y: waist.y, z: waist.h * 1.07, rx: Math.PI / 2, shine: 0.8 });
  // Snug leather hip pouch hung cleanly on the belt side.
  k.group({ x: -waist.w * 0.94, y: waist.y - 0.036, z: waist.h * 0.58, ry: -1.0, rz: -0.05 }, () => {
    k.add(sweep([
      { at: [0, -0.03, 0], w: 0.022, h: 0.014 },
      { at: [0, 0, 0], w: 0.026, h: 0.016 },
      { at: [0, 0.022, 0], w: 0.02, h: 0.012 },
    ], { sides: 8, square: 3, ends: [0.004, 0.003] }), LEATHER);
    k.add(plate([[-0.022, 0.018], [-0.018, -0.005], [0, -0.014], [0.018, -0.005], [0.022, 0.018]], 0.006), DARK_LEATHER, { z: 0.016 });
    k.add(shape.gem(0.006), GOLD, { y: -0.009, z: 0.021, shine: 0.75 });
  });
}

/** Proud studded leather baldric over the sculpted chest + 3-lame riveted iron shoulder pauldron with horn spike. */
function buildChestOverlay(k: Kit, trunkTurn: number): void {
  const { chest, waist, shoulder, lean = 0 } = M;
  k.group({ ry: trunkTurn }, () => {
    const xs = [-0.72, -0.5, -0.25, 0, 0.25, 0.5, 0.74, 0.92] as const;
    const strapPts: V3[] = xs.map((x, i): V3 => {
      const f = i / (xs.length - 1);
      const y = shoulder.y + 0.015 + (waist.y + 0.006 - (shoulder.y + 0.015)) * f;
      const t = Math.min(1, Math.max(0, (y - waist.y) / (chest.y - waist.y)));
      const [w, h] = [waist.w + (chest.w - waist.w) * t, waist.h + (chest.h - waist.h) * t];
      const bulge = Math.max(0, 1 - Math.abs(t - 0.8) * 1.8) * 0.026 + 0.014;
      const edge = i === 0 ? 0.02 : (1 - Math.abs(x) ** 2.3) ** (1 / 2.3) * h * 1.15 + bulge + lean * (t - 1);
      return [x * w * 1.06, y, edge];
    });
    k.add(sweep(strapPts.map((at) => ({ at, w: 0.018, h: 0.0075 })), { sides: 6, ends: [0.004, 0.004], side: [0, 1, 0] }), LEATHER);
    for (let i = 1; i < strapPts.length - 1; i++) {
      const p = strapPts[i]!;
      k.add(new SphereGeometry(0.0075, 7, 5), GOLD, { x: p[0], y: p[1], z: p[2] + 0.005, shine: 0.82 });
    }
  });

  // 3-lame overlapping iron shoulder pauldron with dark steel trim, brass rivets, and ringed horn spike.
  k.group({ x: -shoulder.x * 1.06, y: shoulder.y + 0.02, z: 0.0, rz: 0.4 }, () => {
    const lame = (y0: number, y1: number, r0: number, r1: number, rimCol: number, bodyCol: number): void => {
      k.add(sweep([
        { at: [0, y0, 0], w: r0 },
        { at: [0, y0 + 0.012, 0], w: r0 * 1.03 },
        { at: [0, y1, 0], w: r1 },
      ], { sides: 18, ends: ["open", "open"] }), (_x, y) => (y < y0 + 0.012 ? rimCol : bodyCol), { shine: 0.84, crisp: true });
    };
    lame(-0.054, -0.006, 0.108, 0.098, DARK_STEEL, STEEL);
    lame(-0.012, 0.036, 0.101, 0.084, DARK_STEEL, shade(STEEL, 1.05));
    k.add(sweep([
      { at: [0, 0.03, 0], w: 0.087 },
      { at: [0, 0.064, 0], w: 0.064 },
      { at: [0, 0.084, 0], w: 0.036 },
    ], { sides: 16, ends: ["open", 0.014] }), shade(STEEL, 1.1), { shine: 0.88 });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      k.add(new SphereGeometry(0.006, 6, 4), GOLD, { x: Math.cos(a) * 0.108, y: -0.036, z: Math.sin(a) * 0.108, shine: 0.82 });
      if (i % 2 === 0) k.add(new SphereGeometry(0.0055, 6, 4), GOLD, { x: Math.cos(a) * 0.101, y: 0.004, z: Math.sin(a) * 0.101, shine: 0.82 });
    }
    k.add(lathe([[0.033, 0.068], [0.028, 0.09]], 12, { ends: ["open", "open"] }), DARK_STEEL, { shine: 0.72 });
    k.add(sweep(smooth([
      { at: [0, 0.086, 0], w: 0.024 },
      { at: [-0.005, 0.128, 0.004], w: 0.016 },
      { at: [-0.008, 0.174, 0.012], w: 0.002 },
    ], 8), { sides: 12, ends: ["open", "open"] }), HORN, { shine: 0.35 });
  });
}

/** Deeply pleated owner-colour battle kilt with crisp gold scalloped hem and studded belt straps. */
function buildKiltHalf(k: Kit, banner: number, side: 1 | -1): void {
  const { waist } = M;
  const long = 0.168;
  k.soft((x, y) => Math.min(1, Math.abs(x) / (waist.w * 0.8)) * Math.min(1, Math.max(0, (waist.y - y) / long)) * 0.8, () => {
    const angles = Array.from({ length: 13 }, (_, i) => (i / 12) * Math.PI);
    const row = (t: number, zig = t === 1): V3[] =>
      angles.map((a, i) => {
        const pleat = Math.sin(i * Math.PI * 1.5) * 0.0075 * t;
        return [
          side * Math.sin(a) * (waist.w * (1.08 + t ** 0.6 * 0.74) + pleat),
          waist.y - 0.008 - t * long + (zig && i % 2 ? 0.026 : 0),
          Math.cos(a) * (waist.h * (1.1 + t ** 0.6 * 0.85) + pleat),
        ];
      });
    const rows = [row(0.9), row(0.65), row(0.35), row(0)];
    k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0.0045), (x) => shade(banner, 0.96 + Math.sin(x * 85) * 0.07), { crisp: true });
    const hemRows = [row(1), row(0.89, true)].map((r) => r.map(([x, y, z]): V3 => [x * 1.02, y, z * 1.02]));
    k.add(sheet(side > 0 ? hemRows : hemRows.map((r) => r.reverse()), 0), GOLD, { shine: 0.55 });
  });
}

/** Sculpted muscular minotaur hand with articulated fingers & thumb. */
function buildHand(k: Kit, at: V3, from: V3): void {
  const size = 0.031 * M.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.84, 10, 7), shade(HIDE, 0.88), { x: c * 0.3, z: d * 0.3 });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => void k.add(sweep([0, 0.35, 0.7, 1].map((t) => {
      const e = wrist + a + (b - a) * t;
      return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r] as V3, w: w * (1 - t * 0.18) };
    }), { sides: 7, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(HIDE, 0.92));
    [-0.66, -0.22, 0.22, 0.65].forEach((y, i) => finger(y, 0.7, 4 - Math.abs(i - 1.6) * 0.15, 0.86, 0.24));
    finger(0.56, -0.4, -2.1, 0.92, 0.24, 0.15);
  });
}

/** Sculpted cloven hoof & hairy lower leg with fetlock tufts. */
function buildFoot(k: Kit, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const u = M.unit;
  k.add(sweep(smooth([
    { at: [x, y - 0.012 * u, z + 0.008 * u], w: 0.022 * M.leg },
    { at: [x, y + 0.028 * u, z - 0.024 * u], w: 0.025 * M.leg },
    { at: mix(ankle, knee, 0.72), w: 0.038 * M.leg },
    { at: [knee[0], knee[1] + 0.006, knee[2]], w: 0.034 * M.leg },
  ], 8), { sides: 14, ends: ["open", 0.01] }), MANE);
  lock(k, { at: [x, y + 0.024 * u, z - 0.022 * u], out: [0, -0.2, -0.98] }, {
    long: 0.058, w: 0.024, flow: [0, -1, -0.15], lift: 0.2, colour: MANE, tip: shade(MANE, 0.75), ridge: 0.4,
  });
  const hoofCol = 0x4a3a32;
  k.add(lathe([[0.035 * M.leg, 0], [0.028 * M.leg, 0.016 * u]], 12, { ends: ["open", "open"] }), shade(hoofCol, 0.85), { x, y: y - 0.025 * u, z: z + 0.012 * u, shine: 0.2 });
  both((c) => {
    k.add(sweep([
      { at: [x + c * 0.016 * M.leg, y - 0.005 * u, z + 0.014 * u], w: 0.017 * M.leg, h: 0.022 * M.leg },
      { at: [x + c * 0.019 * M.leg, y - 0.04 * u, z + 0.018 * u], w: 0.02 * M.leg, h: 0.028 * M.leg },
    ], { sides: 9, ends: ["open", 0] }), hoofCol, { shine: 0.25 });
  });
}

/** Double-headed notched great axe with fuller groove, razor bevels, and riveted iron socket. */
function buildGreatAxe(k: Kit): void {
  k.group({ rx: 0.16, rz: 0.07 }, () => k.group({ ry: 1.3 }, () => {
    const thick = 0.0145;
    const long = 0.33;
    const foot = -0.2;
    const s = 1.1;
    k.add(sweep([
      { at: [0, foot, 0], w: thick * 1.05 },
      { at: [0, 0, 0], w: thick },
      { at: [0, long, 0], w: thick * 0.92 },
    ], { sides: 12, ends: [0.004, "open"] }), WOOD);
    k.add(lathe([[thick * 1.35, foot - 0.012], [thick * 1.2, foot + 0.024]], 12, { ends: [0.004, "open"] }), DARK_STEEL, { shine: 0.72 });
    k.add(lathe(Array.from({ length: 11 }, (_, i) => [thick * (i % 2 ? 1.32 : 1.15), -0.045 + i * 0.009] as const), 12, { ends: ["open", "open"] }), DARK_LEATHER);

    k.group({ y: long - 0.045 * s, s }, () => {
      k.add(lathe([[0.022, -0.046], [0.026, 0], [0.022, 0.048]], 12, { ends: ["open", "open"] }), DARK_STEEL, { shine: 0.68 });
      k.add(shape.cone(0.017, 0.072, 6), STEEL, { y: 0.078, shine: 0.88 });
      for (const y of [-0.026, 0, 0.026]) {
        k.add(new SphereGeometry(0.0055, 6, 4), GOLD, { z: 0.024, y, shine: 0.82 });
        k.add(new SphereGeometry(0.0055, 6, 4), GOLD, { z: -0.024, y, shine: 0.82 });
      }
      for (const d of [1, -1] as const) {
        const blade: [number, number][] = [
          [0.01, -0.024], [0.046, -0.036], [0.088, -0.088], [0.116, -0.048],
          [0.125, -0.01], [0.112, 0.004], [0.126, 0.018], [0.115, 0.056],
          [0.088, 0.082], [0.046, 0.034], [0.01, 0.026],
        ];
        k.add(plate(d > 0 ? blade : blade.map(([x, y]): [number, number] => [-x, y]).reverse(), 0.018, 0.006), (x) => (Math.abs(x) > 0.095 ? EDGE : Math.abs(x) < 0.05 ? DARK_STEEL : STEEL), { shine: 0.9 });
      }
    });
  }));
}

/** Tall curved shield with riveted iron rim, owner banner planks, boss, and gold-collared ivory bull horns. */
function buildShieldWithBanner(k: Kit, foreL: V3, banner: number): void {
  const thick = (0.03 * M.arm) / M.unit;
  const ry = Math.atan2(-foreL[2], foreL[0]);
  const at = (t: number, off: number): { x: number; y: number; z: number; ry: number } => ({ x: foreL[0] * t + Math.sin(ry) * off, y: foreL[1] * t, z: foreL[2] * t + Math.cos(ry) * off, ry });
  const long = Math.hypot(foreL[0], foreL[2]) || 1;
  for (const t of [0.42 - 0.24, 0.42 + 0.2]) {
    k.group(at(t, 0), () => k.add(sweep([-1, -0.6, 0.6, 1].map((a) => ({ at: [0, a * thick * 1.15, Math.abs(a) === 1 ? thick * 1.2 : -thick * 1.12] as const, w: 0.009, h: 0.003 })), { sides: 4, ends: ["open", "open"] }), DARK_LEATHER, { rz: Math.atan2(foreL[1], long) }));
  }

  k.group({ ...at(0.42, thick * 0.9), ry: ry - 0.25 }, () => {
    const basePts: [number, number][] = [
      [0, -0.15], [0.062, -0.122], [0.09, -0.05], [0.096, 0.05], [0.086, 0.12],
      [0.046, 0.134], [0, 0.124], [-0.046, 0.134], [-0.086, 0.12], [-0.096, 0.05],
      [-0.09, -0.05], [-0.062, -0.122],
    ];
    const outline = Array.from({ length: 24 }, (_, i) => {
      const a = basePts[Math.floor(i / 2)]!;
      const b = basePts[(Math.floor(i / 2) + 1) % basePts.length]!;
      const f = (i % 2) * 0.5;
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f] as [number, number];
    });
    const bulge = (x: number, y: number): number => 0.036 * (1 - (x * x + y * y) / 0.032);

    const frontShells = [0.96, 0.74, 0.45, 0.02].map((s) => [...outline, outline[0]!].map(([x, y]): V3 => [x * s, y * s, bulge(x * s, y * s) + 0.005]));
    const backShells = [0.02, 0.5, 0.96].map((s) => [...outline, outline[0]!].map(([x, y]): V3 => [x * s, y * s, bulge(x * s, y * s) - 0.005]));
    k.add(sheet(frontShells, 0), (x) => shade(banner, Math.floor(x / 0.028 + 5) % 2 ? 0.97 : 1.05), { crisp: true });
    k.add(sheet(backShells.reverse(), 0), (x) => shade(WOOD, Math.floor(x / 0.028 + 5) % 2 ? 0.9 : 1.02), { crisp: true });

    // Bevelled iron border rim + dome rivets.
    k.add(sweep([...outline, outline[0]!].map(([x, y]) => ({ at: [x * 1.02, y * 1.01, bulge(x, y) + 0.003] as V3, w: 0.009, h: 0.0095 })), { sides: 6, ends: ["open", "open"], side: [0, 0, 1] }), STEEL, { shine: 0.78 });
    outline.forEach(([x, y], i) => {
      if (i % 2 === 0) k.add(new SphereGeometry(0.0055, 6, 4), GOLD, { x: x * 1.01, y, z: bulge(x, y) + 0.011, shine: 0.8 });
    });

    // Fluted central iron boss with brass flange rivets.
    k.add(lathe([[0.034, 0], [0.031, 0.006], [0.024, 0.016], [0.01, 0.027]], 14, { ends: ["open", 0.003] }), STEEL, { z: bulge(0, 0) + 0.004, rx: Math.PI / 2, shine: 0.88 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      k.add(new SphereGeometry(0.004, 5, 4), GOLD, { x: Math.cos(a) * 0.029, y: Math.sin(a) * 0.029, z: bulge(0, 0) + 0.007, shine: 0.8 });
    }

    // Gold-collared ivory bull horns mounted cleanly on the shield face.
    both((s) => {
      const on = (x: number, y: number): V3 => [s * x, y, bulge(x, y) + 0.011];
      const hornPts = smooth([
        { at: on(0.018, 0.012), w: 0.013 },
        { at: on(0.05, 0.022), w: 0.0125 },
        { at: on(0.068, 0.056), w: 0.009 },
        { at: on(0.058, 0.09), w: 0.0015 },
      ], 10);
      k.add(sweep(hornPts, { sides: 10, ends: ["open", "open"], side: [0, 0, 1] }), (x) => (Math.abs(x) < 0.032 ? GOLD : HORN), { shine: 0.45, crisp: true });
    });
    for (const [x, y] of [[0, 0.1], [0.07, -0.06], [-0.07, -0.06], [0, -0.115]] as const) {
      k.add(new SphereGeometry(0.0085, 7, 5), GOLD, { x, y, z: bulge(x, y) + 0.009, shine: 0.78 });
    }
  });
}

function buildMinotaur(k: Kit, banner: number): void {
  const reach = M.upper + M.fore;
  const twist = STANCE.twist;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -twist);
  const hintL = turned(STANCE.elbowL, -twist);
  const left = elbow([M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0], hands.L, M.upper, M.fore, hintL);
  const seen = (from: V3, to: V3): V3 => turned([(to[0] - from[0]) / M.unit, (to[1] - from[1]) / M.unit, (to[2] - from[2]) / M.unit], twist);
  const foreL = seen(left.end, left.mid);

  both((side) => {
    const hip: V3 = [side * M.hip.x, M.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * M.hip.x * 1.35, M.hip.y - (M.thigh + M.shin) * 0.985, forward], M.thigh, M.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      const thighRings: Ring[] = smooth([
        { at: lerp(hip, mid, 0.1), w: 0.036 * M.leg },
        { at: lerp(hip, mid, 0.45), w: 0.04 * M.leg },
        { at: lerp(hip, mid, 1.05), w: 0.031 * M.leg },
      ], 7);
      k.add(sweep(thighRings, { sides: 16, ends: ["open", 0.015 * M.leg] }), MANE);
      pelt(k, thighRings, [
        { t: 0.35, from: -Math.PI, to: Math.PI * 0.85, n: 8 },
        { t: 0.68, from: -Math.PI, to: Math.PI * 0.85, n: 7 },
      ], () => ({
        long: 0.05, w: 0.019, flow: [0, -1, 0], lift: 0.14, colour: MANE, tip: shade(MANE, 0.78), flat: true,
      }));
      buildKiltHalf(k, banner, side);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, end, mid));
    });
  });

  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k)));
    k.group({ ry: twist }, () => {
      buildChestOverlay(k, -twist * 0.3);
      k.group({ ry: -twist }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k)));

      const buildArm = (side: 1 | -1, handPt: V3, hint: V3, hold: (hand: V3) => void): void => {
        const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0];
        const { mid, end } = elbow(shoulder, handPt, M.upper, M.fore, hint);
        const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * M.arm });
        const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * M.arm });
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);
        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              const armRings = smooth([
                up(-0.16, 0.031), up(0.24, 0.04), up(0.86, 0.031),
                down(0.18, 0.031), down(0.45, 0.032), down(0.84, 0.024),
              ], 12);
              k.add(sweep(armRings, { sides: 18, ends: [0.014 * M.arm, "open"] }), (_x, y) => (y < mid[1] ? shade(HIDE, 0.96) : HIDE));
            });
            const w = 0.034 * M.arm;
            k.add(sweep([
              { at: mix(mid, end, 0.4), w: w * 1.0 },
              { at: mix(mid, end, 0.52), w: w * 0.98 },
              { at: mix(mid, end, 0.74), w: w * 0.87 },
              { at: mix(mid, end, 0.84), w: w * 0.84 },
            ], { sides: 16, ends: ["open", "open"] }), (x, y, z) => {
              const along = [end[0] - mid[0], end[1] - mid[1], end[2] - mid[2]] as const;
              const t = ((x - mid[0]) * along[0] + (y - mid[1]) * along[1] + (z - mid[2]) * along[2]) / Math.hypot(...along) ** 2;
              return t < 0.53 || t > 0.75 ? STEEL : LEATHER;
            }, { crisp: true, shine: 0.48 });
            // Brass studs along the forearm bracer.
            for (const f of [0.46, 0.79]) {
              const p = mix(mid, end, f);
              k.add(new SphereGeometry(0.0065, 6, 4), GOLD, { x: p[0], y: p[1] + w * 0.92, z: p[2], shine: 0.8 });
            }
            buildHand(k, end, mid);
            hold(end);
          });
        });
      };

      buildArm(-1, hands.R, hintR, (hand) => {
        k.part("weapon", hand, () => k.group({ x: hand[0], y: hand[1], z: hand[2], ry: -twist, s: M.unit }, () => buildGreatAxe(k)));
      });
      buildArm(1, hands.L, hintL, (hand) => {
        k.group({ x: hand[0], y: hand[1], z: hand[2], ry: -twist, s: M.unit }, () => buildShieldWithBanner(k, foreL, banner));
      });
    });
  });

  const ty = M.waist.y - 0.03;
  const line: readonly V3[] = [[0, ty, -0.09], [0, ty - 0.02, -0.15], [0.01, ty - 0.09, -0.19], [0.02, ty - 0.17, -0.2], [0.03, ty - 0.23, -0.215]];
  const at = (i: number): Ring => ({ at: line[i]!, w: 0.019 * (1 - (i / 4) ** 1.2 * 0.94) });
  k.part("tail", line[0]!, () => {
    k.soft((_x, _y, z) => (line[0]![2] - z) / 0.06 + 0.2, () => k.add(sweep(smooth([at(0), at(1), at(2)], 6), { sides: 10, ends: ["open", "open"] }), HIDE));
    k.part("tailEnd", line[2]!, () => k.soft((_x, y, z) => Math.hypot(y - line[2]![1], z - line[2]![2]) / 0.05, () => {
      k.add(sweep(smooth([at(2), at(3), at(4)], 6), { sides: 10, ends: ["open", 0.004] }), HIDE);
      k.add(sweep([
        { at: line[3]!, w: 0.014 },
        { at: line[4]!, w: 0.024 },
        { at: [0.035, ty - 0.28, -0.225], w: 0.002 },
      ], { sides: 8, ends: ["open", "open"] }), MANE);
    }));
  });
}

export const minotaurs: Finished = {
  gait: ordinary.gait,
  build: buildMinotaur,
};
