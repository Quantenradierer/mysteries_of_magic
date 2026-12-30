// Very-high-detail Wraiths: deeply pleated hollow shroud (168x36) with layered frayed points,
// sculpted 144-col multi-tier shoulder mantle, owner-colour stole with embossed trim, beaded tassels,
// throat chain and silver clasps, layered Gothic cowl hood with stitched spine seam, overhanging brow folds
// and spectral eyes, pleated wide bell sleeves with staggered inner tattered cuffs, and articulated withered claw hands.
import { BufferAttribute, SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { lathe, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { mix } from "../body";
import { on, tint } from "../fiends";
import type { Finished } from "../finished";
import { tone } from "../pelt";
import { both, shade } from "../soldier";
import { wraiths as ordinary } from "../wraiths";

const CLOAK = 0x9a9cb4;
const DARK = 0x5a587a;
const HEM = 0xb698ec;
const INSIDE = 0x231d38;
const VOID = 0x130f22;
const LIGHT = 0x9dfff0;
const WISP = 0x4fbfb4;
const SKIN = 0xbfc7cf;
const CLAW = 0xeef8f4;
const SILVER = 0xa2acc0;
const DARK_SILVER = 0x5a6276;

const TAU = Math.PI * 2;
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const add = (a: V3, b: V3, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const unit = (v: V3): V3 => {
  const n = Math.hypot(...v) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Cross-section of the main cloak at height `t` (0 shoulders, 1 hem), angle `a` (0 front). */
function cloakPoint(t: number, a: number, rag = 0, inset = 1): V3 {
  const pleats = Math.cos(a * 11) * 0.068 + Math.cos(a * 22 + 0.5) * 0.019 + Math.sin(a * 3) * 0.014;
  const fold = 1 + pleats * Math.min(1, t * 1.45) * (1 - Math.cos(a) * 0.24);
  const w = (0.115 + 0.075 * t ** 1.3 + 0.03 * Math.sin(t * 3)) * fold * inset;
  const h = (0.082 + 0.085 * t ** 1.3) * fold * inset;
  return [Math.sin(a) * w, 0.545 - t * 0.44 + rag, Math.cos(a) * h - t * t * 0.055];
}

/** Color of the main cloak: shaded in deep pleats, fading toward violet hem glow. */
const cloakPaint: Paint = (x, y, z) => {
  const t = Math.max(0, (0.545 - y) / 0.44);
  const rRef = Math.hypot(x / (0.115 + 0.075 * t ** 1.3 + 0.03 * Math.sin(t * 3)), (z + t * t * 0.055) / (0.082 + 0.085 * t ** 1.3));
  const foldShade = (1 - rRef) * 4.5;
  const base = tint(CLOAK, DARK, (0.43 - y) * 1.35 + foldShade);
  return tint(base, HEM, (0.24 - y) * 8.5);
};

/** High-detail gnarled spectral claw hand with carpals, metacarpal ridges, 4 jointed fingers + thumb. */
function buildClawHand(k: Kit, s: 1 | -1, at: V3, from: V3): void {
  const size = 0.033;
  const d = unit([at[0] - from[0], at[1] - from[1], at[2] - from[2]]);
  const n = unit(cross(d, [1, 0, 0.001]));
  const a = unit(cross(n, d));

  // Tapered withered wrist & skeletal palm.
  k.add(sweep(smooth([
    { at: add(at, d, -size * 0.35), w: size * 0.36, h: size * 0.3 },
    { at: add(at, d, size * 0.12), w: size * 0.54, h: size * 0.37 },
    { at: add(at, d, size * 0.52), w: size * 0.68, h: size * 0.35 },
    { at: add(at, d, size * 0.85), w: size * 0.6, h: size * 0.27 },
  ], 10), { sides: 28, ends: ["open", size * 0.1], side: a }), (_x, y) => tone(SKIN, DARK, Math.max(0, (at[1] - y) * 8)));

  const curl: V3 = [0, -0.9, 0.1];
  const finger = (root: V3, way: V3, len: number, w: number): void => {
    const p1 = add(add(root, way, len * 0.34), curl, len * 0.05);
    const p2 = add(add(root, way, len * 0.66), curl, len * 0.18);
    const nailBase = add(add(root, way, len * 0.72), curl, len * 0.22);
    const tip = add(add(root, way, len * 1.04), curl, len * 0.58);
    k.add(sweep(smooth([
      { at: root, w: w * 1.1 },
      { at: lerp(root, p1, 0.5), w: w * 0.85 },
      { at: p1, w: w * 1.16 },
      { at: lerp(p1, p2, 0.5), w: w * 0.8 },
      { at: p2, w: w * 1.04 },
      { at: nailBase, w: w * 0.74 },
    ], 14), { sides: 24, ends: ["open", "open"] }), SKIN);
    const midClaw = add(lerp(nailBase, tip, 0.48), curl, len * 0.04);
    k.add(sweep(smooth([
      { at: nailBase, w: w * 0.88, h: w * 0.96 },
      { at: midClaw, w: w * 0.48, h: w * 0.64 },
      { at: tip, w: 0.001, h: 0.001 },
    ], 8), { sides: 18, ends: [0, "open"] }), CLAW, { shine: 0.32 });
  };

  for (let i = 0; i < 4; i++) {
    const t = (i / 3) * 2 - 1;
    const root = add(add(at, d, size * 0.74), a, t * size * 0.48);
    const wrist = add(add(at, d, size * 0.05), a, t * size * 0.28);
    k.add(sweep(smooth([
      { at: add(wrist, n, size * 0.14), w: size * 0.12 },
      { at: add(lerp(wrist, root, 0.5), n, size * 0.17), w: size * 0.1 },
      { at: add(root, n, size * 0.16), w: size * 0.15 },
    ], 6), { sides: 14, ends: ["open", "open"] }), shade(SKIN, 1.08));
    const way = unit(add(d, a, t * 0.5));
    finger(root, way, size * 1.7 * 1.35 * (1 - Math.abs(t) * 0.12), size * 0.23);
  }
  const thumbRoot = add(add(at, d, size * 0.24), a, -s * size * 0.46);
  const thumbWay = unit(add(d, a, -s * 1.1));
  finger(thumbRoot, thumbWay, size * 1.15 * Math.sqrt(1.35), size * 0.22);
}

/** Layered pleated shoulder mantle with tattered jagged points and upper collar ruff. */
function buildMantle(k: Kit): void {
  const cols = 192;
  const ring = (r: number, y: number, rag = 0, z = 0, foldAmp = 0.06): V3[] =>
    Array.from({ length: cols + 1 }, (_, i) => {
      const a = (i / cols) * TAU;
      const pleat = 1 + (Math.cos(a * 14) * 0.72 + Math.cos(a * 28) * 0.28) * foldAmp;
      const tatter = rag > 0 ? Math.max(0, Math.sin(a * 10) * 0.58 + Math.cos(a * 20) * 0.42) * rag : 0;
      const backDrop = Math.cos(a) < -0.35 ? rag * 0.48 * (-0.35 - Math.cos(a)) : 0;
      return [Math.sin(a) * r * pleat, y - tatter - backDrop, Math.cos(a) * r * 0.68 * pleat + z];
    });

  const rows: V3[][] = [
    ring(0.171, 0.472, 0.052, -0.008, 0.082),
    ring(0.168, 0.485, 0.036, -0.0065, 0.074),
    ring(0.164, 0.498, 0.02, -0.005, 0.066),
    ring(0.158, 0.512, 0.012, -0.0035, 0.058),
    ring(0.151, 0.526, 0.006, -0.002, 0.05),
    ring(0.14, 0.541, 0.002, -0.001, 0.043),
    ring(0.128, 0.556, 0, 0, 0.036),
    ring(0.112, 0.572, 0, 0.0015, 0.027),
    ring(0.096, 0.588, 0, 0.003, 0.018),
    ring(0.075, 0.602, 0, 0.004, 0.009),
    ring(0.054, 0.616, 0, 0.005, 0),
  ];
  k.add(sheet(rows, 0), (x, y, z) => {
    const r = Math.hypot(x, (z + 0.005) / 0.68);
    const fold = Math.sin(Math.atan2(x, z) * 14) * 0.09;
    if (y < 0.478) return HEM;
    return shade(tint(DARK, CLOAK, (y - 0.468) * 7.5 + (r - 0.12) * 1.5), 1 + fold);
  });

  // Upper layered collar ruff around the neck and upper shoulders.
  const collarRows: V3[][] = [
    ring(0.135, 0.532, 0.026, 0, 0.05),
    ring(0.129, 0.545, 0.016, 0.001, 0.042),
    ring(0.122, 0.558, 0.008, 0.002, 0.034),
    ring(0.109, 0.573, 0.003, 0.003, 0.025),
    ring(0.094, 0.588, 0, 0.004, 0.016),
    ring(0.076, 0.602, 0, 0.0045, 0.008),
    ring(0.058, 0.616, 0, 0.005, 0),
  ];
  k.add(sheet(collarRows, 0), (_x, y) => (y < 0.536 ? tint(HEM, DARK, 0.22) : shade(DARK, 1.06)));
}

/** Sculpted owner-colour stole & back banner sitting cleanly outside the mantle, with border trim, beaded tassels and chest chain. */
function buildOwnerCloth(k: Kit, banner: number): void {
  const lightBanner = shade(banner, 1.24);
  const trim = shade(tint(banner, HEM, 0.32), 1.25);

  const bannerPaint: Paint = (x, y, z) => {
    const crease = Math.sin(x * 80 + z * 25) * 0.09;
    const edgeBand = Math.abs(x) > 0.043 + (0.595 - y) * 0.065;
    if (y < 0.335 || edgeBand) return trim;
    return shade(tint(banner, lightBanner, Math.max(0, crease * 2.2)), 1 + crease);
  };

  // Back banner cloth sits cleanly OUTSIDE the shoulder mantle.
  const uCols = Array.from({ length: 21 }, (_, i) => 1 - (i / 20) * 2);
  const backRow = (t: number, rag = 0): V3[] =>
    uCols.map((e, i) => {
      const y = 0.596 - t * 0.27;
      const low = Math.max(0, (0.545 - y) / 0.44);
      const wave = Math.sin(e * Math.PI * 3.5) * 0.0065 * Math.min(1, t * 1.4);
      const fray = rag > 0 ? (i % 4 === 1 || i % 4 === 2 ? rag : Math.abs(e) > 0.7 ? rag * 0.45 : 0) : 0;
      const zMantleClear = -(0.088 + Math.sin(Math.min(1, t * 1.8) * Math.PI * 0.5) * 0.046 + 0.085 * low ** 1.3 * 1.1 + low * low * 0.052);
      return [e * (0.052 + t * 0.024), y - fray, zMantleClear - (1 - e * e) * 0.012 + wave];
    });
  const backTs = Array.from({ length: 15 }, (_, i) => 1 - i / 14);
  k.add(sheet(backTs.map((t, idx) => backRow(t, idx === 0 ? 0.042 : 0)), 0.004), bannerPaint);

  // Broad stole draped smoothly over the shoulders and down both sides of the chest with raised trim, beaded tassels and clasps.
  both((s) => {
    const line: readonly (readonly [V3, number])[] = [
      [[0.0, 0.606, -0.082], 0.022],
      [[0.05, 0.604, -0.058], 0.026],
      [[0.084, 0.6, -0.018], 0.03],
      [[0.084, 0.586, 0.062], 0.031],
      [[0.064, 0.532, 0.104], 0.03],
      [[0.055, 0.46, 0.126], 0.03],
      [[0.052, 0.38, 0.142], 0.032],
      [[0.054, 0.295, 0.158], 0.035],
    ];
    const edge = (u: number): V3[] =>
      line.map(([p, w], i) => {
        const yDrop = u * (i < 3 ? -w * 0.72 : i === 7 ? -0.024 : 0) + (i === 7 && Math.abs(u) < 0.22 ? 0.016 : 0);
        const bulge = (1 - Math.abs(u) * 0.8) * 0.006 + (Math.abs(u) === 0.35 ? -0.003 : 0);
        const zOff = i > 2 && u > 0 ? -0.012 : 0;
        return on(s, [p[0] + u * w * (i > 2 ? 1.06 : 0.6), p[1] + yDrop, p[2] + zOff + bulge]);
      });
    const uGrid = Array.from({ length: 17 }, (_, i) => -1 + (i / 16) * 2);
    const grid = uGrid.map(edge);
    if (s < 0) grid.reverse();
    k.add(sheet(grid, 0.0045), (_x, y) => {
      if (y < 0.305) return trim;
      return y < 0.335 ? lightBanner : banner;
    });

    // Twisted fringe tassels with silver bead caps at the bottom of the stole.
    for (const u of [-0.75, -0.45, -0.15, 0.15, 0.45, 0.75]) {
      const tipX = s * (0.054 + u * 0.035);
      const tipY = 0.295 + u * -0.024 + (Math.abs(u) < 0.25 ? 0.014 : 0);
      const tipZ = 0.158 + (u > 0 ? -0.012 : 0);
      k.add(lathe([[0.004, -0.003], [0.005, 0], [0.0035, 0.003]], 16, { ends: ["open", "open"] }), SILVER, { x: tipX, y: tipY, z: tipZ, shine: 0.7 });
      k.add(sweep(smooth([
        { at: [tipX, tipY, tipZ], w: 0.0042 },
        { at: [tipX * 1.02, tipY - 0.018, tipZ + 0.003], w: 0.0048 },
        { at: [tipX * 1.04, tipY - 0.034, tipZ + 0.005], w: 0.0012 },
      ], 8), { sides: 14, ends: ["open", "open"] }), trim);
    }

    // Ornate tarnished-silver clasp on the front lapel of the stole.
    k.group({ x: s * 0.072, y: 0.562, z: 0.092, ry: s * 0.45, rx: -0.25 }, () => {
      k.add(lathe([[0.016, -0.003], [0.021, 0], [0.016, 0.005], [0.005, 0.007]], 28, { ends: ["open", 0.002] }), SILVER, { rx: Math.PI / 2, shine: 0.72 });
      k.add(new SphereGeometry(0.0075, 14, 10), LIGHT, { z: 0.0065, s: [0.9, 1.25, 0.55], glow: true });
    });
  });

  // Draped silver chain links across the chest between the two stole clasps.
  for (let i = 0; i < 13; i++) {
    const t = i / 12;
    const x = (t - 0.5) * 0.124;
    const sag = (1 - (t * 2 - 1) ** 2) * 0.026;
    const y = 0.558 - sag;
    const z = 0.094 + (1 - Math.abs(t - 0.5) * 2) * 0.018;
    k.add(lathe([[0.0055, -0.0028], [0.0075, 0], [0.0055, 0.0028]], 20, { ends: ["open", "open"] }), i % 2 ? SILVER : DARK_SILVER, { x, y, z, ry: i % 2 ? 0.5 : -0.5, shine: 0.72 });
  }
}

/** Sculpted Gothic cowl hood with overhanging brow peak, stitched dorsal spine seam, and cold spectral eyes. */
function buildHead(k: Kit): void {
  k.part("head", [0, 0.59, 0], () => k.group({ y: 0.668, z: 0.03, rx: -0.24, s: 1.2 }, () => {
    const rings: Ring[] = smooth([
      { at: [0, -0.012, 0.084], w: 0.072, h: 0.084 },
      { at: [0, 0.002, 0.048], w: 0.088, h: 0.096 },
      { at: [0, 0.008, 0.004], w: 0.091, h: 0.097 },
      { at: [0, 0.01, -0.042], w: 0.081, h: 0.086 },
      { at: [0, 0.022, -0.092], w: 0.049, h: 0.055 },
      { at: [0, 0.028, -0.152], w: 0.022, h: 0.024 },
      { at: [0, -0.014, -0.205], w: 0.004, h: 0.005 },
    ], 68);
    const hood = sweep(rings, { sides: 96, ends: ["open", 0.004] });
    const hp = hood.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < hp.count; i++) {
      const [x, y, z] = [hp.getX(i), hp.getY(i), hp.getZ(i)];
      const a = Math.atan2(x, y);
      const crease = 1 + (Math.cos(a * 7) * 0.042 + Math.cos(a * 14) * 0.012) * Math.min(1, (0.09 - z) * 5);
      const peak = y > 0.046 && Math.abs(x) < 0.032 ? (0.032 - Math.abs(x)) * 0.48 : 0;
      hp.setXYZ(i, x * crease, y * crease + peak * 0.65, z + peak * 0.85);
    }
    hood.computeVertexNormals();
    k.add(hood, (x, y, z) => {
      const fold = Math.cos(Math.atan2(x, y) * 7) * 0.13;
      return shade(tint(CLOAK, DARK, Math.max(-z * 4.2, -y * 4.8)), 1 + fold);
    });

    // Raised stitched seam running along the top spine of the hood.
    k.add(sweep(smooth([
      { at: [0, 0.092, 0.06], w: 0.0045, h: 0.0055 },
      { at: [0, 0.104, 0.006], w: 0.0045, h: 0.0055 },
      { at: [0, 0.096, -0.046], w: 0.0042, h: 0.005 },
      { at: [0, 0.075, -0.096], w: 0.0038, h: 0.0045 },
      { at: [0, 0.052, -0.148], w: 0.003, h: 0.0038 },
      { at: [0, -0.006, -0.198], w: 0.0018, h: 0.0022 },
    ], 28), { sides: 14, ends: [0.002, 0.002] }), tint(DARK, HEM, 0.25));

    // Dark inner cowl lining receding cleanly into pitch-black shadow.
    k.add(sweep(smooth([
      { at: [0, -0.012, 0.083], w: 0.068, h: 0.08 },
      { at: [0, -0.002, 0.04], w: 0.077, h: 0.083 },
      { at: [0, 0.002, -0.015], w: 0.066, h: 0.07 },
    ], 20), { sides: 52, ends: ["open", 0.008] }), INSIDE);

    // Sculpted folded cowl lip + violet HEM trim.
    const cowlCols = 128;
    const cowlPoint = (u: number, i: number): V3 => {
      const a = (i / cowlCols) * TAU;
      const x = Math.cos(a) * 0.072;
      const yBase = Math.sin(a) * 0.084;
      const peak = yBase > 0.05 ? (0.084 - Math.abs(x)) * 0.24 : 0;
      const ripple = Math.cos(a * 7) * 0.0032;
      const rScale = 0.94 + u * 0.19 + ripple;
      const zOff = 0.084 + (yBase > 0 ? yBase * 0.16 : 0) + Math.sin(u * Math.PI) * 0.013 + peak * 0.7;
      return [x * rScale, (yBase - 0.012 + peak * 0.5) * rScale, zOff - u * 0.016];
    };
    k.add(sheet([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((u) => Array.from({ length: cowlCols + 1 }, (_, i) => cowlPoint(u, i))), 0), (x, y, z) => {
      const fold = Math.cos(Math.atan2(x, y) * 7) * 0.11;
      return shade(z > 0.086 ? HEM : tint(HEM, DARK, 0.3), 1 + fold);
    });

    // Concave dark inner void cup inside hood.
    k.add(sweep(smooth([
      { at: [0, -0.01, 0.072], w: 0.066, h: 0.076 },
      { at: [0, -0.01, 0.036], w: 0.062, h: 0.072 },
      { at: [0, -0.01, 0.008], w: 0.04, h: 0.048 },
    ], 12), { sides: 40, ends: ["open", 0.006] }), VOID);

    // Fierce slanted spectral eyes with bright white cores and teal mist arcs.
    both((s) => {
      k.add(sweep(smooth([
        { at: [s * 0.01, -0.006, 0.086], w: 0.0045 },
        { at: [s * 0.03, 0.004, 0.086], w: 0.0155 },
        { at: [s * 0.048, 0.018, 0.077], w: 0.011 },
        { at: [s * 0.063, 0.04, 0.059], w: 0.002 },
      ], 24), { sides: 24, ends: [0.003, 0.001], side: [0, 1, 0] }), LIGHT, { glow: true });
      k.add(shape.ball(0.0098, 22), 0xffffff, { x: s * 0.031, y: 0.006, z: 0.097, s: [1.1, 0.9, 0.6], glow: true });
      k.add(sweep(smooth([
        { at: [s * 0.018, 0.016, 0.081], w: 0.003 },
        { at: [s * 0.038, 0.027, 0.076], w: 0.0042 },
        { at: [s * 0.054, 0.042, 0.062], w: 0.001 },
      ], 14), { sides: 14, ends: [0.001, 0.001], side: [0, 1, 0] }), WISP, { glow: true });
    });

    // Sleek spectral jaw-wisp tapering softly into the lower cowl darkness.
    k.add(sweep(smooth([
      { at: [0, -0.024, 0.073], w: 0.013, h: 0.005 },
      { at: [0, -0.04, 0.075], w: 0.009, h: 0.0045 },
      { at: [0, -0.056, 0.071], w: 0.004, h: 0.003 },
      { at: [0, -0.068, 0.066], w: 0.001, h: 0.001 },
    ], 16), { sides: 20, ends: [0.003, "open"] }), (_x, y) => (y > -0.04 ? LIGHT : WISP), { glow: true });
  }));
}

/** Pleated bell sleeves with cleanly staggered tattered inner cuffs and gnarled spectral claw hands. */
function buildArms(k: Kit): void {
  both((s) => {
    const [a, b, c] = ([[0.112, 0.545, 0.008], [0.178, 0.45, 0.06], [0.166, 0.415, 0.176]] as V3[]).map((p) => on(s, p)) as [V3, V3, V3];
    k.part(s > 0 ? "armL" : "armR", a, () => {
      const sleeveRings = smooth([
        { at: a, w: 0.046 },
        { at: b, w: 0.049, h: 0.057 },
        { at: mix(b, c, 0.55), w: 0.057, h: 0.073 },
        { at: [c[0], c[1] - 0.022, c[2] - 0.012], w: 0.066, h: 0.096 },
      ], 52);
      const sleeveSides = 96;
      const g = sweep(sleeveRings, { sides: sleeveSides, ends: [0.02, "open"] });
      const sp = g.getAttribute("position") as BufferAttribute;
      for (let j = 0; j < sleeveRings.length; j++) {
        const ring = sleeveRings[j]!;
        const flare = j / (sleeveRings.length - 1);
        for (let i = 0; i < sleeveSides; i++) {
          const idx = j * sleeveSides + i;
          const ang = (i / sleeveSides) * TAU;
          const pleat = 1 + Math.cos(ang * 9) * 0.068 * flare;
          const notch = flare > 0.8 ? Math.max(0, Math.sin(ang * 5)) * 0.02 * ((flare - 0.8) / 0.2) : 0;
          const px = ring.at[0] + (sp.getX(idx) - ring.at[0]) * pleat;
          const py = ring.at[1] + (sp.getY(idx) - ring.at[1]) * pleat + notch * 0.6;
          const pz = ring.at[2] + (sp.getZ(idx) - ring.at[2]) * pleat - notch * 0.8;
          sp.setXYZ(idx, px, py, pz);
        }
      }
      g.computeVertexNormals();
      k.add(g, (_x, y, z) => tint(tint(CLOAK, DARK, (0.43 - y) * 6), HEM, (z - 0.12) * 18));

      // Staggered inner tattered cuff protruding cleanly past the outer sleeve edge.
      const innerRings = smooth([
        { at: mix(b, c, 0.68), w: 0.042, h: 0.054 },
        { at: [c[0], c[1] - 0.024, c[2] - 0.008], w: 0.051, h: 0.077 },
        { at: [c[0], c[1] - 0.032, c[2] + 0.008], w: 0.054, h: 0.081 },
      ], 18);
      const innerSides = 60;
      const ig = sweep(innerRings, { sides: innerSides, ends: ["open", "open"] });
      const ip = ig.getAttribute("position") as BufferAttribute;
      for (let j = 0; j < innerRings.length; j++) {
        const flare = j / (innerRings.length - 1);
        if (flare < 0.5) continue;
        for (let i = 0; i < innerSides; i++) {
          const idx = j * innerSides + i;
          const ang = (i / innerSides) * TAU;
          const drop = Math.max(0, Math.sin(ang * 5 + 1.5)) * 0.016 * flare;
          ip.setY(idx, ip.getY(idx) - drop);
        }
      }
      ig.computeVertexNormals();
      k.add(ig, (_x, y, z) => tint(DARK, HEM, (z - 0.13) * 15 + (c[1] - 0.03 - y) * 12));

      // Dark hollow sleeve interior.
      k.add(sweep(sleeveRings.slice(-8).map((r, i) => {
        const f = 0.72 + i * 0.026;
        return { at: r.at, w: r.w * f, h: r.h! * f };
      }), { sides: 48, ends: ["open", 0] }), INSIDE);

      buildClawHand(k, s, [c[0], c[1] + 0.012, c[2] + 0.006], [b[0], b[1] + 0.02, b[2]]);
    });
  });
}

function build(k: Kit, banner: number): void {
  const n = 224;
  const row = (t: number, torn = false, inset = 1): V3[] =>
    Array.from({ length: n + 1 }, (_, i) => {
      const a = (i / n) * TAU;
      const rag = torn ? (Math.sin(a * 9) * 0.036 + Math.cos(a * 18 + 0.6) * 0.022) : 0;
      return cloakPoint(t, a, rag, inset);
    });
  const innerN = 96;
  const innerRow = (t: number, torn = false): V3[] =>
    Array.from({ length: innerN + 1 }, (_, i) => {
      const a = (i / innerN) * TAU;
      const rag = torn ? (Math.sin(a * 9) * 0.036 + Math.cos(a * 18 + 0.6) * 0.022) : 0;
      return cloakPoint(t, a, rag, 0.85);
    });

  k.part("chest", [0, 0.44, 0], () => {
    // Upper deeply pleated shroud.
    const upperTs = Array.from({ length: 24 }, (_, i) => 0.5 - (i / 23) * 0.5);
    k.add(sheet(upperTs.map((t) => row(t)), 0), cloakPaint);
    buildMantle(k);
    buildOwnerCloth(k, banner);
    buildHead(k);
    buildArms(k);

    // Lower swinging shroud + clean deep-inset dark inner lining.
    k.part("x1", [0, 0.4, 0], () => {
      const lowerTs = Array.from({ length: 28 }, (_, i) => 1 - (i / 27) * 0.5);
      const innerTs = Array.from({ length: 18 }, (_, i) => 1 - (i / 17) * 0.5);
      k.soft((_x, y) => (0.325 - y) / 0.1, () => {
        k.add(sheet(lowerTs.map((t, idx) => row(t, idx === 0, 1)), 0), cloakPaint);
        k.add(sheet(innerTs.map((t, idx) => innerRow(t, idx === 0).reverse()), 0), INSIDE);
      });

      // Flowing undulating ragged cloth streamers trailing behind.
      k.part("x2", [0, 0.235, -0.15], () => k.soft((_x, y) => (0.235 - y) / 0.12, () => {
        const ribbons = [
          [-0.105, 0.032, 0.1, 0.024, 0.014],
          [-0.07, 0.035, 0.12, -0.018, -0.012],
          [-0.035, 0.038, 0.145, 0.02, 0.016],
          [0.005, 0.042, 0.17, -0.018, -0.016],
          [0.042, 0.038, 0.142, 0.018, 0.014],
          [0.078, 0.034, 0.118, -0.02, -0.012],
          [0.115, 0.03, 0.095, 0.022, 0.012],
        ] as const;
        const tSteps = Array.from({ length: 16 }, (_, i) => i / 15);
        const uSteps = Array.from({ length: 9 }, (_, i) => 1 - (i / 8) * 2);
        for (const [x, w, long, waveX, waveY] of ribbons) {
          const strip = (u: number): V3[] => tSteps.map((t) => {
            const taper = 1 - t * 0.84;
            const flutterX = Math.sin(t * Math.PI * 1.8) * waveX;
            const flutterY = Math.sin(t * Math.PI * 2.1) * waveY;
            const px = x * (1 + t * 0.36) + u * w * taper + flutterX;
            const py = 0.24 - t * 0.185 + flutterY - Math.abs(u) * (t > 0.7 ? 0.014 : 0);
            const pz = -0.146 + Math.abs(x) * 0.22 - t * (0.066 + long);
            return [px, py, pz];
          });
          k.add(sheet(uSteps.map(strip), 0.004), (_px, py) => (py < 0.13 ? HEM : DARK));
        }
      }));
    });
  });
}

export const wraiths: Finished = { gait: ordinary.gait, build, lift: ordinary.lift };
