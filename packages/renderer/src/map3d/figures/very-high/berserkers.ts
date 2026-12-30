// Very-high-detail Berserkers: muscular bare-chested clansfolk with sculpted face & jaw,
// multi-braid red beard with ornate gold rings, roaring snarling wolf-pelt hood with fangs & fur locks,
// 5-tier layered wolf pelt cape with clawed forepaws, studded leather bracers on muscular 48-sided arms,
// war paint, 60-sided fur-trimmed banner kilt, fur-cuffed laced boots, and twin rune-bossed bearded battle axes.
import { BufferAttribute, BufferGeometry, SphereGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { finished } from "..";
import { CLANSFOLK } from "../clansfolk";
import { hair, inHead, point, rosy } from "../body";
import type { Finished } from "../finished";
import { lock, tone } from "../pelt";
import { baldric } from "../sets";
import { both, DARK_LEATHER, DARK_STEEL, type Fit, GOLD, LEATHER, type Measures, shade, STEEL, withLeg, WOOD } from "../soldier";

const SKIN = CLANSFOLK.skin;
const PELT = 0x9b9aa2;
const FUR = 0xaba59f;
const PALE = 0xd6d2cc;
const BEARD = 0xb5521f;
const EDGE = 0xe4ebf2;
const CUFF = 0x7a5232;
const BOOT = 0x7a5a3e;
const BELT = 0x6b4527;
const LEGS = 0x7a6552;
const M = CLANSFOLK.m;
const STANCE = {
  handR: [-0.62, 0.02, 0.62] as V3,
  handL: [0.68, -0.2, 0.58] as V3,
  elbowR: [-0.7, -1, -0.2] as V3,
  elbowL: [0.7, -1, -0.2] as V3,
  feet: { left: 0.05, right: -0.045 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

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

function buildHead(k: Kit): void {
  inHead(k, M, () => {
    // High-resolution sculpted clansfolk face under the roaring wolf hood.
    k.add(sweep(smooth([
      { at: [0, -0.082, 0.016], w: 0.029, h: 0.024 },
      { at: [0, -0.064, 0.01], w: 0.058, h: 0.048 },
      { at: [0, -0.024, 0.004], w: 0.068, h: 0.064 },
      { at: [0, 0.022, 0], w: 0.068, h: 0.066 },
    ], 28), { sides: 56, ends: [0.006, "open"] }), rosy(SKIN));
    // Sculpted nose bridge and tip.
    k.add(sweep(smooth([
      { at: [0, 0.012, 0.063], w: 0.007, h: 0.007 },
      { at: [0, -0.014, 0.072], w: 0.0135, h: 0.011 },
      { at: [0, -0.026, 0.066], w: 0.009, h: 0.008 },
    ], 10), { sides: 18, ends: ["open", 0.002] }), shade(SKIN, 0.95));
    // Roaring teeth row.
    for (let i = -3; i <= 3; i++) {
      const tx = i * 0.0036;
      const tz = 0.0635 - Math.abs(i) * 0.0008;
      k.add(new SphereGeometry(i === -2 || i === 2 ? 0.0026 : 0.0022, 8, 6), 0xefe8d4, { x: tx, y: -0.039, z: tz, s: [0.85, 1.4, 0.8] });
    }
    both((s) => {
      // Sculpted eyes with sclera, iris, pupil, and brow/cheekbone definition.
      k.add(new SphereGeometry(0.0118, 20, 14), 0xf3ece0, { x: s * 0.026, y: 0.002, z: 0.058, s: [1.05, 0.95, 0.55] });
      k.add(new SphereGeometry(0.0078, 16, 12), 0x2c4b68, { x: s * 0.026, y: 0.002, z: 0.0618, s: [0.9, 1.05, 0.5] });
      k.add(new SphereGeometry(0.0038, 12, 8), 0x14100e, { x: s * 0.026, y: 0.002, z: 0.064 });
      k.add(sweep(smooth([
        { at: [s * 0.009, 0.014, 0.068], w: 0.006 },
        { at: [s * 0.028, 0.022, 0.065], w: 0.007 },
        { at: [s * 0.046, 0.028, 0.05], w: 0.005 },
      ], 10), { sides: 14, ends: ["open", "open"], side: [0, 1, 0] }), BEARD);
      k.add(point([s * 0.002, -0.036, 0.068], [s * 0.032, -0.048, 0.06], [s * 0.046, -0.105, 0.048], 0.013, { sides: 16 }), shade(BEARD, 1.15));
    });

    // Flowing red clansfolk mane down the back.
    hair(k, smooth([
      { at: [0, -0.165, -0.066], w: 0.04, h: 0.018 },
      { at: [0, -0.115, -0.06], w: 0.082, h: 0.036 },
      { at: [0, -0.03, -0.034], w: 0.082, h: 0.052 },
      { at: [0, 0.02, -0.02], w: 0.08, h: 0.058 },
    ], 14), BEARD, 36, [0.01, "open"], 0.16);

    // Sculpted multi-braid red beard with ornate gold rings.
    hair(k, smooth([
      { at: [0, -0.176, 0.062], w: 0.01, h: 0.009 },
      { at: [0, -0.118, 0.066], w: 0.042, h: 0.027 },
      { at: [0, -0.07, 0.05], w: 0.058, h: 0.035 },
      { at: [0, -0.036, 0.034], w: 0.058, h: 0.034 },
    ], 14), BEARD, 36, ["open", "open"], 0.18);
    both((s) => {
      k.add(sweep(smooth([
        { at: [s * 0.024, -0.058, 0.058], w: 0.011 },
        { at: [s * 0.032, -0.132, 0.066], w: 0.0095 },
        { at: [s * 0.026, -0.178, 0.066], w: 0.003 },
      ], 18), { sides: 20, ends: ["open", "open"] }), shade(BEARD, 1.12));
      for (const [ry, rw] of [[-0.145, 0.0125], [-0.112, 0.0132]] as const) {
        k.add(lathe([[rw * 0.9, -0.008], [rw, -0.003], [rw * 1.06, 0], [rw, 0.003], [rw * 0.9, 0.008]], 24, { ends: ["open", "open"] }), GOLD, { x: s * 0.03, y: ry, z: 0.066, shine: 0.8 });
      }
    });

    // Sculpted snarling wolf-head hood: wrinkled snout, wet nose, glowing amber eyes, fangs & inner ears.
    const wolfGeo = sweep(smooth([
      { at: [0, 0.02, -0.084], w: 0.078, h: 0.062 },
      { at: [0, 0.062, -0.036], w: 0.088, h: 0.066 },
      { at: [0, 0.084, 0.028], w: 0.071, h: 0.047 },
      { at: [0, 0.074, 0.074], w: 0.042, h: 0.03 },
      { at: [0, 0.066, 0.118], w: 0.027, h: 0.021 },
    ], 36), { sides: 56, ends: ["open", 0.01] });
    const wp = wolfGeo.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < wp.count; i++) {
      const [x, y, z] = [wp.getX(i), wp.getY(i), wp.getZ(i)];
      if (z > 0.055 && y > 0.065) wp.setY(i, y + Math.sin(z * 165) * 0.0022);
      if (z > 0.025 && z < 0.065 && y < 0.08 && y > 0.055) wp.setX(i, x * 0.93);
    }
    wolfGeo.computeVertexNormals();
    k.add(wolfGeo, (_x, _y, z) => (z > 0.068 ? PALE : tone(PELT, FUR, z * 4)));
    k.add(new SphereGeometry(0.015, 22, 16), 0x2f282c, { y: 0.075, z: 0.129, s: [1.05, 0.85, 0.9], shine: 0.35 });
    both((s) => {
      k.add(point([s * 0.048, 0.104, -0.01], [s * 0.064, 0.144, -0.014], [s * 0.074, 0.198, -0.024], 0.032, { flat: 0.55, full: 0.75, sides: 20 }), PELT);
      k.add(point([s * 0.048, 0.108, -0.004], [s * 0.062, 0.142, -0.008], [s * 0.07, 0.184, -0.018], 0.02, { flat: 0.35, full: 0.7, sides: 16 }), 0x7d6b6e);
      k.add(new SphereGeometry(0.013, 20, 14), 0xffc53a, { x: s * 0.043, y: 0.102, z: 0.066, s: [0.95, 0.85, 0.8], glow: true });
      k.add(new SphereGeometry(0.0048, 12, 8), 0x281e12, { x: s * 0.044, y: 0.102, z: 0.074, s: [0.5, 1.4, 0.6] });
      k.add(sweep(smooth([{ at: [s * 0.016, 0.112, 0.074], w: 0.0065 }, { at: [s * 0.044, 0.118, 0.062], w: 0.007 }], 8), { sides: 14, ends: ["open", "open"], side: [0, 1, 0] }), shade(PELT, 0.82));
      k.add(sweep(smooth([{ at: [s * 0.022, 0.056, 0.104], w: 0.0065 }, { at: [s * 0.022, 0.028, 0.104], w: 0.0012 }], 8), { sides: 16, ends: ["open", "open"] }), 0xf7f0de);
      for (const [fx, fy] of [[0.014, 0.048], [0.008, 0.049], [0.003, 0.05]] as const) {
        k.add(shape.cone(0.0028, 0.013, 12), 0xf7f0de, { x: s * fx, y: fy, z: 0.114, rx: Math.PI });
      }
      for (const [y, z] of [[0.072, -0.005], [0.06, -0.015], [0.046, -0.025], [0.032, -0.035]] as const) {
        lock(k, { at: [s * 0.078, y, z], out: [s, 0, 0] }, { long: 0.064, w: 0.016, flow: [s * 0.2, -0.85, -0.4], lift: 0.22, colour: PELT, tip: PALE, flat: true });
      }
    });
  });
}

function buildTrunkAndChest(k: Kit, banner: number): void {
  const { waist, chest, shoulder, unit } = M;
  const hem = waist.y - 0.1 * unit;

  // Muscular sculpted bare torso above the waist with war paint.
  const upper = sweep(smooth([
    { at: [0, waist.y - 0.01, 0], w: waist.w, h: waist.h },
    { at: [0, waist.y + 0.035, 0.003], w: waist.w * 1.12, h: waist.h * 1.08 },
    { at: [0, chest.y, 0.004], w: chest.w, h: chest.h },
    { at: [0, shoulder.y + 0.004, 0], w: chest.w * 0.96, h: chest.h * 0.86 },
    { at: [0, shoulder.y + 0.036 * unit, 0], w: 0.042 * unit, h: 0.038 * unit },
  ], 36), { sides: 64, ends: ["open", "open"], square: 2.3 });
  const tp = upper.getAttribute("position");
  for (let i = 0; i < tp.count; i++) {
    const [x, y, z] = [tp.getX(i), tp.getY(i), tp.getZ(i)];
    if (z > 0.03 && y > waist.y + 0.01 && y < shoulder.y) {
      const ab = Math.sin(Math.max(0, (y - waist.y - 0.01) / 0.07) * Math.PI * 2) * (Math.abs(x) < 0.045 ? 0.0045 : 0);
      tp.setZ(i, z + Math.max(0, ab));
    }
  }
  upper.computeVertexNormals();
  k.add(upper, (x, y, z) => {
    if (z > 0.038 && y > chest.y - 0.015 && y < shoulder.y + 0.012 && Math.abs(x - 0.042 - (y - chest.y) * 0.5) < 0.016) return banner;
    return rosy(SKIN)(x, y, z);
  });
  both((s) => k.add(new SphereGeometry(0.048, 24, 16), shade(SKIN, 1.04), { x: s * chest.w * 0.44, y: chest.y + 0.02, z: chest.h * 0.76, s: [1.14, 0.68, 0.38] }));

  // Fur-trimmed owner-colour kilt with deep folds, split cleanly per leg.
  const torn = 0.024 * unit;
  const g = folds(sweep(smooth([
    { at: [0, hem, 0], w: waist.w * 1.5, h: waist.h * 1.56 },
    { at: [0, hem + 0.018 + torn, 0], w: waist.w * 1.46, h: waist.h * 1.5 },
    { at: [0, waist.y - 0.03, 0], w: waist.w * 1.24, h: waist.h * 1.24 },
    { at: [0, waist.y - 0.01, 0], w: waist.w * 1.04, h: waist.h * 1.04 },
  ], 18), { sides: 68, ends: ["open", "open"], square: 2.3 }), 10, (y) => 0.1 * Math.min(1, Math.max(0, (waist.y - 0.01 - y) / 0.095)));
  const gp = g.getAttribute("position");
  for (let i = 0; i < 68; i++) if (i % 2) gp.setY(i, gp.getY(i) + torn);
  g.computeVertexNormals();
  halves(g).forEach((half, right) => k.follow(right ? "legR" : "legL", withLeg(M), () => k.add(half, (_x, y) => (y < hem + 0.026 ? PELT : banner), { crisp: true })));

  // Studded leather belt with ornate gold buckle and fur pouch.
  const s: V3 = [waist.w * 1.06, 1, waist.h * 1.06];
  k.add(lathe([[1, -0.016], [1.05, -0.014], [1.07, -0.01], [1.07, 0.01], [1.05, 0.014], [1, 0.016]], 56, { square: 2.3, ends: ["open", "open"] }), BELT, { y: waist.y, s });
  const front = waist.h * 1.14;
  for (const [w, h, x, y] of [[0.036, 0.007, 0, 0.016], [0.036, 0.007, 0, -0.016], [0.007, 0.032, 0.016, 0], [0.007, 0.032, -0.016, 0]] as const) {
    k.add(shape.box(w, h, 0.008), 0xd8a24a, { x, y: waist.y + y, z: front, shine: 0.72 });
  }
  k.add(new SphereGeometry(0.007, 14, 10), 0xaa3030, { y: waist.y, z: front + 0.004, s: [1, 1, 0.65], shine: 0.8 });
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * Math.PI * 2;
    if (Math.sin(a) > 0.85 && Math.abs(Math.cos(a)) < 0.35) continue;
    k.add(new SphereGeometry(0.0042, 12, 8), GOLD, { x: Math.cos(a) * s[0] * 1.06, y: waist.y, z: Math.sin(a) * s[2] * 1.06, shine: 0.75 });
  }
  k.group({ x: waist.w * 0.86, y: waist.y - 0.028, z: waist.h * 0.8, ry: 0.75 }, () => {
    k.add(sweep(smooth([{ at: [0, -0.026, 0], w: 0.02, h: 0.012 }, { at: [0, 0.016, 0], w: 0.018, h: 0.01 }], 10), { sides: 28, ends: [0.003, 0.002] }), DARK_LEATHER);
    k.add(plate([[-0.019, 0.015], [-0.015, -0.006], [0, -0.014], [0.015, -0.006], [0.019, 0.015]], 0.005, 0.002), FUR, { z: 0.013 });
    k.add(new SphereGeometry(0.0035, 10, 8), GOLD, { y: -0.006, z: 0.018, shine: 0.75 });
  });

  // Layered wolf-pelt cape with 5 tiers of cascading fur locks down the back + chest baldric & clawed forepaws.
  const y = shoulder.y;
  const back = -chest.h * 1.1;
  hair(k, smooth([
    { at: [0, y * 0.36, back - 0.054], w: 0.078, h: 0.012 },
    { at: [0, y * 0.55, back - 0.044], w: 0.106, h: 0.022 },
    { at: [0, y * 0.76, back - 0.03], w: 0.092, h: 0.024 },
    { at: [0, y + 0.02, back + 0.008], w: 0.11, h: 0.026 },
  ], 18), FUR, 52, ["open", "open"], 0.22, 0.022);
  for (const [ty, tz, count, spread, long, col] of [
    [y + 0.018, back - 0.002, 15, 0.017, 0.088, PELT],
    [y * 0.88, back - 0.016, 13, 0.019, 0.086, FUR],
    [y * 0.76, back - 0.03, 13, 0.019, 0.084, PELT],
    [y * 0.64, back - 0.04, 11, 0.021, 0.082, FUR],
    [y * 0.52, back - 0.048, 9, 0.023, 0.078, PELT],
  ] as const) {
    for (let i = 0; i < count; i++) {
      const lx = (i - (count - 1) / 2) * spread;
      lock(k, { at: [lx, ty, tz], out: [lx * 2, 0.15, -1] }, { long: long - Math.abs(i - (count - 1) / 2) * 0.0025, w: 0.016, flow: [lx * 0.25, -1, -0.25], lift: 0.22, colour: col, tip: PALE, flat: true });
    }
  }
  k.add(sweep(smooth([
    { at: [-shoulder.x * 1.02, y + 0.01, -0.03], w: 0.042 },
    { at: [0, y + 0.03, -chest.h * 0.9], w: 0.042 },
    { at: [shoulder.x * 1.02, y + 0.01, -0.03], w: 0.042 },
  ], 14), { sides: 28, ends: ["open", "open"], side: [0, 1, 0] }), FUR);

  const fit: Fit = { m: M, banner, handR: [0, 0, 0], handL: [0, 0, 0], dress: { tunic: banner, sleeve: SKIN, cuff: CUFF, legs: LEGS, boots: BOOT, belt: BELT }, skin: SKIN, foreL: [0, 0, 0], shaft: [0, 0, 0], trunk: 0, twoHands: false };
  baldric(k, fit, banner);
  k.add(new SphereGeometry(0.016, 20, 14), GOLD, { x: chest.w * 0.38, y: y - 0.02, z: chest.h * 0.96, s: [1, 1, 0.5], shine: 0.75 });
  k.add(lathe([[0.015, -0.003], [0.0185, 0], [0.015, 0.003]], 24), GOLD, { x: chest.w * 0.38, y: y - 0.02, z: chest.h * 0.98, rx: Math.PI / 2, shine: 0.8 });
  both((side) => {
    const line = (dy: number): V3[] => [[side * 0.03, y - 0.03 + dy, chest.h * 0.98], [side * chest.w * 0.8, y + 0.026 + dy, chest.h * 0.5]];
    if (side > 0) k.add(sheet([line(0.014), line(-0.014)], 0.004), PELT);
    k.add(sweep(smooth([
      { at: [side * shoulder.x * 0.72, y + 0.012, 0.02], w: 0.02 },
      { at: [side * chest.w * 0.45, y - 0.055, chest.h * 0.98], w: 0.016 },
    ], 10), { sides: 18, ends: ["open", 0.004] }), FUR);
    for (const c of [-0.007, 0, 0.007]) {
      k.add(shape.cone(0.0024, 0.01, 8), 0x26201c, { x: side * chest.w * 0.45 + c, y: y - 0.062, z: chest.h * 0.99, rx: Math.PI * 0.85 });
    }
  });
}

function buildHand(k: Kit, at: V3, from: V3): void {
  const size = 0.031 * M.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.82, 20, 14), SKIN, { x: c * 0.3, z: d * 0.3, s: [1, 1.05, 1] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => void k.add(sweep([0, 0.17, 0.35, 0.52, 0.7, 0.85, 1].map((t): Ring => {
      const e = wrist + a + (b - a) * t;
      return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.18) };
    }), { sides: 18, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(SKIN, 1.03));
    [-0.68, -0.25, 0.2, 0.64].forEach((y, i) => finger(y, 0.7, 4 - Math.abs(i - 1.6) * 0.15, 0.84, 0.24));
    finger(0.55, -0.4, -2.1, 0.9, 0.24, 0.15);
  });
}

function buildFoot(k: Kit, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const top: V3 = [knee[0], knee[1] - 0.004, knee[2]];
  const on = (t: number, w: number, back = 0): Ring => ({ at: [x + (top[0] - x) * t, y + (top[1] - y) * t, z + (top[2] - z) * t - back], w: w * M.leg });
  k.add(sweep(smooth([on(-0.15, 0.027), on(0.05, 0.029), on(0.2, 0.028), on(0.5, 0.034, 0.004), on(0.75, 0.036, 0.002)], 24), { sides: 48, ends: ["open", "open"] }), BOOT);
  // Leather boot straps around shin.
  for (const bt of [0.22, 0.48]) {
    k.add(sweep([on(bt - 0.03, 0.0355, 0.002), on(bt + 0.03, 0.0365, 0.002)], { sides: 32, ends: ["open", "open"] }), DARK_LEATHER);
  }
  k.add(sweep(smooth([on(0.68, 0.04, 0.002), on(0.74, 0.044, 0.001), on(0.96, 0.043), on(1, 0.038)], 18), { sides: 48, ends: ["open", "open"] }), FUR, { facet: true });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    lock(k, { at: [top[0] + Math.cos(a) * 0.042 * M.leg, top[1] - 0.01, top[2] + Math.sin(a) * 0.042 * M.leg], out: [Math.cos(a), 0, Math.sin(a)] }, { long: 0.042, w: 0.013, flow: [Math.cos(a) * 0.3, -1, Math.sin(a) * 0.3], lift: 0.2, colour: PELT, tip: FUR, flat: true });
  }
  k.group({ x, y: y - 0.04 * M.unit, z, ry: Math.sign(x) * 0.22, s: M.unit }, () => {
    const shoe = smooth([{ at: [0, 0.023, -0.03], w: 0.022 * M.leg, h: 0.019 }, { at: [0, 0.026, 0.004], w: 0.028 * M.leg, h: 0.024 }, { at: [0, 0.018, 0.05], w: 0.027 * M.leg, h: 0.016 }], 18);
    k.add(sweep(shoe, { sides: 32, ends: [0.008, 0.012], square: 2.5 }), shade(BOOT, 0.88));
    k.add(sweep(shoe.map(({ at, w }) => ({ at: [0, 0.0045, at[2] * 1.05] as V3, w: w * 1.08, h: 0.0045 })), { sides: 16, ends: [0.006, 0.012], square: 2.5 }), 0x3a2a20);
  });
}

function detailedAxe(k: Kit, { side, long, s = 1 }: { side: 1 | -1; long: number; s?: number }): void {
  k.add(lathe([[0.0135, -0.09], [0.013, long * 0.5], [0.0125, long]], 32), WOOD);
  k.add(lathe(Array.from({ length: 14 }, (_, i) => [i % 2 ? 0.017 : 0.0145, -0.036 + i * 0.0062] as const), 28, { ends: ["open", "open"] }), DARK_LEATHER);
  k.add(lathe([[0.0155, -0.102], [0.017, -0.096], [0.015, -0.088]], 28), GOLD, { shine: 0.72 });
  k.group({ y: long - 0.045 * s, s }, () => {
    k.add(lathe([[0.019, -0.04], [0.021, -0.034], [0.02, 0.034], [0.019, 0.04]], 28), DARK_STEEL, { shine: 0.65 });
    const blade: [number, number][] = [
      [0.01, -0.024], [0.03, -0.028], [0.046, -0.036], [0.068, -0.06], [0.088, -0.086],
      [0.105, -0.068], [0.116, -0.046], [0.122, -0.02], [0.124, 0.004], [0.12, 0.03],
      [0.114, 0.054], [0.102, 0.069], [0.088, 0.08], [0.068, 0.058], [0.046, 0.034], [0.03, 0.028], [0.01, 0.026],
    ];
    k.add(plate(side > 0 ? blade : blade.map(([x, y]): [number, number] => [-x, y]).reverse(), 0.018, 0.006), (x) => (Math.abs(x) > 0.094 ? EDGE : STEEL), { shine: 0.92 });
    k.add(new SphereGeometry(0.012, 16, 12), GOLD, { x: side * 0.034, s: [0.8, 1, 1.3], shine: 0.78 });
    k.add(lathe([[0.013, -0.002], [0.016, 0], [0.013, 0.002]], 24), GOLD, { x: side * 0.055, rx: Math.PI / 2, shine: 0.8 });
    k.add(shape.cone(0.012, 0.034, 16), DARK_STEEL, { x: -side * 0.032, rz: (side * Math.PI) / 2, shine: 0.75 });
  });
}

function buildBerserker(k: Kit, banner: number): void {
  const reach = M.upper + M.fore;
  const target = (side: 1 | -1, h: V3): V3 => [side * M.shoulder.x + h[0] * reach, M.shoulder.y + h[1] * reach, h[2] * reach];
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };

  // Legs first (right then left, matching soldier.ts).
  both((side) => {
    const hip: V3 = [side * M.hip.x, M.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * M.hip.x * 1.35, M.hip.y - (M.thigh + M.shin) * 0.985, forward], M.thigh, M.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      k.add(sweep(smooth([
        { at: lerp(hip, mid, 0.1), w: 0.036 * M.leg },
        { at: lerp(hip, mid, 0.45), w: 0.04 * M.leg },
        { at: lerp(hip, mid, 0.8), w: 0.035 * M.leg },
        { at: lerp(hip, mid, 1.05), w: 0.031 * M.leg },
      ], 28), { sides: 52, ends: ["open", 0.014 * M.leg] }), LEGS);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, end, mid));
    });
  });

  // Chest -> head, armR -> foreR -> weapon, armL -> foreL.
  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => buildTrunkAndChest(k, banner));
    k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k));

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
            { at: lerp(shoulder, mid, -0.16), w: 0.03 * M.arm },
            { at: lerp(shoulder, mid, 0.2), w: 0.04 * M.arm },
            { at: lerp(shoulder, mid, 0.86), w: 0.031 * M.arm },
            { at: lerp(mid, end, 0.15), w: 0.0315 * M.arm },
            { at: lerp(mid, end, 0.42), w: 0.0325 * M.arm },
            { at: lerp(mid, end, 0.82), w: 0.025 * M.arm },
          ], 48);
          k.soft(bent, () => {
            k.add(sweep(rings, { sides: 56, ends: [0.014 * M.arm, "open"] }), (x, y, z) => (past(x, y, z) > 0.145 ? CUFF : SKIN), { crisp: true });
            // Studded leather bracer cuff & straps with gold rivets on forearm.
            k.add(sweep(smooth([
              { at: lerp(mid, end, 0.16), w: 0.0355 * M.arm },
              { at: lerp(mid, end, 0.24), w: 0.037 * M.arm },
              { at: lerp(mid, end, 0.78), w: 0.029 * M.arm },
              { at: lerp(mid, end, 0.84), w: 0.027 * M.arm },
            ], 12), { sides: 36, ends: ["open", "open"] }), (_x, _y, _z) => CUFF);
            for (const bt of [0.22, 0.42, 0.62, 0.78]) {
              const bp = lerp(mid, end, bt);
              k.add(new SphereGeometry(0.0055, 12, 8), GOLD, { x: bp[0] + side * 0.03 * M.arm, y: bp[1], z: bp[2], shine: 0.75 });
            }
          });
          buildHand(k, end, mid);
          hold();
        });
      });
    };

    buildArm(-1, hands.R, STANCE.elbowR, () => {
      k.part("weapon", hands.R, () => k.group({ x: hands.R[0], y: hands.R[1], z: hands.R[2], s: M.unit }, () => k.group({ rx: 0.22, rz: 0.3 }, () => k.group({ ry: 0.75 }, () => detailedAxe(k, { side: -1, long: 0.27, s: 1.12 })))));
    });
    buildArm(1, hands.L, STANCE.elbowL, () => {
      k.group({ x: hands.L[0], y: hands.L[1], z: hands.L[2], s: M.unit }, () => k.group({ rx: 0.22, rz: -0.34 }, () => k.group({ ry: -0.75 }, () => detailedAxe(k, { side: 1, long: 0.23, s: 0.98 }))));
    });
  });
}

export const berserkers: Finished = { gait: finished("berserkers")!.gait, build: buildBerserker };
