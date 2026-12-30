// Very-high-detail Horsebowmen: fleet desert horse with sculpted Arabian head, brass-studded
// bridle with layered banner tassels, combed multi-strand mane and fluted tail; pointed sand-trimmed
// banner blanket with woven gold filigree, stitched steppefolk saddle with arched stirrup irons,
// studded breast-collar with medallion and strapped rolled rug; steppefolk rider in pleated sand sleeves,
// sculpted sheepskin-trimmed waistcoat, banner tunic, pleated desert scarf with gold-corded banner
// headband, expressive bearded face with sculpted eyes, articulated fingers, feathered quiver and composite recurve bow.
import { BufferAttribute, SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { byCell } from "../hero-form";
import { horsebowmen as ordinary } from "../horsebowmen";
import { STEPPEFOLK } from "../steppefolk";
import { lock, tone } from "../pelt";
import { BOWMEN } from "../sets";
import { both, CREAM, DARK_LEATHER, GOLD, shade, STEEL, WOOD } from "../soldier";
import { type BowLook, drawn } from "../special-archery";

const COAT = 0xc98f52;
const COAT_DARK = 0x9b6836;
const COAT_LIGHT = 0xdba468;
const MANE = 0x3f3029;
const MANE_LIGHT = 0x5d493f;
const SOCK = 0x54423a;
const HOOF = 0x3b302a;
const SKIN = STEPPEFOLK.skin;
const HAIR = 0x3f2c22;
const SAND = 0xf0dcae;
const SADDLE_HIDE = 0xa8693a;
const VEST_HIDE = 0xb8834c;

const SHORT: BowLook = { tip: 0.18, back: 0.07, wood: 0x9a5a30, recurve: 0.05, thick: 1.3, yaw: 0.2 };
const M = STEPPEFOLK.m;
const TWIST = -0.95;
const SEAT = { y: 0.485, z: -0.02, spread: 0.125 } as const;
const STANCE = { ...BOWMEN.stance, twist: TWIST, ...drawn(M, TWIST, [0.1, M.shoulder.y + 0.01, 0.212], SHORT) };

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

const coatPaint: Paint = (_x, y, _z, n) => {
  const belly = y < 0.31 ? Math.min(1, (0.31 - y) / 0.07) : 0;
  const base = tone(COAT, COAT_LIGHT, Math.max(0, n.y * 0.55));
  return tone(base, COAT_DARK, belly * 0.65);
};

function buildDesertHorse(k: Kit, banner: number): void {
  const g = 0.84;
  // Fleet Arabian barrel with slim waist, sculpted shoulder/haunch and dorsal line.
  const barrel = smooth([
    { at: [0, 0.372, -0.235], w: 0.05 * g, h: 0.052 },
    { at: [0, 0.372, -0.19], w: 0.094 * g, h: 0.094 },
    { at: [0, 0.366, -0.1], w: 0.096 * g, h: 0.092 },
    { at: [0, 0.356, 0.02], w: 0.094 * g, h: 0.088 },
    { at: [0, 0.362, 0.13], w: 0.092 * g, h: 0.102 },
    { at: [0, 0.378, 0.195], w: 0.07 * g, h: 0.082 },
  ], 64);
  k.add(sweep(barrel, { sides: 64, ends: [0.02, 0.034] }), coatPaint);

  // Subtle pectoral & haunch muscle sculpt.
  both((s) => {
    k.add(new SphereGeometry(0.044, 24, 16), coatPaint, { x: s * 0.038, y: 0.35, z: 0.16, s: [0.82, 1.15, 0.9] });
    k.add(new SphereGeometry(0.048, 24, 16), coatPaint, { x: s * 0.046, y: 0.37, z: -0.155, s: [0.82, 1.12, 1.1] });
  });

  // 4 slim desert legs with exact horse.ts pivots.
  const legs: readonly [side: 1 | -1, z: number, front: boolean, step: number][] = [
    [1, 0.135, true, 0.028],
    [-1, 0.135, true, -0.02],
    [1, -0.165, false, -0.03],
    [-1, -0.165, false, 0.016],
  ];
  for (const [side, z, front, step] of legs) {
    const top: V3 = [side * (front ? 0.054 : 0.058), front ? 0.35 : 0.36, z];
    const knee: V3 = [side * 0.066, 0.17, z + (front ? 0.012 : -0.034) + step * 0.5];
    const fetlock: V3 = [side * 0.068, 0.045, z + (front ? 0 : -0.012) + step];
    const [upper, lower] = front
      ? ([side > 0 ? "legL" : "legR", side > 0 ? "shinL" : "shinR"] as const)
      : ([side > 0 ? "legBL" : "legBR", side > 0 ? "shinBL" : "shinBR"] as const);
    k.part(upper, top, () => {
      k.add(sweep(smooth([
        { at: top, w: 0.034 * g, h: (front ? 0.05 : 0.066) * g },
        { at: [knee[0], 0.25, (z * 1.4 + knee[2] * 0.6) / 2], w: 0.036 * g, h: (front ? 0.041 : 0.05) * g },
        { at: knee, w: 0.024 * g, h: 0.026 * g },
      ], 32), { sides: 40, ends: ["open", "open"] }), coatPaint);
      k.add(new SphereGeometry(0.024 * g, 24, 18), coatPaint, { x: knee[0], y: knee[1], z: knee[2] });
      k.part(lower, knee, () => {
        k.add(sweep(smooth([
          { at: knee, w: 0.0235 * g, h: 0.025 * g },
          { at: [fetlock[0], 0.095, (knee[2] + fetlock[2]) / 2], w: 0.0185 * g, h: 0.0195 * g },
          { at: fetlock, w: 0.0235 * g, h: 0.0255 * g },
        ], 32), { sides: 36, ends: ["open", "open"] }), (_x, y) => (y > 0.145 ? tone(SOCK, COAT, (y - 0.145) / 0.025) : SOCK));
        k.add(lathe([[0.032, 0], [0.028, 0.014], [0.024, 0.046]], 36, { ends: ["open", "open"] }), (_x, y) => (y < 0.008 ? 0x626a73 : HOOF), { x: fetlock[0], z: fetlock[2] + 0.008, shine: 0.25, crisp: true });
      });
    });
  }

  // Arched horse neck + combed flowing mane + sculpted Arabian head + bridle tassels.
  k.part("neck", [0, 0.4, 0.16], () => {
    const neckRings = smooth([
      { at: [0, 0.385, 0.145], w: 0.07 * g, h: 0.098 },
      { at: [0, 0.48, 0.205], w: 0.05 * g, h: 0.076 },
      { at: [0, 0.57, 0.25], w: 0.04 * g, h: 0.058 },
      { at: [0, 0.635, 0.285], w: 0.037 * g, h: 0.048 },
    ], 42);
    k.soft((_x, y) => (y - 0.36) / 0.12, () => {
      k.add(sweep(neckRings, { sides: 44, ends: ["open", "open"] }), coatPaint);
      // Combed mane along the left crest with dense locks.
      const crest: V3[] = [[0, 0.448, 0.085], [0, 0.535, 0.14], [0, 0.625, 0.205], [0, 0.685, 0.262]];
      const n = 35;
      const along = Array.from({ length: n }, (_, i): V3 => {
        const t = (i / (n - 1)) * (crest.length - 1);
        const j = Math.min(crest.length - 2, Math.floor(t));
        return lerp(crest[j]!, crest[j + 1]!, t - j);
      });
      const drop = (i: number): number => 0.066 + Math.sin(((i + 0.5) / n) * Math.PI) * 0.018 + (i % 2 ? 0 : 0.034);
      const top = along.map(([, y, z]): V3 => [-0.008, y + 0.016, z - 0.004]);
      const mid1 = along.map(([, y, z], i): V3 => [0.018 * g - (i % 2 ? 0.003 : 0), y + 0.012, z + 0.001]);
      const bulge = along.map(([, y, z], i): V3 => [0.036 * g - (i % 2 ? 0.006 : 0), y + 0.008, z + 0.006]);
      const mid2 = along.map(([, y, z], i): V3 => [(0.054 - (i / (n - 1)) * 0.01) * g - (i % 2 ? 0.008 : 0), y - drop(i) * 0.45, z + 0.014 + drop(i) * 0.15]);
      const ends = along.map(([, y, z], i): V3 => [(0.072 - (i / (n - 1)) * 0.02) * g - (i % 2 ? 0.009 : 0), y - drop(i), z + 0.022 + drop(i) * 0.3]);
      k.add(sheet([top, mid1, bulge, mid2, ends], 0.003), byCell(n - 1, (_r, c) => (c % 2 ? MANE_LIGHT : MANE)));
    });

    k.part("head", [0, 0.655, 0.285], () => {
      k.group({ y: 0.655, z: 0.29, rx: 0.72 }, () => {
        const headRings = smooth([
          { at: [0, 0.018, -0.035], w: 0.034, h: 0.04 },
          { at: [0, 0.008, 0.02], w: 0.046, h: 0.053 },
          { at: [0, 0.008, 0.085], w: 0.031, h: 0.035 },
          { at: [0, 0.002, 0.142], w: 0.029, h: 0.031 },
        ], 40);
        k.add(sweep(headRings, { sides: 44, ends: ["open", 0.014] }), (_x, _y, z) => (z > 0.125 ? tone(COAT, shade(COAT, 0.6), (z - 0.125) / 0.025) : COAT));
        k.add(sheet([[[-0.01, 0.055, 0.028], [0.01, 0.055, 0.028]], [[-0.009, 0.049, 0.06], [0.009, 0.049, 0.06]], [[-0.008, 0.044, 0.092], [0.008, 0.044, 0.092]]], 0), 0xf0e6d6, { y: 0.0005 });
        // Leather bridle: noseband, cheek straps, browband, bit rings and banner tassels.
        k.add(lathe([[1, -0.0075], [1, 0.0075]], 32, { ends: ["open", "open"] }), DARK_LEATHER, { z: 0.09, y: 0.007, rx: Math.PI / 2, s: [0.0345, 1, 0.0385] });
        k.add(sweep(smooth([
          { at: [-0.038, 0.044, 0.012], w: 0.0045, h: 0.003 },
          { at: [0, 0.056, 0.022], w: 0.005, h: 0.003 },
          { at: [0.038, 0.044, 0.012], w: 0.0045, h: 0.003 },
        ], 12), { sides: 12, ends: ["open", "open"], side: [0, 1, 0] }), DARK_LEATHER);
        k.add(new SphereGeometry(0.0075, 14, 10), GOLD, { y: 0.056, z: 0.026, shine: 0.75 });
        both((s) => {
          k.add(sweep(smooth([
            { at: [s * 0.038, 0.042, 0.012], w: 0.0045, h: 0.003 },
            { at: [s * 0.034, 0.01, 0.088], w: 0.0045, h: 0.003 },
            { at: [s * 0.03, -0.006, 0.122], w: 0.004, h: 0.003 },
          ], 14), { sides: 10, ends: ["open", "open"], side: [0, 1, 0] }), DARK_LEATHER);
          k.add(new SphereGeometry(0.0036, 8, 6), GOLD, { x: s * 0.035, y: 0.022, z: 0.06, shine: 0.8 });
          k.add(shape.ring(0.009, 0.0025), GOLD, { x: s * 0.032, y: -0.008, z: 0.122, ry: Math.PI / 2, shine: 0.8 });
          k.add(new SphereGeometry(0.0125, 18, 14), 0x1c1412, { x: s * 0.041, y: 0.024, z: 0.028, s: [0.55, 1.0, 1.15] });
          k.add(new SphereGeometry(0.0035, 10, 8), 0xffffff, { x: s * 0.045, y: 0.027, z: 0.033 });
          k.add(new SphereGeometry(0.0045, 10, 8), 0x241814, { x: s * 0.017, y: 0.008, z: 0.145, s: [0.7, 1, 0.5] });
          k.add(sweep(smooth([
            { at: [s * 0.022, 0.046, -0.018], w: 0.014, h: 0.006 },
            { at: [s * 0.026, 0.078, -0.028], w: 0.011, h: 0.005 },
            { at: [s * 0.03, 0.104, -0.042], w: 0.002, h: 0.002 },
          ], 10), { sides: 14, ends: ["open", 0.001], side: [0, 0, 1] }), (_x, _y, z) => (z > -0.028 ? shade(COAT, 0.82) : COAT));
          // Layered bridle tassels in owner banner colour with gold cord caps.
          k.group({ x: s * 0.044, y: -0.018, z: 0.082, rx: -0.7 }, () => {
            k.add(lathe([[0.007, 0.01], [0.009, 0.018]], 16), GOLD, { shine: 0.75 });
            k.add(sweep(smooth([
              { at: [0, 0.012, 0], w: 0.007 },
              { at: [0, -0.014, 0], w: 0.013 },
              { at: [0, -0.036, 0], w: 0.016 },
            ], 10), { sides: 20, ends: ["open", 0.002] }), (_x, y) => (y > 0.004 ? GOLD : banner), { crisp: true });
          });
        });
        lock(k, { at: [0, 0.056, 0.006], out: [0, 0.7, 0.7] }, { long: 0.072, w: 0.016, flow: [0, -0.2, 1], lift: 0.25, colour: MANE, tip: MANE_LIGHT });
      });
    });
  });

  // Flowing multi-strand horse tail with exact pivot [0, 0.42, -0.24].
  k.part("tail", [0, 0.42, -0.24], () => k.soft((_x, y) => (0.44 - y) / 0.1, () => {
    const core = smooth([
      { at: [0, 0.43, -0.222], w: 0.017 },
      { at: [0, 0.41, -0.276], w: 0.031 },
      { at: [0, 0.31, -0.31], w: 0.044, h: 0.038 },
      { at: [0, 0.2, -0.302], w: 0.032, h: 0.028 },
      { at: [0, 0.125, -0.3], w: 0.004 },
    ], 42);
    const tg = sweep(core, { sides: 44, ends: ["open", 0.003] });
    const tp = tg.getAttribute("position") as BufferAttribute;
    for (let j = 1; j < 42; j++) {
      const c = core[j]!.at;
      for (let i = 0; i < 44; i++) {
        const idx = j * 44 + i;
        const f = i % 2 ? 0.85 : 1.12;
        tp.setX(idx, c[0] + (tp.getX(idx) - c[0]) * f);
        tp.setZ(idx, c[2] + (tp.getZ(idx) - c[2]) * f);
      }
    }
    tg.computeVertexNormals();
    k.add(tg, (x, y) => tone(MANE, MANE_LIGHT, (y - 0.12) * 1.4 + Math.sin(x * 110) * 0.2));
  }));

  // Studded leather breast-collar (`y: 0.36, z: 0.12, w: 0.088, h: 0.115`).
  const turns = Array.from({ length: 19 }, (_, i) => -1.6 + (i / 18) * 3.2);
  const strapAt = (a: number, dy: number): V3 => [Math.sin(a) * 0.088, 0.36 + dy + Math.abs(a) * 0.02, 0.12 + Math.cos(a) * 0.115];
  k.add(sheet([-0.014, -0.007, 0, 0.007, 0.014].map((dy) => turns.map((a) => strapAt(a, dy))), 0.004), 0x9a5a34);
  k.add(lathe([[0.018, -0.005], [0.021, 0], [0.018, 0.005]], 28, { ends: [0, 0] }), GOLD, { y: 0.36, z: 0.239, rx: Math.PI / 2, shine: 0.75 });
  k.add(new SphereGeometry(0.0075, 12, 8), banner, { y: 0.36, z: 0.244, shine: 0.65 });
  for (const a of [-1.35, -1.0, -0.65, -0.35, 0.35, 0.65, 1.0, 1.35]) {
    const p = strapAt(a, 0);
    k.add(new SphereGeometry(0.0055, 12, 8), GOLD, { x: p[0] * 1.03, y: p[1], z: p[2] + 0.004, shine: 0.75 });
  }

  // Pointed desert blanket in vivid owner's banner colour with scalloped sand-cream hem & gold trim.
  const across = [
    1, 0.96, 0.92, 0.88, 0.84, 0.79, 0.74, 0.61, 0.48, 0.36, 0.24, 0.12, 0,
    -0.12, -0.24, -0.36, -0.48, -0.61, -0.74, -0.79, -0.84, -0.88, -0.92, -0.96, -1,
  ];
  const zOffsets = Array.from({ length: 27 }, (_, i) => -1 + (i / 26) * 2);
  const blankRows = zOffsets.map((e, i) =>
    across.map((a, c): V3 => {
      const t = Math.abs(a);
      const cut = (c < 4 || c > 20) && i % 3 === 0 ? 0.026 : 0;
      if (t > 0.74) return [Math.sign(a) * 0.102, 0.36 - ((t - 0.74) / 0.26) * 0.075 + cut, -0.03 + e * 0.12];
      const ang = (a / 0.74) * (Math.PI / 2);
      return [Math.sin(ang) * 0.1, 0.36 + Math.cos(ang) * 0.112, -0.03 + e * 0.12];
    }),
  );
  k.add(sheet(blankRows, 0.0035), byCell(across.length - 1, (row, col) => {
    const isPointHem = col <= 1 || col >= across.length - 3;
    const isGoldBorder = col === 2 || col === 3 || col === across.length - 4 || col === across.length - 5;
    if (isPointHem) return SAND;
    if (isGoldBorder) return shade(GOLD, 0.95);
    return shade(banner, row % 2 ? 1.05 : 0.96);
  }));

  // Sculpted desert leather saddle (`y: 0.472, z: -0.02, w: 0.9`) with high pommel & cantle.
  k.add(sweep(smooth([
    { at: [0, 0.486, -0.105], w: 0.058, h: 0.026 },
    { at: [0, 0.468, -0.02], w: 0.064, h: 0.018 },
    { at: [0, 0.488, 0.058], w: 0.046, h: 0.028 },
  ], 24), { sides: 32, ends: [0.012, 0.012] }), (_x, y) => (y > 0.486 ? DARK_LEATHER : SADDLE_HIDE));

  // Rolled woven rug behind the saddle with spiral ends & leather cinch straps.
  k.add(lathe([[0.029, -0.106], [0.033, -0.06], [0.034, 0], [0.033, 0.06], [0.029, 0.106]], 32), (_x, y) => {
    if (Math.abs(y) > 0.075) return GOLD;
    return Math.abs(y) > 0.058 ? SAND : shade(banner, 0.82);
  }, { y: 0.485, z: -0.15, rz: Math.PI / 2, crisp: true });
  for (const x of [-0.055, 0.055]) {
    k.add(lathe([[0.036, -0.008], [0.036, 0.008]], 24), DARK_LEATHER, { x, y: 0.485, z: -0.15, rz: Math.PI / 2 });
    k.add(new SphereGeometry(0.0055, 10, 8), GOLD, { x, y: 0.52, z: -0.145, shine: 0.75 });
  }
}

function buildRiderHead(k: Kit, banner: number): void {
  k.group({ y: M.head.y, z: M.head.z, s: M.head.r / 0.07 }, () => {
    k.add(sweep(smooth([
      { at: [0, -0.082, 0.016], w: 0.024, h: 0.022 },
      { at: [0, -0.062, 0.01], w: 0.046, h: 0.046 },
      { at: [0, -0.024, 0.004], w: 0.063, h: 0.063 },
      { at: [0, 0.02, 0], w: 0.067, h: 0.066 },
    ], 24), { sides: 44, ends: [0.005, "open"] }), (_x, y, z) => (z > 0.02 && y < 0 ? shade(SKIN, 1.04) : SKIN));
    k.add(sweep(smooth([
      { at: [0, -0.12, -0.01], w: 0.035 },
      { at: [0, -0.05, -0.004], w: 0.032 },
    ], 12), { sides: 24, ends: ["open", "open"] }), shade(SKIN, 0.86));

    // Nose, moustache, trimmed dark beard, brows & eyes.
    k.add(sweep(smooth([
      { at: [0, 0.012, 0.061], w: 0.007, h: 0.006 },
      { at: [0, -0.012, 0.071], w: 0.01, h: 0.009 },
      { at: [0, -0.024, 0.073], w: 0.012, h: 0.009 },
      { at: [0, -0.03, 0.066], w: 0.008, h: 0.007 },
    ], 12), { sides: 18, ends: ["open", 0.002] }), shade(SKIN, 0.96));
    const beard = sweep(smooth([
      { at: [0, -0.112, 0.036], w: 0.012, h: 0.012 },
      { at: [0, -0.074, 0.032], w: 0.044, h: 0.035 },
      { at: [0, -0.04, 0.02], w: 0.058, h: 0.05 },
    ], 18), { sides: 32, ends: [0.005, "open"] });
    const bg = beard.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < bg.count; i++) if (i % 32 % 2) bg.setX(i, bg.getX(i) * 0.85);
    beard.computeVertexNormals();
    k.add(beard, HAIR);

    both((s) => {
      k.add(sweep(smooth([
        { at: [s * 0.003, -0.035, 0.068], w: 0.005 },
        { at: [s * 0.016, -0.039, 0.064], w: 0.005 },
        { at: [s * 0.028, -0.048, 0.052], w: 0.002 },
      ], 10), { sides: 12, ends: [0.001, "open"], side: [0, 1, 0] }), HAIR);
      k.add(new SphereGeometry(0.0115, 18, 12), 0xf3ece0, { x: s * 0.026, y: -0.002, z: 0.056, s: [1.0, 0.95, 0.55] });
      k.add(new SphereGeometry(0.0075, 14, 10), 0x261812, { x: s * 0.0255, y: -0.002, z: 0.06, s: [0.9, 1.05, 0.5] });
      k.add(new SphereGeometry(0.0032, 8, 6), 0xffffff, { x: s * 0.026 + 0.003, y: 0.002, z: 0.064 });
      k.add(sweep(smooth([
        { at: [s * 0.012, 0.013, 0.062], w: 0.005 },
        { at: [s * 0.028, 0.018, 0.06], w: 0.0055 },
        { at: [s * 0.042, 0.012, 0.052], w: 0.004 },
      ], 10), { sides: 12, ends: ["open", "open"], side: [0, 1, 0] }), HAIR);
    });

    // Layered wound desert scarf (`SAND`) with pleated folds, banner headband (`agal`) and draping neck cloth.
    const wrap = sweep(smooth([
      { at: [0, 0.014, -0.004], w: 0.08, h: 0.077 },
      { at: [0, 0.042, -0.01], w: 0.095, h: 0.09 },
      { at: [0, 0.078, -0.014], w: 0.081, h: 0.077 },
      { at: [0, 0.099, -0.014], w: 0.043, h: 0.041 },
    ], 26), { sides: 44, ends: ["open", 0.012] });
    const wp = wrap.getAttribute("position") as BufferAttribute;
    for (let j = 0; j < 26; j++) {
      for (let i = 0; i < 44; i++) {
        const idx = j * 44 + i;
        const fold = 1 + Math.sin(j * 0.9 + i * 0.35) * 0.035;
        wp.setXYZ(idx, wp.getX(idx) * fold, wp.getY(idx), wp.getZ(idx) * fold);
      }
    }
    wrap.computeVertexNormals();
    k.add(wrap, (_x, y) => (y > 0.056 ? shade(SAND, 0.96) : SAND), { rx: -0.1 });

    // Banner-coloured headband with gold rope cord trim.
    k.add(lathe([[0.086, 0.027], [0.096, 0.035], [0.096, 0.049], [0.086, 0.057]], 44, { ends: ["open", "open"] }), (_x, y) => (Math.abs(y - 0.042) > 0.011 ? GOLD : banner), { z: -0.007, rx: -0.12, s: [1.02, 1, 0.98], crisp: true });

    // Flowing scarf tail down the neck and back with subtle cloth pleats.
    const drape = sweep(smooth([
      { at: [0, -0.175, -0.078], w: 0.048, h: 0.013 },
      { at: [0, -0.115, -0.058], w: 0.068, h: 0.026 },
      { at: [0, -0.055, -0.038], w: 0.075, h: 0.042 },
      { at: [0, 0.015, -0.022], w: 0.076, h: 0.058 },
    ], 24), { sides: 32, ends: [0.004, "open"] });
    const dp = drape.getAttribute("position") as BufferAttribute;
    for (let j = 0; j < 24; j++) {
      for (let i = 0; i < 32; i++) {
        const idx = j * 32 + i;
        if (i % 2) dp.setZ(idx, dp.getZ(idx) - 0.004);
      }
    }
    drape.computeVertexNormals();
    k.add(drape, (_x, y) => (y < -0.145 ? shade(banner, 0.9) : shade(SAND, 0.93)), { crisp: true });
  });
}

function buildRiderTorso(k: Kit, banner: number): void {
  const { waist, chest, shoulder, unit } = M;
  // Steppefolk tunic (mounted cut) in vivid owner's banner colour.
  const tunicRings = smooth([
    { at: [0, waist.y - 0.045 * unit, 0], w: waist.w * 1.16, h: waist.h * 1.16 },
    { at: [0, waist.y, 0], w: waist.w, h: waist.h },
    { at: [0, chest.y, 0.003], w: chest.w, h: chest.h },
    { at: [0, shoulder.y + 0.004, 0], w: chest.w * 0.96, h: chest.h * 0.86 },
    { at: [0, shoulder.y + 0.036 * unit, 0], w: 0.04 * unit, h: 0.036 * unit },
  ], 36);
  k.add(sweep(tunicRings, { sides: 54, ends: ["open", "open"], square: 2.3 }), shade(banner, 1.0));

  // Sheepskin waistcoat (`VEST_HIDE`) built as two crisp open front halves so the banner tunic shows cleanly down the middle.
  const vestAngles = Array.from({ length: 33 }, (_, i) => 0.36 + (i / 32) * (Math.PI * 2 - 0.72));
  const vestLevels: readonly [y: number, w: number, h: number][] = [
    [chest.y - 0.03, chest.w * 1.11, chest.h * 1.13],
    [chest.y - 0.022, chest.w * 1.11, chest.h * 1.125],
    [chest.y - 0.014, chest.w * 1.11, chest.h * 1.12],
    [chest.y + 0.001, chest.w * 1.1, chest.h * 1.1],
    [chest.y + 0.016, chest.w * 1.09, chest.h * 1.08],
    [shoulder.y + 0.006, chest.w * 1.05, chest.h * 1.0],
    [shoulder.y + 0.02, chest.w * 0.76, chest.h * 0.72],
    [shoulder.y + 0.035, 0.047, 0.043],
  ];
  const vestRows = vestLevels.map(([y, w, h]) =>
    vestAngles.map((a): V3 => {
      const [s, c] = [Math.sin(a), Math.cos(a)];
      const f = (Math.abs(s) ** 2.3 + Math.abs(c) ** 2.3) ** (-1 / 2.3);
      return [s * f * w, y, c * f * h + 0.002];
    }),
  );
  k.add(sheet(vestRows, 0.004), byCell(vestAngles.length - 1, (row, col) => {
    const isBottomHem = row === 0;
    const isLapel = col === 0 || col === vestAngles.length - 2;
    return isBottomHem || isLapel ? CREAM : VEST_HIDE;
  }));
  // Raised fluffy fleece trim along lapels and collar opening.
  both((s) => {
    k.add(sweep(smooth([
      { at: [s * 0.032, chest.y - 0.028, chest.h * 1.06], w: 0.0085, h: 0.007 },
      { at: [s * 0.031, chest.y + 0.016, chest.h * 1.02], w: 0.0085, h: 0.007 },
      { at: [s * 0.029, shoulder.y + 0.006, chest.h * 0.94], w: 0.008, h: 0.007 },
      { at: [s * 0.016, shoulder.y + 0.035, 0.041], w: 0.007, h: 0.006 },
    ], 14), { sides: 16, ends: [0.003, 0.003] }), CREAM);
  });
  // Leather lacing ties across the waistcoat chest.
  for (const y of [chest.y - 0.008, chest.y + 0.018]) {
    k.add(shape.box(0.046, 0.005, 0.005), DARK_LEATHER, { y, z: chest.h * 1.09 });
  }

  // Steppefolk sash/belt (`0xc2603a`) with bevelled folds, gold buckle & curved desert dagger.
  const beltS: V3 = [waist.w * 1.06, 1, waist.h * 1.06];
  k.add(lathe([[0.99, -0.018], [1.07, -0.012], [1.05, 0], [1.07, 0.012], [0.99, 0.018]], 44, { square: 2.3, ends: ["open", "open"] }), 0xc2603a, { y: waist.y, s: beltS });
  k.add(shape.box(0.028, 0.026, 0.01), GOLD, { y: waist.y, z: waist.h * 1.12, shine: 0.75 });
  k.add(new SphereGeometry(0.0075, 12, 8), banner, { y: waist.y, z: waist.h * 1.18, shine: 0.65 });

  // Curved desert dagger at the left hip.
  k.group({ x: waist.w * 1.05, y: waist.y - 0.01, z: 0.015, rx: 0.45, rz: -0.15 }, () => {
    k.add(sweep(smooth([
      { at: [0, 0.01, 0], w: 0.009, h: 0.014 },
      { at: [0, -0.055, 0.008], w: 0.008, h: 0.012 },
      { at: [0, -0.082, 0.024], w: 0.003, h: 0.004 },
    ], 12), { sides: 16, ends: ["open", 0.002] }), DARK_LEATHER);
    k.add(lathe([[0.008, 0.012], [0.007, 0.045]], 16), CREAM);
    k.add(shape.box(0.012, 0.007, 0.03), GOLD, { y: 0.012, shine: 0.75 });
  });

  // Back quiver (`x: -chest.w * 0.5, y: waist.y + 0.03, z: -chest.h - 0.03, rz: 0.7, rx: -0.2, s: 0.95`) with 5 arrows.
  k.group({ x: -chest.w * 0.5, y: waist.y + 0.03, z: -chest.h - 0.03, rz: 0.7, rx: -0.2, s: 0.95 }, () => {
    k.add(lathe([[0.026, -0.1], [0.032, -0.03], [0.036, 0.04], [0.037, 0.072]], 32, { ends: [0.004, "open"] }), SADDLE_HIDE);
    k.add(lathe([[0.04, 0.052], [0.041, 0.074]], 32, { ends: ["open", 0] }), DARK_LEATHER);
    k.add(lathe([[0.034, -0.02], [0.034, -0.008]], 32), GOLD, { shine: 0.65 });
    for (const [x, z, h, red] of [
      [-0.016, 0.006, 0.006, true],
      [0.014, 0.012, 0, false],
      [0.004, -0.014, 0.012, true],
      [-0.006, -0.006, 0.018, false],
      [0.012, -0.006, 0.008, true],
    ] as const) {
      k.add(sweep([{ at: [x, 0.068, z], w: 0.004 }, { at: [x, 0.114 + h, z], w: 0.004 }], { sides: 10, ends: ["open", "open"] }), WOOD);
      const fletch = red ? 0xc8402f : CREAM;
      for (let v = 0; v < 3; v++) {
        k.group({ x, y: 0.126 + h, z, ry: (v * Math.PI * 2) / 3 }, () => {
          k.add(plate([[0.002, -0.022], [0.014, -0.018], [0.013, 0.016], [0.002, 0.026]], 0.0025), fletch);
        });
      }
    }
  });
}

function buildHand(k: Kit, at: V3, from: V3): void {
  const size = 0.029 * M.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.82, 16, 12), SKIN, { x: c * 0.28, z: d * 0.28, s: [1, 1.05, 1] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const rings = [0, 0.18, 0.35, 0.54, 0.72, 0.88, 1].map((t): Ring => {
        const e = wrist + a + (b - a) * t;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.18) };
      });
      k.add(sweep(rings, { sides: 14, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(SKIN, 1.03));
    };
    [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.68, 3.9 - Math.abs(i - 1.5) * 0.15, 0.84, 0.24));
    finger(0.55, -0.35, -2.05, 0.9, 0.24, 0.14);
  });
}

function buildShortBow(k: Kit): void {
  const { tip, back, wood, recurve = 0, yaw = 0, thick = 1 } = SHORT;
  const nock = -back - 0.043;
  k.group({ ry: yaw }, () => {
    const depth = 0.018 + recurve + back - 0.012;
    const at = (t: number): V3 => [0, t * tip, 0.012 - depth * t * t + (Math.abs(t) > 0.9 ? recurve : 0)];
    const bowRings = smooth([-1, -0.82, -0.58, -0.3, 0, 0.3, 0.58, 0.82, 1].map((t) => ({
      at: at(t),
      w: (0.0155 - Math.abs(t) * 0.006) * thick,
      h: (0.0135 - Math.abs(t) * 0.005) * thick,
    })), 36);
    k.add(sweep(bowRings, { sides: 20, ends: [0.008, 0.008] }), (_x, y, z) => {
      if (Math.abs(y) > tip * 0.88) return CREAM;
      return z < -0.01 ? shade(wood, 0.82) : wood;
    }, { crisp: true });
    k.add(lathe([[0.0195, -0.032], [0.021, 0], [0.0195, 0.032]], 24), DARK_LEATHER, { z: 0.012 });
    for (const y of [-0.032, 0.032]) k.add(lathe([[0.022, y - 0.004], [0.022, y + 0.004]], 24), GOLD, { z: 0.012, shine: 0.7 });

    k.part("string", [0, 0, nock], () => {
      k.soft((_x, y) => 1 - Math.abs(y) / tip, () => both((s) => k.add(sweep([{ at: [0, 0, nock], w: 0.0036 }, { at: [0, s * tip, -back], w: 0.0036 }], { sides: 8, ends: ["open", "open"] }), 0xf4eedd)));
      k.part("arrow", [0, 0, nock], () => {
        k.add(sweep([{ at: [0, 0, nock], w: 0.006 }, { at: [0, 0.004, 0.09], w: 0.006 }], { sides: 14 }), CREAM);
        k.add(plate([[0, 0.042], [0.017, -0.016], [0, -0.004], [-0.017, -0.016]], 0.006, 0.002), STEEL, { y: 0.004, z: 0.104, rx: Math.PI / 2, shine: 0.85 });
        for (let v = 0; v < 3; v++) {
          k.group({ z: nock + 0.03, rz: (v * Math.PI * 2) / 3 }, () => {
            k.add(plate([[0.003, -0.018], [0.016, -0.014], [0.014, 0.016], [0.003, 0.022]], 0.0025), 0xc8402f, { rx: Math.PI / 2 });
          });
        }
      });
    });
  });
}

function buildHorsebowman(k: Kit, banner: number): void {
  buildDesertHorse(k, banner);

  const reach = M.upper + M.fore;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0], TWIST);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -TWIST);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -TWIST);
  const hintL = turned(STANCE.elbowL, -TWIST);

  k.group({ y: SEAT.y - M.hip.y, z: SEAT.z }, () => {
    k.part("rider", [0, M.hip.y, 0], () => {
      // Rider's seated thighs, curved-cuff riding boots, leather stirrup straps and stirrup irons.
      both((side) => {
        const hip: V3 = [side * M.hip.x, M.hip.y + 0.01, 0];
        const { mid, end } = elbow(hip, [side * SEAT.spread, M.hip.y - (M.thigh + M.shin) * 0.72, 0.03], M.thigh, M.shin, [side * 0.5, 0.2, 1]);
        k.add(sweep(smooth([
          { at: lerp(hip, mid, -0.08), w: 0.044 * M.leg },
          { at: lerp(hip, mid, 0.45), w: 0.041 * M.leg },
          { at: lerp(hip, mid, 1.04), w: 0.034 * M.leg },
        ], 18), { sides: 26, ends: ["open", 0.008] }), 0xe6d3aa);
        // Leather stirrup strap from saddle skirt down to stirrup iron.
        k.add(sweep([
          { at: [side * 0.072, M.hip.y + 0.015, 0.006], w: 0.005, h: 0.0025 },
          { at: [end[0] + side * 0.012, end[1] - 0.026, end[2] + 0.008], w: 0.005, h: 0.0025 },
        ], { sides: 8, ends: ["open", "open"] }), DARK_LEATHER);

        const top: V3 = [mid[0], mid[1] - 0.004, mid[2]];
        k.add(sweep(smooth([
          { at: [end[0], end[1] - 0.012, end[2]], w: 0.028 },
          { at: lerp(end, top, 0.55), w: 0.034 },
          { at: top, w: 0.041 },
        ], 14), { sides: 26, ends: ["open", 0.006] }), (_x, y) => (y > end[1] + (top[1] - end[1]) * 0.7 ? shade(0x9a6a3e, 1.2) : 0x9a6a3e), { crisp: true });
        k.group({ x: end[0], y: end[1] - 0.04, z: end[2], ry: Math.sign(end[0]) * 0.22 }, () => {
          k.add(sweep(smooth([
            { at: [0, 0.022, -0.03], w: 0.02, h: 0.02 },
            { at: [0, 0.025, 0.004], w: 0.027, h: 0.025 },
            { at: [0, 0.015, 0.05], w: 0.027, h: 0.015 },
          ], 16), { sides: 24, ends: [0.008, 0.012], square: 2.5 }), shade(0x9a6a3e, 0.85));
          k.add(shape.box(0.056, 0.006, 0.012), STEEL, { y: 0.002, z: 0.01, shine: 0.75 });
        });
      });

      k.part("chest", [0, M.waist.y, 0], () => {
        k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: TWIST * 0.7 }, () => buildRiderTorso(k, banner)));
        k.group({ ry: TWIST }, () => {
          k.group({ ry: -TWIST }, () => buildRiderHead(k, banner));

          const buildArm = (side: 1 | -1, hand: V3, hint: V3, bracer: boolean, hold: (at: V3) => void): void => {
            const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0];
            const { mid, end } = elbow(shoulder, hand, M.upper, M.fore, hint);
            const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * M.arm });
            const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * M.arm });
            const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
            const size = Math.hypot(...way) || 1;
            const bent = (x: number, y: number, z: number): number =>
              0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);

            k.part(side > 0 ? "armL" : "armR", shoulder, () => {
              k.part(side > 0 ? "foreL" : "foreR", mid, () => {
                k.soft(bent, () => {
                  // Billowing pale sand-cream sleeves (`SAND`) with gold cuff band.
                  const sleeveRings = smooth([
                    up(-0.12, 0.037),
                    up(0.4, 0.04),
                    up(0.86, 0.034),
                    down(0.18, 0.034),
                    down(0.5, 0.034),
                    down(0.82, 0.026),
                  ], 40);
                  const foreLenSq = (end[0] - mid[0]) ** 2 + (end[1] - mid[1]) ** 2 + (end[2] - mid[2]) ** 2 || 1;
                  k.add(sweep(sleeveRings, { sides: 40, ends: ["open", "open"] }), (x, y, z, n) => {
                    const alongFore = ((x - mid[0]) * (end[0] - mid[0]) + (y - mid[1]) * (end[1] - mid[1]) + (z - mid[2]) * (end[2] - mid[2])) / foreLenSq;
                    if (alongFore > 0.68 && alongFore < 0.82) return GOLD;
                    return shade(SAND, 0.94 + n.y * 0.08);
                  }, { crisp: true });
                  if (bracer) {
                    k.add(sweep([down(0.42, 0.034), down(0.76, 0.029)], { sides: 24, ends: ["open", "open"] }), DARK_LEATHER);
                    k.add(new SphereGeometry(0.0045, 10, 8), GOLD, { x: down(0.6, 0.032).at[0], y: down(0.6, 0.032).at[1] + 0.022, z: down(0.6, 0.032).at[2], shine: 0.75 });
                  }
                });
                buildHand(k, end, mid);
                hold(end);
              });
            });
          };

          buildArm(-1, hands.R, hintR, false, () => {});
          buildArm(1, hands.L, hintL, true, (hand) => {
            k.group({ x: hand[0], y: hand[1], z: hand[2], ry: -TWIST, s: M.unit }, () => buildShortBow(k));
          });
        });
      });
    });
  });
}

export const horsebowmen: Finished = {
  gait: ordinary.gait,
  build: (k, banner) => buildHorsebowman(k, banner),
};
