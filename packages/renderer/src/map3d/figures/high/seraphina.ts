// High-detail Seraphina, the priestess (docs/art/high-detail.md): sculpted soft face with lashes, earrings, parted combed
// hair, braids and layered shoulder locks; pleated gold-hemmed veil and double-arch sun diadem; draped white robe with
// silky folds, crisp double gold bands, embroidered banner stole and sandals; lined bell sleeves with articulated open hand;
// 13-fold banner cloak with layered sun crest; and fluted ivory sun staff with filigree crescent horns and glowing sun orb.
import { SphereGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { dome, elbow, lathe, oval, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead } from "../body";
import { GAIT, KIT, WOMAN } from "../seraphina";
import type { Finished } from "../finished";
import { byCell, CREST, gaze } from "../hero-form";
import { lock } from "../heroes-17";
import { both, type Dress, type Fit, GOLD, type Measures, shade } from "../soldier";

const SKIN = 0xc98f63;
const HAIR = 0x4a3a3c;
const WHITE = 0xf6f0e2;
const VEIL = 0xfffaf0;
const LIGHT = 0xfff0b0;
const AQUA = 0xbfeccb;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

function bead(k: Kit, at: V3, r = 0.0032, colour = GOLD, shine = 0.85): void {
  k.add(new SphereGeometry(r, 7, 5), colour, { x: at[0], y: at[1], z: at[2], shine });
}

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    // High-resolution soft feminine face & slender neck.
    k.add(sweep(smooth([
      { at: [0, -0.084, 0.018], w: 0.022 * 0.8, h: 0.02 },
      { at: [0, -0.064, 0.01], w: 0.045 * 0.8, h: 0.045 },
      { at: [0, -0.024, 0.004], w: 0.0625, h: 0.0635 },
      { at: [0, 0.024, 0], w: 0.066, h: 0.066 },
      { at: [0, 0.058, -0.004], w: 0.051, h: 0.053 },
    ], 12), { sides: 28, ends: [0.004, 0.014] }), SKIN);
    k.add(sweep(smooth([
      { at: [0, -0.135, -0.01], w: 0.031, h: 0.03 },
      { at: [0, -0.09, -0.006], w: 0.028, h: 0.027 },
      { at: [0, -0.05, -0.004], w: 0.026, h: 0.025 },
    ], 6), { sides: 18, ends: ["open", "open"] }), shade(SKIN, 0.88));

    // Delicate nose with bridge & nostril wings.
    k.add(sweep(smooth([
      { at: [0, 0.016, 0.06], w: 0.005, h: 0.0055 },
      { at: [0, -0.01, 0.072], w: 0.0072, h: 0.008 },
      { at: [0, -0.022, 0.074], w: 0.0088, h: 0.0075 },
      { at: [0, -0.027, 0.064], w: 0.0065, h: 0.005 },
    ], 9), { sides: 14, ends: ["open", 0.002] }), shade(SKIN, 0.96));

    // Full sculpted lips.
    k.add(sweep([-0.017, -0.008, 0, 0.008, 0.017].map((x) => ({
      at: [x, -0.0465, 0.056 - x * x * 14] as V3,
      w: Math.abs(x) > 0.013 ? 0.002 : 0.0052,
    })), { sides: 9, ends: [0.001, 0.001], side: [0, 1, 0] }), 0xc0605a);

    // Expressive eyes with lashes, arched thin brows & gold drop earrings.
    both((s) => {
      gaze(k, s, [0.0275, 0.001, 0.0595], 0.014, 0x5a3a20, { tall: 1.12 });
      k.add(sweep(smooth([
        { at: [s * 0.012, 0.011, 0.064], w: 0.0022 },
        { at: [s * 0.028, 0.016, 0.0635], w: 0.0036 },
        { at: [s * 0.046, 0.012, 0.052], w: 0.0022 },
      ], 8), { sides: 8, ends: [0.001, 0.001], side: [0, 1, 0] }), 0x3a2a24);
      k.add(sweep(smooth([
        { at: [s * 0.01, 0.026, 0.066], w: 0.0032 },
        { at: [s * 0.028, 0.03, 0.063], w: 0.004 },
        { at: [s * 0.047, 0.021, 0.05], w: 0.002 },
      ], 8), { sides: 8, ends: [0.001, 0.001], side: [0, 1, 0] }), shade(HAIR, 0.8));
      k.add(new SphereGeometry(0.0046, 8, 6), GOLD, { x: s * 0.062, y: -0.03, z: 0.014, s: [0.8, 1.4, 0.8], shine: 0.85 });
    });

    // Parted dark hair with combed strands, face-framing braids & layered shoulder locks.
    const hairCrown = sweep(smooth([
      { at: [0, -0.032, -0.022], w: 0.068, h: 0.048 },
      { at: [0, 0.03, -0.01], w: 0.073, h: 0.061 },
      { at: [0, 0.066, 0.0], w: 0.058, h: 0.056 },
      { at: [0, 0.084, 0.0], w: 0.025, h: 0.026 },
    ], 12), { sides: 28, ends: ["open", 0.004] });
    k.add(hairCrown, HAIR);

    both((s) => {
      lock(k, smooth([
        { at: [s * 0.004, 0.072, 0.05], w: 0.015 },
        { at: [s * 0.044, 0.044, 0.056], w: 0.019 },
        { at: [s * 0.066, 0.0, 0.036], w: 0.017 },
        { at: [s * 0.064, -0.05, 0.026], w: 0.009 },
      ], 12).map((r) => r.at), 0.018, shade(HAIR, 1.1), { sides: 10, side: [0, 0, 1] });
      lock(k, smooth([
        { at: [s * 0.064, -0.01, 0.02], w: 0.017 },
        { at: [s * 0.07, -0.07, 0.03], w: 0.018 },
        { at: [s * 0.06, -0.12, 0.058], w: 0.015 },
        { at: [s * 0.054, -0.16, 0.066], w: 0.006 },
      ], 12).map((r) => r.at), 0.018, HAIR, { sides: 10 });
      lock(k, smooth([
        { at: [s * 0.056, -0.02, 0.006], w: 0.013 },
        { at: [s * 0.062, -0.08, 0.016], w: 0.014 },
        { at: [s * 0.052, -0.13, 0.042], w: 0.011 },
        { at: [s * 0.044, -0.158, 0.056], w: 0.004 },
      ], 10).map((r) => r.at), 0.013, shade(HAIR, 1.12), { sides: 9 });
      k.add(lathe([[0.015, -0.005], [0.017, 0], [0.015, 0.005]], 14, { ends: ["open", "open"] }), GOLD, { x: s * 0.064, y: -0.092, z: 0.042, rx: 0.4, shine: 0.85 });
    });

    // High-resolution pleated flowing veil with crisp gold hem (smooth crown over circlet with zero gap).
    const veilCols = 38;
    const veilRow = (y: number, w: number, d: number, open: number, z: number, amp = 0.042): V3[] =>
      Array.from({ length: veilCols + 1 }, (_, i): V3 => {
        const t = i / veilCols;
        const a = open + t * (Math.PI * 2 - open * 2);
        const fold = y < 0.02 ? 1 + Math.cos(t * Math.PI * 14) * amp : 1;
        return [Math.sin(a) * w * fold, y - (y < -0.15 ? Math.cos(a) * 0.012 : 0), z + Math.cos(a) * d * fold];
      });
    const veilRows = [
      veilRow(-0.2, 0.142, 0.092, 1.9, -0.05, 0.055),
      veilRow(-0.184, 0.141, 0.091, 1.9, -0.048, 0.053),
      veilRow(-0.172, 0.139, 0.09, 1.88, -0.046, 0.05),
      veilRow(-0.135, 0.128, 0.085, 1.8, -0.041, 0.044),
      veilRow(-0.095, 0.112, 0.079, 1.68, -0.033, 0.036),
      veilRow(-0.05, 0.094, 0.073, 1.52, -0.022, 0.024),
      veilRow(-0.01, 0.084, 0.073, 1.32, -0.012, 0.01),
      veilRow(0.03, 0.082, 0.077, 1.05, -0.008, 0),
      veilRow(0.068, 0.068, 0.069, 0.78, -0.008, 0),
      veilRow(0.09, 0.038, 0.04, 0.56, -0.01, 0),
      veilRow(0.1, 0.002, 0.002, 0.5, -0.01, 0),
    ];
    k.add(sheet(veilRows, 0.0035), byCell(veilCols, (j) => (j < 2 ? GOLD : VEIL)), { thin: 0.25 });

    // Bevelled gold circlet wrapping cleanly around the veil with gentle outward-facing bevels (no downward shadow shelf).
    k.add(lathe([[0.082, 0.031], [0.0855, 0.039], [0.082, 0.047]], 32, { ends: ["open", "open"] }), GOLD, { z: -0.006, shine: 0.85 });
    for (let i = -5; i <= 5; i++) {
      const a = Math.PI / 2 + i * 0.18;
      bead(k, [Math.cos(a) * 0.0865, 0.0395, Math.sin(a) * 0.0865 - 0.006], 0.0034, shade(GOLD, 1.15));
    }
    k.group({ y: 0.046, z: 0.074, rx: -0.1 }, () => {
      k.add(plate(Array.from({ length: 21 }, (_, i): [number, number] => [Math.cos((i / 20) * Math.PI) * 0.046, Math.sin((i / 20) * Math.PI) * 0.042 - 0.006]), 0.008, 0.0022), GOLD, { shine: 0.85 });
      for (let i = -4; i <= 4; i++) {
        const long = i % 2 === 0 ? 0.112 - Math.abs(i) * 0.006 : 0.074 - Math.abs(i) * 0.003;
        k.group({ rz: -i * 0.36 }, () => {
          k.add(plate([[-0.0075, 0.034], [0.0075, 0.034], [0, long]], 0.006, 0.0018), GOLD, { shine: 0.88 });
          if (i % 2 === 0) bead(k, [0, 0.042, 0.005], 0.0028, LIGHT);
        });
      }
      k.add(lathe([[0.017, -0.004], [0.019, 0.002], [0.014, 0.006]], 18, { ends: ["open", "open"] }), GOLD, { y: 0.012, z: 0.004, rx: Math.PI / 2, shine: 0.88 });
      k.add(shape.rock(0.0135, 2), LIGHT, { y: 0.012, z: 0.009, glow: true });
    });
  });
}

function buildTrunk(k: Kit, m: Measures): void {
  const { waist: w, chest: c, shoulder: s, unit: u } = m;
  const bodice = sweep(smooth([
    { at: [0, w.y - 0.03, 0], w: w.w * 1.1, h: w.h * 1.1 },
    { at: [0, w.y, 0], w: w.w, h: w.h },
    { at: [0, c.y - 0.012, 0.004], w: c.w * 0.92, h: c.h * 1.02 },
    { at: [0, c.y + 0.014, 0.008], w: c.w * 0.98, h: c.h * 1.14 },
    { at: [0, s.y + 0.002, 0], w: c.w * 0.96, h: c.h * 0.86 },
    { at: [0, s.y + 0.03 * u, 0], w: 0.034 * u, h: 0.032 * u },
  ], 14), { sides: 34, ends: ["open", "open"], square: 2.15 });
  k.add(bodice, WHITE, { thin: 0.15 });

  // Sculpted gold corset/sash with upper/lower filigree borders & faceted aqua jewel.
  k.add(sweep(smooth([
    { at: [0, w.y - 0.019, 0], w: w.w * 1.1, h: w.h * 1.12 },
    { at: [0, w.y - 0.002, 0], w: w.w * 1.08, h: w.h * 1.1 },
    { at: [0, w.y + 0.014, 0], w: w.w * 1.14, h: w.h * 1.16 },
    { at: [0, w.y + 0.028, 0], w: w.w * 1.2, h: w.h * 1.24 },
  ], 9), { sides: 34, ends: ["open", 0], square: 2.15 }), (_x, y) => (Math.abs(y - w.y) < 0.0045 ? shade(GOLD, 1.14) : GOLD), { shine: 0.74 });
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    if (Math.sin(a) > 0.85 && Math.abs(Math.cos(a)) < 0.3) continue;
    bead(k, [Math.cos(a) * w.w * 1.12, w.y + 0.002, Math.sin(a) * w.h * 1.14], 0.0032, shade(GOLD, 1.16));
  }
  k.add(dome(oval(0.019, 0.022, 16), 0.007, 0.004, 2), GOLD, { y: w.y + 0.004, z: w.h * 1.1, shine: 0.82 });
  k.add(shape.rock(0.014, 2), AQUA, { y: w.y + 0.004, z: w.h * 1.15, s: [0.95, 1.18, 0.6], shine: 0.85 });
}

function buildCloak(k: Kit, m: Measures, banner: number): void {
  const y = m.shoulder.y + 0.022 * m.unit;
  const end = 0.05;
  const top = 0.105;
  const hem = 0.185;
  const z = m.chest.h * 1.12;
  const back = 0.145;
  const long = y - end;
  const folds = 13;
  const cols = folds * 4;
  const ease = (v: number): number => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };
  const at = (a: number, t: number, fold: number): V3 => {
    const w = top * (0.94 + 0.06 * Math.min(1, t * 8)) + (hem - top) * t ** 1.3;
    const behind = z + back * t ** 1.5 + 0.011 * Math.sin(Math.PI * Math.min(1, t * 2.2));
    return [a * w, y - t * long - Math.abs(a) ** 3 * 0.014 * (1 - t) + a * a * t ** 4 * 0.022, -behind + a * a * (0.04 + 0.03 * t) + fold];
  };
  const deep = (a: number, t: number): number => -Math.cos(a * Math.PI * folds) * 0.016 * ease((t - 0.08) / 0.55);
  const across = (i: number): number => (i / cols) * 2 - 1;
  const down = [0, 0.05, 0.12, 0.21, 0.31, 0.42, 0.54, 0.66, 0.77, 0.87, 0.925, 0.96, 1];
  const rows = down.map((t) => Array.from({ length: cols + 1 }, (_, i) => at(across(i), t, deep(across(i), t))));

  k.part("x1", [0, y, -z], () => k.soft((_x, py) => (y - py) / long, () => {
    k.add(sheet(rows, 0), byCell(cols, (j, i) => (j >= down.length - 2 || i === 0 || i === cols - 1 ? GOLD : j === down.length - 3 ? shade(banner, 0.8) : banner)));
    k.add(sheet([1, 0.77, 0.54, 0.21, 0].map((t) => Array.from({ length: 10 }, (_, i) => at(i / 4.5 - 1, t, 0.016 * ease((t - 0.08) / 0.55) + 0.007))), 0), 0xe6c98a);

    // Layered bevelled Sun Crest on the mantle back.
    const down0 = 0.5;
    const size = 0.066;
    const reach = (size * 1.15) / long;
    const [p, q] = [down0 - reach, down0 + reach].map((t) => at(0, t, deep(0, t))) as [V3, V3];
    k.group({ x: p[0], y: (p[1] + q[1]) / 2, z: (p[2] + q[2]) / 2 - 0.006, ry: Math.PI }, () =>
      k.group({ rx: Math.atan2(p[2] - q[2], p[1] - q[1]) * -1, s: size }, () => {
        for (const o of CREST.sun) k.add(plate(o, 0.14, 0.03), GOLD, { shine: 0.78 });
        k.add(shape.ball(0.28, 12), shade(GOLD, 1.18), { z: 0.08, shine: 0.88 });
        k.add(shape.gem(0.16), LIGHT, { z: 0.28, glow: true });
      }));
  }));
}

function buildChestGear(k: Kit, f: Fit): void {
  const { m, banner } = f;
  buildCloak(k, m, banner);

  // Pleated shoulder cape in owner's colour with crisp gold trim.
  const z = (m.shoulder.z ?? 0) * 0.9;
  const rings: [number, number][] = [[1.4, -0.044], [1.395, -0.035], [1.38, -0.025], [1.34, -0.012], [1.24, 0.004], [1.08, 0.016], [0.9, 0.026], [0.66, 0.036], [0.42, 0.044]];
  const capeSides = 36;
  const cape = sweep(rings.map(([w, y]): Ring => ({ at: [0, m.shoulder.y + y * m.unit, z], w: m.shoulder.x * w, h: Math.max(m.chest.h * 1.45 * w * 0.85, 0.02) })), { sides: capeSides, ends: ["open", "open"], square: 2.15 });
  const cp = cape.getAttribute("position");
  for (let i = 0; i < cp.count; i++) {
    const [x, y, cz] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
    const a = Math.atan2(cz, x);
    const f0 = 1 + Math.cos(a * 18) * 0.022 * Math.max(0, (m.shoulder.y + 0.02 - y) / 0.07);
    cp.setXYZ(i, x * f0, y, cz * f0);
  }
  cape.computeVertexNormals();
  k.add(cape, byCell(capeSides, (j) => (j === 0 || j === rings.length - 2 ? GOLD : banner)));

  // Ornate sun clasp brooch at collarbone with glowing jewel & fine gold shoulder chain.
  k.add(dome(oval(0.018, 0.018, 16), 0.009, 0.004, 2), GOLD, { y: m.shoulder.y - 0.006, z: m.chest.h * 1.34, shine: 0.85 });
  k.add(shape.gem(0.0075), LIGHT, { y: m.shoulder.y - 0.006, z: m.chest.h * 1.42, glow: true });
}

function buildGownHalf(k: Kit, f: Fit, side: 1 | -1): void {
  const { waist } = f.m;
  const top = waist.y;
  const low = 0.012;
  const long = top - low;
  const [wide, deep, train] = [2.15, 2.15, 0.068];
  const turns = 45;
  const point = (t: number, a: number, fold: number): V3 => {
    const g = t ** 0.7;
    const r = 1 + fold * 0.048 * t;
    const behind = Math.max(0, -Math.cos(a)) ** 1.5 * train * t ** 2.2;
    return [side * Math.sin(a) ** 0.94 * waist.w * (0.99 + (wide - 0.99) * g) * r, top - t * long, Math.cos(a) * waist.h * (0.99 + (deep - 0.99) * g) * r - behind];
  };
  k.soft((x, y) => Math.min(1, Math.abs(x) / (waist.w * 0.8)) * Math.min(1, Math.max(0, (top - y) / long)) * 0.85, () => {
    const ts = [1, 0.965, 0.93, 0.88, 0.84, 0.74, 0.62, 0.48, 0.34, 0.2, 0.08, 0];
    const rows = ts.map((t) =>
      Array.from({ length: turns }, (_, i): V3 => {
        const u = i / (turns - 1);
        return point(t, u * Math.PI, -Math.sin(u * Math.PI * 6));
      }));
    k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0), byCell(turns - 1, (j) => (j <= 1 || j === 3 ? GOLD : WHITE)), { thin: 0.22 });
  });

  if (side < 0) return;
  // Embroidered front stole/panel in owner's banner colour with crisp gold borders & embossed sun medallions.
  k.soft(() => 0, () => {
    const cols = [-1, -0.78, -0.4, 0, 0.4, 0.78, 1];
    const ts = [1.005, 0.95, 0.88, 0.74, 0.56, 0.38, 0.2, 0];
    const rows = ts.map((t): V3[] => cols.map((s) => [
      s * 0.03 * f.m.unit * (0.8 + t * 0.4),
      top - t * long - (t === 1.005 ? (1 - Math.abs(s)) * 0.014 : 0),
      point(t, 0, 0)[2] + 0.008 - Math.abs(s) * 0.004,
    ]));
    k.add(sheet(rows, 0.003), byCell(cols.length - 1, (j, i) => (j === 0 || i === 0 || i === cols.length - 2 ? GOLD : f.banner)));
    // Embroidered gold sun diamonds down the stole.
    for (const t of [0.35, 0.62, 0.84]) {
      const z0 = point(t, 0, 0)[2] + 0.012;
      k.add(plate([[0, -0.014], [0.011, 0], [0, 0.014], [-0.011, 0]], 0.003, 0.001), GOLD, { y: top - t * long, z: z0, rx: -0.25, shine: 0.8 });
    }
  });
}

function buildFoot(k: Kit, _m: Measures, [x, y, z]: V3): void {
  k.add(sweep([
    { at: [x, y - 0.03, z - 0.02], w: 0.022, h: 0.018 },
    { at: [x, y - 0.03, z + 0.03], w: 0.028, h: 0.018 },
    { at: [x * 1.05, y - 0.036, z + 0.075], w: 0.012, h: 0.011 },
  ], { sides: 12, ends: [0.006, 0.008] }), GOLD, { shine: 0.5 });
}

function buildArm(k: Kit, m: Measures, side: 1 | -1, target: V3, hint: V3, hold: (hand: V3) => void): void {
  const shoulder: V3 = [side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0];
  const { mid, end } = elbow(shoulder, target, m.upper, m.fore, hint);
  const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / m.upper + (end[i]! - mid[i]!) / m.fore);
  const size = Math.hypot(...way) || 1;
  const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * m.arm);
  const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * m.arm });
  const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * m.arm });

  k.part(side > 0 ? "armL" : "armR", shoulder, () => {
    k.part(side > 0 ? "foreL" : "foreR", mid, () => {
      // Silky pleated bell sleeve with crisp gold cuff band & fitted inner cuff.
      k.soft(bent, () => {
        const sleeveSides = 30;
        const sleeveRings = smooth([
          up(-0.16, 0.029), up(0.2, 0.0385), up(0.86, 0.031),
          down(0.14, 0.034), down(0.55, 0.045), down(0.8, 0.051), down(0.89, 0.056),
        ], 14);
        const sleeve = sweep(sleeveRings, { sides: sleeveSides, ends: [0.014 * m.arm, -0.028 * m.arm] });
        const sp = sleeve.getAttribute("position");
        for (let i = 0; i < sp.count; i++) {
          const [px, py, pz] = [sp.getX(i), sp.getY(i), sp.getZ(i)];
          const t = ((px - mid[0]) * (end[0] - mid[0]) + (py - mid[1]) * (end[1] - mid[1]) + (pz - mid[2]) * (end[2] - mid[2])) / (m.fore * m.fore);
          if (t > 0.25) {
            const a = Math.atan2(pz - end[2], px - end[0]);
            const fl = 1 + Math.cos(a * 12) * 0.048 * Math.min(1, (t - 0.25) / 0.6);
            sp.setXYZ(i, mid[0] + (px - mid[0]) * fl, py, mid[2] + (pz - mid[2]) * fl);
          }
        }
        sleeve.computeVertexNormals();
        k.add(sleeve, byCell(sleeveSides, (j) => (j >= 11 && j <= 13 ? GOLD : WHITE)), { thin: 0.22 });
        // Fitted inner wrist cuff inside the wide bell sleeve.
        k.add(sweep([down(0.55, 0.025), down(0.88, 0.022)], { sides: 14, ends: ["open", "open"] }), (_x, y) => (y < lerp(mid, end, 0.8)[1] ? GOLD : shade(WHITE, 0.92)), { thin: 0.2 });
      });

      if (side < 0) {
        const wrist = Math.atan2(mid[2] - end[2], mid[0] - end[0]);
        k.group({ x: end[0], y: end[1], z: end[2], s: 0.026 * m.unit }, () => {
          k.add(new SphereGeometry(0.84, 12, 8), SKIN, { x: Math.cos(wrist) * 0.24, z: Math.sin(wrist) * 0.24 });
          const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void =>
            void k.add(sweep([0, 0.35, 0.7, 1].map((t): Ring => {
              const e = wrist + a + (b - a) * t;
              return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.2) };
            }), { sides: 8, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(SKIN, 1.02));
          [-0.62, -0.21, 0.21, 0.62].forEach((y, i) => finger(y, 0.7, 3.85 - Math.abs(i - 1.5) * 0.14, 0.82, 0.2));
          finger(0.54, -0.45, -1.95, 0.86, 0.2, 0.12);
        });
      } else {
        const dir: V3 = [(end[0] - mid[0]) * 4, 0.75, 0.45];
        const size = 0.02 * m.unit;
        k.add(new SphereGeometry(size * 0.95, 12, 8), SKIN, { x: end[0], y: end[1], z: end[2], s: [1, 0.8, 1] });
        for (let i = 0; i < 5; i++) {
          const a = i === 4 ? -1.25 : (i - 1.5) * 0.32;
          const long = size * (i === 4 ? 1.5 : 2.1 - Math.abs(i - 1.5) * 0.2);
          const fdir: V3 = [dir[0] * Math.cos(a) + dir[2] * Math.sin(a), dir[1], dir[2] * Math.cos(a) - dir[0] * Math.sin(a)];
          const p = (t: number, up0: number): V3 => [end[0] + fdir[0] * long * t, end[1] + fdir[1] * long * t + up0 * size, end[2] + fdir[2] * long * t];
          k.add(sweep(smooth([{ at: p(0.3, 0), w: size * 0.26 }, { at: p(0.68, 0.24), w: size * 0.23 }, { at: p(1.02, 0.05), w: size * 0.15 }], 7), { sides: 9, ends: ["open", size * 0.1] }), SKIN);
        }
      }

      hold(end);
    });
  });
}

function buildWeapon(k: Kit, f: Fit): void {
  const foot = -f.handR[1] / f.m.unit + 0.012;
  const shaft = sweep([
    { at: [0, foot - 0.012, 0], w: 0.008 },
    { at: [0, foot, 0], w: 0.012 },
    { at: [0, 0.2, 0], w: 0.0115 },
    { at: [0, 0.44, 0], w: 0.0105 },
  ], { sides: 24, ends: [0.004, "open"] });
  const sp = shaft.getAttribute("position");
  for (let i = 0; i < sp.count; i++) {
    const [px, py, pz] = [sp.getX(i), sp.getY(i), sp.getZ(i)];
    const a = Math.atan2(pz, px) + py * 10;
    const fl = 1 + Math.cos(a * 6) * 0.045;
    sp.setXYZ(i, px * fl, py, pz * fl);
  }
  shaft.computeVertexNormals();
  k.add(shaft, 0xf0e2c0, { shine: 0.2 });

  for (const y of [foot + 0.01, -0.045, 0.05, 0.15, 0.25, 0.35]) {
    k.add(lathe([[0.013, y - 0.01], [0.0185, y - 0.003], [0.0185, y + 0.003], [0.013, y + 0.01]], 20, { ends: ["open", "open"] }), GOLD, { shine: 0.85 });
  }
  k.group({ y: 0.44 }, () => {
    k.add(lathe([[0.0115, -0.032], [0.025, -0.006], [0.024, 0.004], [0.012, 0.012]], 20), GOLD, { shine: 0.85 });
    both((s) => {
      k.add(sweep(smooth(Array.from({ length: 12 }, (_, i) => {
        const a = -Math.PI / 2 + s * i * 0.242;
        return { at: [Math.cos(a) * 0.07, 0.078 + Math.sin(a) * 0.07, 0] as V3, w: 0.017 - i * 0.0014, h: 0.0125 - i * 0.0009 };
      }), 20), { sides: 14, ends: ["open", 0.004], side: [0, 0, 1] }), GOLD, { shine: 0.88 });
      bead(k, [s * 0.028, 0.014, 0], 0.006, GOLD);
    });
    for (let i = -3; i <= 3; i++) {
      const long = i === 0 ? 0.14 : i % 2 === 0 ? 0.112 : 0.095;
      k.group({ y: 0.078, rz: i * 0.45 }, () =>
        k.add(plate([[-0.007, 0.068], [0.007, 0.068], [0, long]], 0.008, 0.002), GOLD, { shine: 0.88 }));
    }
    k.part("spark", [0, 0.078, 0], () => {
      k.add(shape.rock(0.033, 2), LIGHT, { y: 0.078, glow: true });
      const hoop = (r: number, thick: number, n: number): ReturnType<typeof sweep> =>
        sweep(Array.from({ length: n + 1 }, (_, i) => ({ at: [Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r, 0] as V3, w: thick })), { sides: 10, ends: ["open", "open"], side: [0, 0, 1] });
      k.add(hoop(0.046, 0.003, 32), 0xffe08a, { y: 0.078, glow: true });
      k.add(hoop(0.04, 0.0022, 28), 0xfff4c0, { y: 0.078, ry: 0.7, rx: 0.4, glow: true });
    });
  });
}

function buildSeraphina(k: Kit, banner: number): void {
  const { m } = WOMAN;
  const dress: Dress = { tunic: WHITE, sleeve: WHITE, cuff: WHITE, ...WOMAN.cloth };
  const reach = m.upper + m.fore;
  const twist = KIT.stance.twist ?? 0;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, KIT.stance.handR), L: target(1, KIT.stance.handL) };
  const hintL = turned(KIT.stance.elbowL, -twist);
  const hintR = turned(KIT.stance.elbowR, -twist);
  const left = elbow([m.shoulder.x, m.shoulder.y, 0], hands.L, m.upper, m.fore, hintL);
  const seen = (from: V3, to: V3): V3 => turned([(to[0] - from[0]) / m.unit, (to[1] - from[1]) / m.unit, (to[2] - from[2]) / m.unit], twist);
  const fit: Fit = { m, banner, handR: hands.R, handL: hands.L, dress, skin: SKIN, foreL: seen(left.end, left.mid), shaft: seen(hands.R, hands.L), trunk: -twist * 0.3, twoHands: false };
  const held = (hand: V3): { x: number; y: number; z: number; ry: number; s: number } => ({ x: hand[0], y: hand[1], z: hand[2], ry: -twist, s: m.unit });

  both((side) => {
    const hip: V3 = [side * m.hip.x, m.hip.y, 0];
    const forward = side > 0 ? KIT.stance.feet.left : KIT.stance.feet.right;
    const { mid, end } = elbow(hip, [side * m.hip.x * 1.35, m.hip.y - (m.thigh + m.shin) * 0.985, forward], m.thigh, m.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      buildGownHalf(k, fit, side);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, m, end));
    });
  });

  k.part("chest", [0, m.waist.y, 0], () => {
    k.soft((_x, y) => (y - m.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, m)));
    k.group({ ry: twist }, () => {
      buildChestGear(k, fit);
      k.group({ ry: -twist }, () => k.part("head", [0, m.head.y - m.head.r * 1.1, m.head.z * 0.5], () => buildHead(k, m)));
      buildArm(k, m, -1, hands.R, hintR, (hand) => k.part("weapon", hand, () => k.group(held(hand), () => buildWeapon(k, fit))));
      buildArm(k, m, 1, hands.L, hintL, () => {});
    });
  });
}

export const seraphina: Finished = {
  gait: GAIT,
  build: (k, banner) => buildSeraphina(k, banner),
};
