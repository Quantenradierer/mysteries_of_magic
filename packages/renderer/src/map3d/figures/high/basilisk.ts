// High-detail Basilisk (docs/art/high-detail.md): sculpted cold grey-green reptilian body with overlapping 3D dorsal and
// flank scale plates, ventral belly scutes and throat dewlap folds; 14-spine scalloped red-to-ember sail crest and webbed
// caudal tail crest; muscular sprawling legs with thigh/shin scale plates, knee osteoderm spurs, 4 knuckle-plated toes
// and curved ivory claws; armored skull with flared nostril rims, labial lip scales, heavy brow plates over large glowing
// pale eyes with slit pupils, broad-spined 7-spike webbed royal crown, 7-rayed cheek frills, 22 curved fangs and forked tongue.
import { BufferAttribute, BufferGeometry, SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { type Ring, sheet, sweep, type V3 } from "../../shapes";
import { BASILISK } from "../basilisk";
import type { Finished } from "../finished";
import { between, blend, smooth } from "../nature";
import { flesh } from "../pelt";
import { both, shade } from "../soldier";

const HIDE = 0x7d9382;
const HIDE_LIGHT = 0x9cb39e;
const DEEP = 0x566e60;
const FLANK = 0xc9cbaa;
const BAND = 0x3a5045;
const BELLY = 0xe6dca0;
const RED = 0xd8432c;
const RED_DARK = 0x942818;
const EMBER = 0xf4a04a;
const EYE = 0xfaf7b8;
const HORN = 0xf0e6c4;
const TOOTH = 0xfbf3dc;

const TRUNK: Ring[] = [
  { at: [0, 0.22, -0.3], w: 0.12, h: 0.1 },
  { at: [0, 0.235, -0.2], w: 0.165, h: 0.135 },
  { at: [0, 0.24, -0.06], w: 0.19, h: 0.15 },
  { at: [0, 0.25, 0.08], w: 0.185, h: 0.15 },
  { at: [0, 0.27, 0.2], w: 0.155, h: 0.135 },
  { at: [0, 0.3, 0.3], w: 0.115, h: 0.11 },
];
const TAIL: Ring[] = [
  { at: [0, 0.23, -0.26], w: 0.13, h: 0.11 },
  { at: [0.02, 0.18, -0.4], w: 0.095, h: 0.09 },
  { at: [0.09, 0.12, -0.53], w: 0.074, h: 0.072 },
  { at: [0.2, 0.085, -0.62], w: 0.056, h: 0.056 },
  { at: [0.33, 0.07, -0.64], w: 0.04, h: 0.04 },
  { at: [0.44, 0.09, -0.58], w: 0.026, h: 0.026 },
  { at: [0.5, 0.15, -0.5], w: 0.01, h: 0.01 },
];

const hide = (x: number, y: number, z: number, n: { y: number }): number => {
  const side = blend(FLANK, HIDE, n.y * 1.6 + 0.55);
  const band = Math.max(0, Math.sin(z * 34 + Math.abs(x) * 14) * 1.7 - 0.5) * Math.min(1, Math.max(0, n.y + 0.35) * 2) * (y > 0.1 ? 1 : 0.5);
  return blend(blend(side, BELLY, -n.y * 2.6 - 0.7), BAND, band * 0.8);
};

/** Sculpts subtle reptilian belly scute ridges onto a swept body/tail geometry. */
function sculptScutes(rings: readonly Ring[], sides: number, ends: readonly [number | "open", number | "open"], side?: V3) {
  const g = sweep(rings, { sides, ends, side });
  const p = g.getAttribute("position") as BufferAttribute;
  for (let j = 0; j < rings.length; j++) {
    const scute = j % 2 ? 1.018 : 0.988;
    const [cx, cy, cz] = rings[j]!.at;
    for (let i = 0; i < sides; i++) {
      const idx = j * sides + i;
      const [px, py, pz] = [p.getX(idx), p.getY(idx), p.getZ(idx)];
      if (py < cy - 0.02) {
        p.setXYZ(idx, cx + (px - cx) * scute, cy + (py - cy) * scute, cz + (pz - cz) * scute);
      }
    }
  }
  g.computeVertexNormals();
  return g;
}

/** Builds staggered rows of overlapping 3D reptilian scales along the visible upper back and flanks only. */
function dorsalScales(
  k: Kit,
  rings: readonly Ring[],
  rows: number,
  arcCount: number,
  scaleDepth: number,
  maxArc = 1.68,
): void {
  const line = smooth(rings, rows + 1);
  const points: number[] = [];
  const index: number[] = [];
  for (let r = 0; r < rows; r++) {
    const a = line[r]!;
    const b = line[r + 1]!;
    // Direction along the sweep (head -> tail or tail -> head): scales always point backward!
    const dx = b.at[0] - a.at[0];
    const dy = b.at[1] - a.at[1];
    const dz = b.at[2] - a.at[2];
    const len = Math.hypot(dx, dy, dz) || 1;
    const [tx, ty, tz] = [dx / len, dy / len, dz / len];
    // Sideways perpendicular in xz plane.
    const [sx, sz] = [tz / Math.hypot(tx, tz || 1e-4), -tx / Math.hypot(tx, tz || 1e-4)];
    const [ux, uy, uz] = [ty * sz, tz * sx - tx * sz, -ty * sx];
    const uLen = Math.hypot(ux, uy, uz) || 1;
    const [nx, ny, nz] = [ux / uLen, Math.abs(uy / uLen), uz / uLen];

    for (let i = 0; i < arcCount; i++) {
      const frac = ((i + (r % 2 ? 0.25 : 0.75)) / arcCount) * 2 - 1;
      const ang = frac * maxArc;
      if (Math.abs(ang) < 0.14) continue; // Leave room for the central dorsal sail/crest
      const sinA = Math.sin(ang);
      const cosA = Math.cos(ang);
      const hw = ((a.w * maxArc * 2) / arcCount) * 0.62;
      const w0 = a.w * 0.99;
      const h0 = (a.h ?? a.w) * 0.99;
      const w1 = b.w * 1.035;
      const h1 = (b.h ?? b.w) * 1.035;

      const onRing = (cx: number, cy: number, cz: number, rw: number, rh: number, off: number): V3 => [
        cx + (sx * sinA * rw + nx * cosA * rh) + (sx * sinA + nx * cosA) * off,
        cy + ny * cosA * rh + ny * cosA * off,
        cz + (sz * sinA * rw + nz * cosA * rh) + (sz * sinA + nz * cosA) * off,
      ];
      const baseCenter = onRing(a.at[0], a.at[1], a.at[2], w0, h0, 0);
      const tipPos = onRing(b.at[0], b.at[1], b.at[2], w1, h1, scaleDepth);
      // Side edges of the diamond scale.
      const tangS: V3 = [sx * cosA - nx * sinA, -ny * sinA, sz * cosA - nz * sinA];
      const leftPos: V3 = [
        (baseCenter[0] + tipPos[0]) * 0.5 - tangS[0] * hw,
        (baseCenter[1] + tipPos[1]) * 0.5 - tangS[1] * hw,
        (baseCenter[2] + tipPos[2]) * 0.5 - tangS[2] * hw,
      ];
      const rightPos: V3 = [
        (baseCenter[0] + tipPos[0]) * 0.5 + tangS[0] * hw,
        (baseCenter[1] + tipPos[1]) * 0.5 + tangS[1] * hw,
        (baseCenter[2] + tipPos[2]) * 0.5 + tangS[2] * hw,
      ];
      const ridgeMid: V3 = [
        (baseCenter[0] + tipPos[0]) * 0.5 + (sx * sinA + nx * cosA) * (scaleDepth * 0.55),
        (baseCenter[1] + tipPos[1]) * 0.5 + ny * cosA * (scaleDepth * 0.55),
        (baseCenter[2] + tipPos[2]) * 0.5 + (sz * sinA + nz * cosA) * (scaleDepth * 0.55),
      ];
      const v0 = points.length / 3;
      for (const pt of [baseCenter, leftPos, ridgeMid, rightPos, tipPos]) points.push(...pt);
      index.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3, v0 + 1, v0 + 4, v0 + 2, v0 + 2, v0 + 4, v0 + 3);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const paint: Paint = (x, y, z, n) => {
    const base = hide(x, y, z, n);
    return blend(base, HIDE_LIGHT, 0.18 + Math.max(0, n.y * 0.28));
  };
  k.add(g, paint, { shine: 0.28 });
}

/** Scalloped dorsal sail with curved fin-rays and translucent ember-edged membrane. */
function sail(k: Kit, line: readonly Ring[], height: (t: number) => number, spines: number): void {
  const rings = smooth(line, spines * 2 + 1);
  const foot = rings.map((r): V3 => [r.at[0], r.at[1] + (r.h ?? r.w) * 0.9, r.at[2]]);
  const top = rings.map((_, i): V3 => {
    const t = i / (spines * 2);
    const h = height(t) * (i % 2 ? 1.06 : 0.56);
    return [foot[i]![0], foot[i]![1] + h, foot[i]![2] - height(t) * 0.36];
  });
  const mid1 = foot.map((p, i) => between(p, top[i]!, 0.35));
  const mid2 = foot.map((p, i) => between(p, top[i]!, 0.72));
  k.add(sheet([foot, mid1, mid2, top], 0.009), (x, y, z) => {
    const i = foot.reduce((best, p, j) => (Math.hypot(p[0] - x, p[2] - z) < Math.hypot(foot[best]![0] - x, foot[best]![2] - z) ? j : best), 0);
    return blend(RED, EMBER, (y - foot[i]![1]) * 11 - 0.15);
  }, { thin: 0.42 });

  rings.forEach((_, i) => {
    if (i % 2 === 0) return;
    const f = foot[i]!;
    const t = top[i]!;
    const m = between(f, t, 0.55);
    k.add(sweep([
      { at: f, w: 0.016 },
      { at: [m[0], m[1] + 0.006, m[2] + 0.004], w: 0.0105 },
      { at: [t[0], t[1] + 0.024, t[2] - 0.01], w: 0.0025 },
    ], { sides: 6, ends: ["open", 0.002] }), (_x, y) => blend(RED_DARK, EMBER, (y - f[1]) * 6), { shine: 0.25 });
  });
}

/** Sprawling reptilian leg: muscular thigh with scale plates, knee osteoderm spurs, plated shin, 4 jointed toes & curved claws. */
function buildLeg(k: Kit, s: 1 | -1, front: boolean): void {
  const z = front ? 0.17 : -0.2;
  const hip: V3 = [s * 0.13, 0.235, z];
  const knee: V3 = [s * 0.31, 0.27, z + (front ? -0.04 : 0.07)];
  const foot: V3 = [s * 0.36, 0.045, z + (front ? 0.06 : 0.02) + s * 0.03];
  const names = front
    ? ([s > 0 ? "legL" : "legR", s > 0 ? "shinL" : "shinR"] as const)
    : ([s > 0 ? "legBL" : "legBR", s > 0 ? "shinBL" : "shinBR"] as const);

  k.part(names[0], hip, () => {
    const thighRings = [
      { at: [s * 0.07, 0.232, z] as V3, w: 0.086, h: 0.072 },
      { at: [s * 0.17, 0.264, z + (front ? -0.012 : 0.02)] as V3, w: front ? 0.086 : 0.1, h: front ? 0.074 : 0.086 },
      { at: between(hip, knee, 0.72), w: 0.056, h: 0.052 },
      { at: knee, w: 0.051, h: 0.051 },
    ];
    k.add(flesh(thighRings, 14, { sides: 18, ends: ["open", 0.02], side: [0, 0, 1] }), hide, { shine: 0.18 });

    // Armored dorsal osteoderm scale plates along the thigh.
    for (const t of [0.28, 0.54, 0.78]) {
      const tp = between(hip, knee, t);
      k.add(new SphereGeometry(0.024, 7, 5), DEEP, { x: tp[0], y: tp[1] + 0.046, z: tp[2], s: [1.1, 0.45, 0.9], shine: 0.26 });
    }

    // Sculpted osteoderm knee/elbow spur + twin flanking scale horns.
    k.add(sweep([
      { at: [knee[0] + s * 0.006, knee[1] + 0.018, knee[2] - 0.01], w: 0.024 },
      { at: [knee[0] + s * 0.024, knee[1] + 0.055, knee[2] - 0.025], w: 0.012 },
      { at: [knee[0] + s * 0.036, knee[1] + 0.088, knee[2] - 0.038], w: 0.002 },
    ], { sides: 8, ends: ["open", 0.002] }), (_x, y) => blend(BAND, HORN, (y - knee[1]) * 14), { shine: 0.36 });
    for (const off of [-0.025, 0.025]) {
      k.add(shape.cone(0.012, 0.04, 5), HORN, { x: knee[0] + s * 0.016, y: knee[1] + 0.038, z: knee[2] + off, rz: -s * 0.5, rx: -0.35 + off * 4, shine: 0.34 });
    }

    k.part(names[1], knee, () => {
      k.add(flesh([
        { at: knee, w: 0.046, h: 0.046 },
        { at: [knee[0] + (foot[0] - knee[0]) * 0.3 + s * 0.012, knee[1] + (foot[1] - knee[1]) * 0.3, knee[2] + (foot[2] - knee[2]) * 0.3], w: 0.061, h: 0.063 },
        { at: between(knee, foot, 0.7), w: 0.035, h: 0.037 },
        { at: [foot[0], 0.045, foot[2]], w: 0.038, h: 0.038 },
      ], 14, { sides: 16, ends: [0.02, 0.01] }), (_x, y, _z, n) => blend(blend(FLANK, HIDE, n.y * 1.5 + 0.7), BAND, Math.max(0, Math.sin(y * 75)) * 0.55), { shine: 0.18 });

      // Scale-plated forearm/shin crest along the trailing edge.
      for (const t of [0.22, 0.42, 0.62, 0.8]) {
        const sp = between(knee, foot, t);
        k.add(shape.cone(0.0105, 0.028, 5), HIDE, { x: sp[0] + s * 0.018, y: sp[1] + 0.008, z: sp[2] - 0.028, rz: -s * 0.35, rx: -0.85, shine: 0.28 });
      }

      // Scaled broad foot pad, 4 articulated knuckle-plated toes & curved tapered claws.
      k.group({ x: foot[0], z: foot[2], ry: s * 0.35 }, () => {
        k.add(sweep([
          { at: [0, 0.03, -0.032], w: 0.042, h: 0.028 },
          { at: [0, 0.03, 0.032], w: 0.056, h: 0.026 },
        ], { sides: 12, ends: [0.012, 0.01] }), HIDE, { shine: 0.16 });
        for (const a of [-0.65, -0.22, 0.22, 0.65]) {
          const [dx, dz] = [Math.sin(a), Math.cos(a)];
          const p0: V3 = [dx * 0.03, 0.028, dz * 0.03];
          const p1: V3 = [dx * 0.072, 0.032, dz * 0.068];
          const p2: V3 = [dx * 0.104, 0.022, dz * 0.094];
          k.add(sweep([
            { at: p0, w: 0.021, h: 0.018 },
            { at: p1, w: 0.02, h: 0.018 },
            { at: p2, w: 0.016, h: 0.015 },
          ], { sides: 9, ends: ["open", 0.006] }), (_x, _y, pz) => (Math.hypot(dx * 0.072, pz) > 0.055 ? DEEP : HIDE), { shine: 0.2 });
          // Dorsal toe knuckle scale pad.
          k.add(new SphereGeometry(0.014, 6, 5), DEEP, { x: p1[0], y: p1[1] + 0.012, z: p1[2], s: [0.95, 0.55, 1.1], shine: 0.24 });
          // Curved tapered ivory claw.
          k.add(sweep([
            { at: [dx * 0.1, 0.023, dz * 0.092], w: 0.0135 },
            { at: [dx * 0.132, 0.019, dz * 0.122], w: 0.0085 },
            { at: [dx * 0.156, 0.004, dz * 0.144], w: 0.0015 },
          ], { sides: 8, ends: ["open", 0.001] }), HORN, { shine: 0.45 });
        }
      });
    });
  });
}

/** Armored basilisk skull: brow plates, large glowing pale eyes, labial lip scales, bold 7-spike webbed crown, 7-ray cheek frills, curved fangs & forked tongue. */
function buildHead(k: Kit): void {
  k.part("head", [0, 0.36, 0.33], () => k.group({ y: 0.395, z: 0.36, s: 1.06 }, () => {
    const skullRings = smooth([
      { at: [0, 0.004, -0.072], w: 0.092, h: 0.082 },
      { at: [0, 0.018, 0], w: 0.144, h: 0.098 },
      { at: [0, 0.008, 0.07], w: 0.116, h: 0.078 },
      { at: [0, 0, 0.14], w: 0.089, h: 0.055 },
      { at: [0, -0.002, 0.192], w: 0.066, h: 0.041 },
    ], 16);
    const skull = sweep(skullRings, { sides: 24, ends: [0.02, 0.016], square: 2.5 });
    const sp = skull.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < sp.count; i++) {
      let [x, y, z] = [sp.getX(i), sp.getY(i), sp.getZ(i)];
      if (y > 0.02 && z > 0.02 && z < 0.1) {
        const dEye = Math.hypot((Math.abs(x) - 0.09) / 0.036, (y - 0.05) / 0.034);
        if (dEye < 1.1) x -= Math.sign(x) * (1.1 - dEye) * 0.012;
      }
      if (y > 0.03 && z > 0.09 && Math.abs(x) < 0.032) {
        y += 0.006;
      }
      sp.setXYZ(i, x, y, z);
    }
    skull.computeVertexNormals();
    k.add(skull, (_x, _y, z, n) => (n.y < -0.4 ? BELLY : blend(HIDE, DEEP, (n.y - 0.3) * 0.9 + (z < -0.04 ? 0.4 : 0))), { shine: 0.22 });

    // Dorsal armored cranial scale plates on top of the snout & forehead.
    for (const [cz, cw, ch] of [[0.03, 0.04, 0.012], [0.075, 0.034, 0.011], [0.12, 0.026, 0.01]] as const) {
      k.add(new SphereGeometry(cw, 8, 5), DEEP, { y: 0.078 - cz * 0.18, z: cz, s: [1.1, ch / cw, 1.3], shine: 0.28 });
    }

    both((s) => {
      // Sculpted upper labial lip scales along snout rim.
      for (const [lz, lx, r] of [[0.05, 0.106, 0.013], [0.088, 0.096, 0.012], [0.125, 0.083, 0.011], [0.16, 0.068, 0.01]] as const) {
        k.add(new SphereGeometry(r, 8, 6), DEEP, { x: s * lx, y: -0.03, z: lz, s: [0.65, 0.85, 1.3], shine: 0.24 });
      }

      // Large glowing pale basilisk eyes under heavy sculpted armoured brow shields.
      k.add(new SphereGeometry(0.045, 16, 11), EYE, { x: s * 0.099, y: 0.052, z: 0.058, s: [0.75, 0.95, 1], glow: true });
      k.add(new SphereGeometry(0.013, 8, 6), 0x4c6b24, { x: s * 0.125, y: 0.05, z: 0.082, s: [0.6, 2.05, 0.8], ry: s * 0.6 });
      k.add(sweep(smooth([
        { at: [s * 0.048, 0.088, 0.11], w: 0.015, h: 0.012 },
        { at: [s * 0.085, 0.106, 0.086], w: 0.022, h: 0.015 },
        { at: [s * 0.112, 0.109, 0.056], w: 0.024, h: 0.016 },
        { at: [s * 0.136, 0.098, -0.002], w: 0.015, h: 0.012 },
      ], 10), { sides: 9, ends: [0.008, 0.02], side: [0, 1, 0] }), DEEP, { shine: 0.3 });
      // Nostril scale rim & cavity.
      k.add(new SphereGeometry(0.017, 9, 7), DEEP, { x: s * 0.036, y: 0.03, z: 0.19, s: [0.95, 0.85, 1.1] });
      k.add(new SphereGeometry(0.011, 7, 5), 0x263216, { x: s * 0.037, y: 0.031, z: 0.197 });

      // Curved conical upper reptilian fangs (6 per side).
      for (const [z, h] of [[0.048, 0.028], [0.075, 0.033], [0.105, 0.038], [0.135, 0.034], [0.16, 0.038], [0.18, 0.046]] as const) {
        const tx = s * (0.1 - (z - 0.05) * 0.31);
        k.add(sweep([
          { at: [tx, -0.035, z], w: 0.01 },
          { at: [tx * 0.96, -0.035 - h * 0.55, z + 0.002], w: 0.006 },
          { at: [tx * 0.92, -0.035 - h, z - 0.002], w: 0.0012 },
        ], { sides: 6, ends: ["open", 0.001] }), TOOTH, { shine: 0.45 });
      }

      // 7-rayed spiny reptilian cheek frill with scalloped red-to-ember webbed membrane.
      const rayAngles = [-0.62, -0.4, -0.18, 0.04, 0.26, 0.48, 0.7] as const;
      const rootPts: V3[] = rayAngles.map((_a, idx) => {
        const t = idx / (rayAngles.length - 1);
        return [s * (0.102 + Math.sin(t * Math.PI) * 0.018), 0.08 - t * 0.135, -0.05 + t * 0.02];
      });
      const tipPts: V3[] = rayAngles.map((a, idx) => {
        const t = idx / (rayAngles.length - 1);
        const len = 0.084 + Math.sin(t * Math.PI) * 0.058;
        return [s * (0.12 + Math.cos(a) * len), 0.08 - t * 0.135 - Math.sin(a) * len * 0.75, -0.095 - Math.sin(t * Math.PI) * 0.04];
      });
      const zig = (pts: V3[], cut: number): V3[] =>
        pts.flatMap((p, i) => (i < pts.length - 1 ? [p, between(between(p, pts[i + 1]!, 0.5), between(rootPts[i]!, rootPts[i + 1]!, 0.5), cut)] : [p]));
      const frillRows = [zig(rootPts, 0), zig(rootPts.map((p, i) => between(p, tipPts[i]!, 0.5)), 0.22), zig(tipPts, 0.42)];
      k.add(sheet(s > 0 ? frillRows : frillRows.map((r) => [...r].reverse()), 0.008), (x) => blend(shade(RED, 0.92), EMBER, (Math.abs(x) - 0.12) * 11), { thin: 0.42 });
      rayAngles.forEach((_, i) => {
        k.add(sweep([
          { at: rootPts[i]!, w: 0.012 },
          { at: tipPts[i]!, w: 0.0022 },
        ], { sides: 6, ends: ["open", 0.001] }), shade(RED, 0.76), { shine: 0.24 });
      });
    });

    // Royal 7-spike fanned basilisk crown with bold spined ridges and translucent scalloped webbing.
    const crownAngles = [-0.78, -0.52, -0.26, 0, 0.26, 0.52, 0.78] as const;
    const crownHeights = [0.12, 0.155, 0.19, 0.215, 0.19, 0.155, 0.12] as const;
    const cRoot: V3[] = crownAngles.map((a) => [Math.sin(a) * 0.076, 0.075, -0.02]);
    const cMid: V3[] = crownAngles.map((a, i) => [Math.sin(a) * (0.076 + crownHeights[i]! * 0.52), 0.075 + Math.cos(a) * crownHeights[i]! * 0.58, -0.048]);
    const cTip: V3[] = crownAngles.map((a, i) => [Math.sin(a) * (0.07 + crownHeights[i]! * 0.92), 0.075 + Math.cos(a) * crownHeights[i]! * 1.05, -0.092]);
    const webTop = cRoot.flatMap((p, i) => (i < cRoot.length - 1 ? [between(p, cMid[i]!, 0.95), between(between(p, cRoot[i + 1]!, 0.5), between(cMid[i]!, cMid[i + 1]!, 0.5), 0.45)] : [between(p, cMid[i]!, 0.95)]));
    const webBase = cRoot.flatMap((p, i) => (i < cRoot.length - 1 ? [p, between(p, cRoot[i + 1]!, 0.5)] : [p]));
    k.add(sheet([webBase, webTop], 0.008), (_x, y) => blend(RED_DARK, RED, (y - 0.075) * 14), { thin: 0.45 });
    crownAngles.forEach((_, i) => {
      k.add(sweep([
        { at: cRoot[i]!, w: 0.027, h: 0.019 },
        { at: cMid[i]!, w: 0.021, h: 0.014 },
        { at: cTip[i]!, w: 0.002, h: 0.002 },
      ], { sides: 7, ends: ["open", 0.001] }), (_x, y) => blend(shade(RED, 0.95), EMBER, (y - 0.13) * 6), { shine: 0.25 });
    });

    // Articulated lower jaw with chin scale plates, fleshy forked tongue, and curved lower fangs.
    k.part("jaw", [0, -0.03, -0.02], () => k.group({ rx: 0.16, y: -0.02 }, () => {
      const jawRings = smooth([
        { at: [0, -0.032, -0.03], w: 0.096, h: 0.035 },
        { at: [0, -0.036, 0.06], w: 0.091, h: 0.031 },
        { at: [0, -0.028, 0.15], w: 0.061, h: 0.023 },
      ], 11);
      k.add(sweep(jawRings, { sides: 16, ends: [0.012, 0.014], square: 2.5 }), (_x, _y, _z, n) => (n.y < -0.1 ? BELLY : HIDE), { shine: 0.2 });
      k.add(sweep([
        { at: [0, -0.008, 0], w: 0.048, h: 0.012 },
        { at: [0, -0.006, 0.09], w: 0.036, h: 0.01 },
        { at: [0, -0.004, 0.13], w: 0.02, h: 0.007 },
      ], { sides: 8, ends: [0, 0.008] }), 0xc4504c);
      both((s) => {
        k.add(sweep([
          { at: [s * 0.008, -0.004, 0.125], w: 0.008, h: 0.005 },
          { at: [s * 0.02, 0.001, 0.155], w: 0.002, h: 0.002 },
        ], { sides: 5, ends: ["open", 0.001] }), 0xd6645e);
        for (const [z, h] of [[0.06, 0.028], [0.095, 0.034], [0.13, 0.036], [0.155, 0.03]] as const) {
          const tx = s * (0.088 - z * 0.28);
          k.add(sweep([
            { at: [tx, -0.012, z], w: 0.009 },
            { at: [tx * 0.94, -0.012 + h, z - 0.002], w: 0.0012 },
          ], { sides: 6, ends: ["open", 0.001] }), TOOTH, { shine: 0.42 });
        }
      });
    }));
  }));
}

export const basilisk: Finished = {
  ...BASILISK,
  build(k) {
    const back = (_x: number, _y: number, z: number): number => (z + 0.08) / 0.18;
    const whole = smooth(TAIL, 37);

    k.part("chest", [0, 0.24, 0], () => {
      k.soft(back, () => {
        k.add(sculptScutes(smooth(TRUNK, 30), 28, ["open", "open"]), hide, { shine: 0.16 });
        dorsalScales(k, [...TRUNK].reverse(), 16, 14, 0.0095, 1.28);
        sail(k, TRUNK.slice(0, 5), (t) => 0.088 + Math.sin(t * Math.PI) * 0.078, 9);
      });
      both((s) => buildLeg(k, s, true));
      k.part("neck", [0, 0.28, 0.24], () => {
        k.soft((_x, _y, z) => (z - 0.2) / 0.1, () => {
          const neckRings = smooth([
            { at: [0, 0.285, 0.2], w: 0.15, h: 0.13 },
            { at: [0, 0.32, 0.28], w: 0.118, h: 0.112 },
            { at: [0, 0.365, 0.33], w: 0.1, h: 0.095 },
          ], 12);
          k.add(sculptScutes(neckRings, 22, ["open", "open"]), hide, { shine: 0.16 });
          dorsalScales(k, [...neckRings].reverse(), 6, 10, 0.0085, 1.2);
        });
        buildHead(k);
      });
    });

    both((s) => buildLeg(k, s, false));

    k.part("tail", [0, 0.23, -0.27], () => {
      k.soft((_x, _y, z) => (-0.25 - z) / 0.12, () => {
        const tailBaseRings = whole.slice(0, 21);
        k.add(sculptScutes(tailBaseRings, 22, ["open", "open"], [0, 1, 0]), hide, { shine: 0.15 });
        dorsalScales(k, TAIL.slice(0, 4), 11, 10, 0.008, 1.2);
        sail(k, TAIL.slice(0, 4), (t) => 0.086 - t * 0.042, 5);
      });
      k.part("tailEnd", TAIL[3]!.at, () => {
        k.soft((x) => (x - 0.17) / 0.08, () => {
          const tailEndRings = whole.slice(18);
          k.add(sculptScutes(tailEndRings, 20, ["open", 0.01], [0, 1, 0]), hide, { shine: 0.15 });
          dorsalScales(k, TAIL.slice(3), 10, 8, 0.0055, 1.05);
          // Caudal dorsal crest webbing + serrations tapering to tail tip.
          sail(k, TAIL.slice(3, 6), (t) => 0.044 * (1 - t * 0.72), 4);
        });
      });
    });
  },
};
