// Very-high-detail Godfrey, the paladin: winged open silver helm with gold brow crest, bordered
// cheek plates and curling fair hair; bright fluted plate cuirass with proud sun-and-cross emblem,
// 4-lame pauldrons, articulated gauntlets/cuisses/greaves/sabatons, straps & flush rivets; broad
// 7-fold royal white cloak with banner band and sun crest; and broad holy sword with glowing light
// core and sculpted crossguard.
import { SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { dome, elbow, lathe, oval, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead } from "../body";
import type { Finished } from "../finished";
import { byCell, CREST, gaze, visage } from "../hero-form";
import { HALF, hoop, lock } from "../heroes-17";
import { GAIT, KIT, PALADIN } from "../godfrey";
import { both, DARK_LEATHER, type Dress, type Fit, GOLD, type Measures, shade, STEEL } from "../soldier";

const SKIN = 0xeab892;
const HAIR = 0xd9a441;
const BRIGHT = 0xc9d4e0;
const WHITE = 0xfaf7ee;
const LEGS = 0x8b97a6;
const BELT = 0x8a5a34;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];
const alongT = (a: V3, b: V3, x: number, y: number, z: number): number => {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  return ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz || 1);
};
const mailLinks = (colour: number, cell = 0.0048, round = 22): Paint => (x, y, z) =>
  shade(colour, (Math.floor(y / cell) + Math.floor((Math.atan2(z, x) / (Math.PI * 2) + 1) * round)) % 2 ? 0.91 : 1.05);

function rivet(k: Kit, at: V3, r = 0.0038, colour = GOLD, shine = 0.85): void {
  k.add(new SphereGeometry(r, 12, 8), colour, { x: at[0], y: at[1], z: at[2], shine });
}

function strapWithBuckle(k: Kit, a: V3, b: V3, w = 0.007, buckleAt = 0.5): void {
  const m = lerp(a, b, buckleAt);
  k.add(sweep(smooth([
    { at: a, w, h: 0.003 },
    { at: m, w, h: 0.0035 },
    { at: b, w, h: 0.003 },
  ], 6), { sides: 14, ends: ["open", "open"], side: [0, 1, 0] }), DARK_LEATHER);
  k.add(shape.box(w * 1.4, w * 1.4, 0.006), GOLD, { x: m[0], y: m[1], z: m[2], shine: 0.82 });
}

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    visage(k, SKIN, 1.12);
    k.add(sweep(smooth([
      { at: [0, -0.135, -0.01], w: 0.04, h: 0.038 },
      { at: [0, -0.09, -0.006], w: 0.036, h: 0.035 },
      { at: [0, -0.05, -0.004], w: 0.034, h: 0.033 },
    ], 14), { sides: 32, ends: ["open", "open"] }), shade(SKIN, 0.88));

    k.add(sweep(smooth([
      { at: [0, 0.018, 0.06], w: 0.006, h: 0.007 },
      { at: [0, -0.012, 0.078], w: 0.0095, h: 0.011 },
      { at: [0, -0.026, 0.066], w: 0.012, h: 0.008 },
    ], 18), { sides: 24, ends: [0, 0.003] }), shade(SKIN, 0.95));
    k.add(sweep(smooth([-0.017, -0.008, 0, 0.008, 0.017].map((x) => ({
      at: [x, -0.0465, 0.056 - x * x * 14] as V3,
      w: Math.abs(x) > 0.013 ? 0.0018 : 0.0036,
    })), 12), { sides: 16, ends: [0.001, 0.001], side: [0, 1, 0] }), 0x9c5f49);

    both((s) => {
      gaze(k, s, [0.0275, 0.001, 0.0595], 0.0128, 0x2f5f9a, { tall: 1.02 });
      k.add(sweep(smooth([
        { at: [s * 0.01, 0.022, 0.0665], w: 0.0048 },
        { at: [s * 0.028, 0.0285, 0.0635], w: 0.006 },
        { at: [s * 0.047, 0.022, 0.05], w: 0.0028 },
      ], 16), { sides: 18, ends: [0.002, 0.002], side: [0, 1, 0] }), shade(HAIR, 0.8));
    });

    // Fair curling golden locks peeking from under the helm at sides & nape.
    both((s) => {
      for (let i = 0; i < 4; i++) {
        lock(k, smooth([
          { at: [s * (0.065 - i * 0.01), 0.012, -0.008 - i * 0.018], w: 0.019 },
          { at: [s * (0.075 - i * 0.01), -0.048, -0.013 - i * 0.02], w: 0.021 },
          { at: [s * (0.076 - i * 0.012), -0.08, -0.018 - i * 0.02], w: 0.018 },
          { at: [s * (0.094 - i * 0.015), -0.09, -0.028 - i * 0.02], w: 0.007 },
        ], 24).map((r) => r.at), 0.02, i % 2 ? HAIR : shade(HAIR, 1.12), { sides: 20 });
      }
    });
    k.add(sweep(smooth([
      { at: [0, -0.1, -0.052], w: 0.05, h: 0.024 },
      { at: [0, -0.04, -0.038], w: 0.062, h: 0.038 },
      { at: [0, 0.01, -0.024], w: 0.068, h: 0.05 },
    ], 18), { sides: 34, ends: [0.01, "open"] }), HAIR);

    // High-resolution open helm with rolled gold brow band, rivets & crest arch.
    k.add(lathe(smooth([
      { at: [0, 0.02, 0], w: 0.075 },
      { at: [0, 0.042, 0], w: 0.078 },
      { at: [0, 0.076, 0], w: 0.068 },
      { at: [0, 0.102, 0], w: 0.043 },
      { at: [0, 0.114, 0], w: 0.014 },
    ], 36).map((r) => [r.w, r.at[1]] as const), 84, { ends: ["open", 0.003] }), BRIGHT, { z: -0.004, shine: 0.96 });
    k.add(lathe([[0.076, 0.016], [0.083, 0.023], [0.083, 0.035], [0.076, 0.042]], 84, { ends: ["open", "open"] }), GOLD, { z: -0.004, shine: 0.85 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      rivet(k, [Math.cos(a) * 0.084, 0.029, Math.sin(a) * 0.084 - 0.004], 0.0034, shade(GOLD, 1.15));
    }
    k.add(plate([[0, 0.004], [0.018, 0.03], [0.009, 0.064], [0, 0.08], [-0.009, 0.064], [-0.018, 0.03]], 0.01, 0.0032), GOLD, { z: 0.079, rx: -0.18, shine: 0.88 });
    k.add(sweep(smooth([0.35, 0.85, 1.4, 2.0, 2.6, 3.05].map((a) => ({
      at: [0, 0.03 + Math.sin(a) * 0.087, -0.004 + Math.cos(a) * 0.082] as V3,
      w: 0.0075, h: 0.0115,
    })), 34), { sides: 22, ends: [0.002, 0.002] }), GOLD, { shine: 0.85 });

    // Sculpted cheek guards with gold front edge trim & rivets + twin feathered helm wings.
    both((s) => {
      const cheekBase: readonly [V3, V3, V3][] = [
        [[s * 0.074, 0.022, 0.034], [s * 0.081, 0.022, 0.002], [s * 0.078, 0.022, -0.03]],
        [[s * 0.066, -0.028, 0.044], [s * 0.076, -0.028, 0.008], [s * 0.074, -0.022, -0.02]],
        [[s * 0.047, -0.07, 0.044], [s * 0.057, -0.064, 0.022], [s * 0.064, -0.044, 0]],
      ];
      const cheekRows = [0, 0.25, 0.5, 0.75, 1].map((t) => {
        const seg = t < 0.5 ? 0 : 1;
        const u = t < 0.5 ? t * 2 : (t - 0.5) * 2;
        const rA = cheekBase[seg]!;
        const rB = cheekBase[seg + 1]!;
        return [0, 0.25, 0.5, 0.75, 1].map((v): V3 => {
          const cSeg = v < 0.5 ? 0 : 1;
          const cv = v < 0.5 ? v * 2 : (v - 0.5) * 2;
          const p0 = lerp(rA[cSeg]!, rA[cSeg + 1]!, cv);
          const p1 = lerp(rB[cSeg]!, rB[cSeg + 1]!, cv);
          return lerp(p0, p1, u);
        });
      });
      k.add(sheet(cheekRows, 0.006), BRIGHT, { shine: 0.92 });
      k.add(sweep(smooth([
        { at: [s * 0.074, 0.022, 0.034], w: 0.0045 },
        { at: [s * 0.066, -0.028, 0.044], w: 0.0045 },
        { at: [s * 0.047, -0.07, 0.044], w: 0.004 },
      ], 14), { sides: 14, ends: [0.002, 0.002] }), GOLD, { shine: 0.85 });
      rivet(k, [s * 0.072, -0.018, 0.022], 0.0036, GOLD);

      for (let i = 0; i < 5; i++) {
        k.group({ x: s * 0.083, y: 0.028, z: 0.004, rx: -0.34 - i * 0.3, rz: -s * (0.26 - i * 0.02) }, () => {
          k.add(sweep(smooth([
            { at: [0, 0, 0], w: 0.006, h: 0.012 },
            { at: [0, 0.068 - i * 0.007, 0], w: 0.0072, h: 0.021 },
            { at: [0, 0.144 - i * 0.018, -0.008], w: 0.002, h: 0.003 },
          ], 20), { sides: 24, ends: [0.002, 0.002] }), WHITE, { thin: 0.28 });
        });
      }
      k.add(lathe([[0.021, 0], [0.017, 0.007], [0.006, 0.013]], 34, { ends: ["open", 0.002] }), GOLD, { x: s * 0.08, y: 0.028, z: 0.006, rz: -s * HALF, shine: 0.88 });
    });
  });
}

function buildTrunk(k: Kit, m: Measures): void {
  const { waist: w, chest: c, shoulder: s, unit: u } = m;
  // Three lapped silver faulds with gold lower edge & flush rivets.
  for (let i = 2; i >= 0; i--) {
    const [top, low] = [w.y + 0.004 - i * 0.026 * u, w.y - 0.034 * u - i * 0.026 * u];
    const grow = (t: number): number => 1 + 0.32 * ((i + t) / 3);
    k.add(sweep(smooth([
      { at: [0, low, 0], w: w.w * grow(1.05), h: w.h * grow(1.15) },
      { at: [0, low + 0.007 * u, 0], w: w.w * grow(1), h: w.h * grow(1.1) },
      { at: [0, top, 0], w: w.w * grow(0.1), h: w.h * grow(0.1) },
    ], 8), { sides: 58, ends: ["open", "open"], square: 2.3 }), (_x, y) => (i === 2 && y < low + 0.0065 * u ? GOLD : i % 2 ? shade(BRIGHT, 0.9) : BRIGHT), { shine: 0.92, crisp: true });
    const gr = grow(0.7);
    both((side) => rivet(k, [side * w.w * gr * 0.86, low + 0.012 * u, w.h * gr * 0.56], 0.0034, GOLD));
  }

  // Contoured fluted silver cuirass with strong medial ridge.
  const cuirass = sweep(smooth([
    { at: [0, w.y - 0.004, 0], w: w.w * 1.02, h: w.h * 1.04 },
    { at: [0, w.y + (c.y - w.y) * 0.45, 0.003 * u], w: w.w * 0.45 + c.w * 0.58, h: w.h * 0.45 + c.h * 0.72 },
    { at: [0, c.y + 0.008 * u, 0.006 * u], w: c.w * 1.05, h: c.h * 1.16 },
    { at: [0, s.y - 0.002, 0.003 * u], w: c.w * 1.0, h: c.h * 1.02 },
    { at: [0, s.y + 0.034 * u, 0.002 * u], w: 0.052 * u, h: 0.049 * u },
  ], 54), { sides: 88, ends: ["open", 0], square: 2.35 });
  const cp = cuirass.getAttribute("position");
  for (let i = 0; i < cp.count; i++) {
    const [x, y, z] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
    if (z > 0.02 && y > w.y + 0.02 * u && Math.abs(x) < c.w * 0.28) {
      cp.setZ(i, z + (1 - Math.abs(x) / (c.w * 0.28)) * 0.007);
    }
  }
  cuirass.computeVertexNormals();
  k.add(cuirass, (x, y, z) => (z > 0 && Math.abs(x) < c.w * 0.25 && y > w.y + 0.02 * u ? shade(BRIGHT, 1.06) : BRIGHT), { shine: 0.94 });

  // Gold gorget with rivets.
  k.add(sweep(smooth([
    { at: [0, s.y + 0.018 * u, 0.002 * u], w: 0.066 * u, h: 0.06 * u },
    { at: [0, s.y + 0.032 * u, 0.002 * u], w: 0.062 * u, h: 0.057 * u },
    { at: [0, s.y + 0.046 * u, 0.002 * u], w: 0.05 * u, h: 0.047 * u },
  ], 10), { sides: 56, ends: ["open", 0] }), GOLD, { shine: 0.85 });

  // Bevelled leather belt with proud gold buckle & rivets.
  k.add(lathe([[0.97, -0.014 * u], [1.06, -0.007 * u], [1.06, 0.007 * u], [0.97, 0.014 * u]], 60, { square: 2.3, ends: ["open", "open"] }), BELT, { y: w.y, s: [w.w * 1.05, 1, w.h * 1.08] });
  for (let i = 0; i < 18; i++) {
    const a = ((i + 0.5) / 18) * Math.PI * 2;
    const [cx, cz] = [Math.cos(a) * w.w * 1.11, Math.sin(a) * w.h * 1.14];
    if (cz > w.h * 0.85 && Math.abs(cx) < 0.035) continue;
    rivet(k, [cx, w.y, cz], 0.0038, GOLD);
  }
  const bz = w.h * 1.16;
  for (const [bw, bh, bx, by] of [[0.038, 0.006, 0, 0.015], [0.038, 0.006, 0, -0.015], [0.006, 0.032, 0.016, 0], [0.006, 0.032, -0.016, 0]] as const) {
    k.add(shape.box(bw, bh, 0.008), GOLD, { x: bx, y: w.y + by, z: bz, shine: 0.85 });
  }
}

function pauldron(k: Kit, { m }: Fit, s: 1 | -1): void {
  k.group({ x: s * m.shoulder.x * 1.03, y: m.shoulder.y + 0.008 * m.unit, z: m.shoulder.z ?? 0, rz: -s * 0.42, s: m.unit * 1.05 }, () => {
    for (let i = 3; i >= 0; i--) {
      const [y, r] = [-i * 0.016, 0.056 - i * 0.0035];
      k.add(sweep(smooth([
        { at: [s * i * 0.004, y - 0.024, 0], w: r, h: r * 1.05 },
        { at: [s * i * 0.004, y - 0.018, 0], w: r, h: r * 1.05 },
        { at: [s * i * 0.004, y + 0.004, 0], w: r * 0.9, h: r * 0.95 },
        { at: [s * i * 0.004, y + 0.024, 0], w: r * 0.5, h: r * 0.52 },
      ], 28), { sides: 68, ends: ["open", 0.008] }), (_x, h) => (i === 0 && h < y - 0.0185 ? GOLD : i % 2 ? shade(BRIGHT, 0.88) : BRIGHT), { shine: 0.94, crisp: true });
      for (const a of [-0.6, 0, 0.6]) rivet(k, [s * i * 0.004 + Math.cos(a) * s * r * 0.95, y - 0.012, Math.sin(a) * r * 0.99], 0.003, GOLD);
    }
  });
}

function buildCloak(k: Kit, m: Measures, banner: number): void {
  const y = m.shoulder.y + 0.022 * m.unit;
  const end = 0.035;
  const top = m.shoulder.x * 1.12;
  const hem = 0.27;
  const z = m.chest.h * 1.12;
  const back = 0.14;
  const long = y - end;
  // Broad silky 7-fold royal cloak (210 columns x 40 rows).
  const folds = 7;
  const cols = folds * 30;
  const ease = (v: number): number => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };
  const at = (a: number, t: number, fold: number): V3 => {
    const w = top * (0.94 + 0.06 * Math.min(1, t * 8)) + (hem - top) * t ** 1.3;
    const behind = z + back * t ** 1.6 + 0.011 * Math.sin(Math.PI * Math.min(1, t * 2.2));
    return [a * w, y - t * long - Math.abs(a) ** 3 * 0.014 * (1 - t) + a * a * t ** 4 * 0.022, -behind + a * a * (0.05 + 0.03 * t) + fold];
  };
  const deep = (a: number, t: number): number => -Math.cos(a * Math.PI * folds) * 0.019 * ease((t - 0.08) / 0.55);
  const across = (i: number): number => (i / cols) * 2 - 1;
  const down = Array.from({ length: 40 }, (_, i) => i / 39);
  const rows = down.map((t) => Array.from({ length: cols + 1 }, (_, i) => at(across(i), t, deep(across(i), t))));

  k.part("x1", [0, y, -z], () => k.soft((_x, py) => (y - py) / long, () => {
    k.add(sheet(rows, 0), byCell(cols, (j, i) => {
      const t = (down[j]! + down[j + 1]!) / 2;
      const a = Math.abs(across(i + 0.5));
      return t > 0.94 || a > 0.92 ? GOLD : t > 0.7 ? banner : WHITE;
    }), { thin: 0.18 });
    k.add(sheet(Array.from({ length: 16 }, (_, i) => 1 - i / 15).map((t) => Array.from({ length: 30 }, (_, i) => at((i / 14.5) - 1, t, 0.019 * ease((t - 0.08) / 0.55) + 0.007))), 0), banner);

    // Sculpted Sun Crest on the back of the white cloak.
    const down0 = 0.4;
    const size = 0.062;
    const reach = (size * 1.15) / long;
    const [p, q] = [down0 - reach, down0 + reach].map((t) => at(0, t, deep(0, t))) as [V3, V3];
    k.group({ x: p[0], y: (p[1] + q[1]) / 2, z: (p[2] + q[2]) / 2 - 0.006, ry: Math.PI }, () =>
      k.group({ rx: Math.atan2(p[2] - q[2], p[1] - q[1]) * -1, s: size }, () => {
        for (const o of CREST.sun) k.add(plate(o, 0.14, 0.03), GOLD, { shine: 0.78 });
        k.add(shape.ball(0.26, 26), shade(GOLD, 1.18), { z: 0.08, shine: 0.88 });
      }));
  }));
}

function buildChestGear(k: Kit, f: Fit): void {
  const { m, banner } = f;
  both((s) => pauldron(k, f, s));
  // Proud bevelled gold Sun-and-Cross emblem sitting cleanly in front of the cuirass ridge.
  k.group({ y: m.chest.y + 0.012, z: m.chest.h * 1.32, s: 1.2 }, () => {
    k.add(plate([[-0.008, -0.045], [0.008, -0.045], [0.006, -0.006], [0.03, -0.008], [0.03, 0.008], [0.006, 0.006], [0.008, 0.032], [-0.008, 0.032], [-0.006, 0.006], [-0.03, 0.008], [-0.03, -0.008], [-0.006, -0.006]], 0.009, 0.0025), GOLD, { shine: 0.88 });
    k.add(hoop(0.018, 0.0036, 44), GOLD, { z: 0.001, shine: 0.88 });
    k.add(shape.gem(0.007), 0xd8f0ff, { z: 0.006, glow: true });
  });

  // Tabard in owner's banner colour with crisp gold border, starting cleanly below belt buckle.
  const y0 = m.waist.y - 0.014 * m.unit;
  const cols = Array.from({ length: 13 }, (_, c) => (c / 12) * 2 - 1);
  const ts = Array.from({ length: 14 }, (_, r) => 1 - r / 13);
  const tabRows = ts.map((t, j): V3[] => cols.map((a) => [
    a * 0.054 * (0.85 + t * 0.3),
    y0 - t * 0.145 + (j === 0 ? Math.abs(a) * 0.03 : 0),
    m.waist.h * (1.1 + 0.25 * Math.sqrt(t)) + 0.012 - Math.abs(a) * 0.008,
  ]));
  k.add(sheet(tabRows, 0.0055), byCell(cols.length - 1, (j, i) => (j <= 1 || i === 0 || i === cols.length - 2 ? GOLD : banner)));

  buildCloak(k, m, banner);

  // Rolled white cloak collar across shoulders + ornate sun brooches.
  k.add(sweep(smooth([[-0.13, 0.026, -0.03], [-0.09, 0.052, -0.066], [0, 0.058, -0.08], [0.09, 0.052, -0.066], [0.13, 0.026, -0.03]].map(([x, y, z]) => ({
    at: [x!, m.shoulder.y + y!, z!] as V3, w: 0.021,
  })), 38), { sides: 36, ends: [0.012, 0.012], side: [0, 1, 0] }), WHITE, { thin: 0.18 });
  both((s) => {
    k.add(dome(oval(0.018, 0.018, 28), 0.009, 0.004, 4), GOLD, { x: s * 0.088, y: m.shoulder.y + 0.022, z: m.chest.h * 0.94, shine: 0.88 });
    rivet(k, [s * 0.088, m.shoulder.y + 0.022, m.chest.h * 1.04], 0.005, 0xd8f0ff, 0.9);
  });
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
      k.soft(bent, () => {
        k.add(sweep(smooth([up(-0.12, 0.031), up(0.5, 0.033), down(0.25, 0.031), down(0.84, 0.025)], 20), { sides: 34, ends: ["open", "open"] }), mailLinks(STEEL), { shine: 0.45 });
      });

      k.add(sweep(smooth([up(0.22, 0.036), up(0.52, 0.037), up(0.82, 0.033)], 18), { sides: 42, ends: ["open", "open"] }), (x, y, z) => (alongT(shoulder, mid, x, y, z) > 0.74 ? GOLD : BRIGHT), { shine: 0.92, crisp: true });

      k.add(new SphereGeometry(0.036 * m.arm, 30, 20), BRIGHT, { x: mid[0], y: mid[1], z: mid[2], shine: 0.94 });
      k.add(dome(oval(0.024 * m.arm, 0.028 * m.arm, 28), 0.013 * m.arm, 0.005, 4), GOLD, { x: mid[0] + side * 0.03 * m.arm, y: mid[1], z: mid[2], ry: side * HALF, shine: 0.85 });

      k.add(sweep(smooth([down(0.18, 0.035), down(0.5, 0.031), down(0.84, 0.026)], 18), { sides: 42, ends: ["open", "open"] }), (x, y, z) => (alongT(mid, end, x, y, z) < 0.25 ? GOLD : BRIGHT), { shine: 0.92, crisp: true });

      const back = (t: number): V3 => lerp(end, mid, t);
      k.add(sweep(smooth([{ at: back(0.68), w: 0.037 * m.arm * 1.08 }, { at: back(0.6), w: 0.036 * m.arm * 1.08 }, { at: back(0.2), w: 0.026 * m.arm }], 12), { sides: 42, ends: [0, "open"] }), BRIGHT, { shine: 0.94 });
      k.add(sweep([{ at: back(0.7), w: 0.0385 * m.arm * 1.08 }, { at: back(0.62), w: 0.0385 * m.arm * 1.08 }], { sides: 42, ends: [0, 0] }), GOLD, { shine: 0.85 });

      // Compact armored gauntlet fist with knuckle guard & articulated fingers.
      const wrist = Math.atan2(mid[2] - end[2], mid[0] - end[0]);
      k.group({ x: end[0], y: end[1], z: end[2], s: 0.029 * m.arm }, () => {
        k.add(new SphereGeometry(0.9, 24, 18), shade(BRIGHT, 0.85), { x: Math.cos(wrist) * 0.22, z: Math.sin(wrist) * 0.22, shine: 0.88 });
        const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void =>
          void k.add(sweep(Array.from({ length: 10 }, (_, idx): Ring => {
            const t = idx / 9;
            const e = wrist + a + (b - a) * t;
            return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.2) * (1 + 0.14 * Math.sin(t * Math.PI * 3)) };
          }), { sides: 18, ends: ["open", w * 0.42], side: [0, 1, 0] }), BRIGHT, { shine: 0.92 });
        [-0.6, -0.2, 0.2, 0.6].forEach((y, i) => finger(y, 0.8, 3.8 - Math.abs(i - 1.5) * 0.14, 0.78, 0.22));
        finger(0.54, -0.45, -1.9, 0.84, 0.22, 0.12);
      });

      hold(end);
    });
  });
}

function buildLeg(k: Kit, m: Measures, side: 1 | -1, forward: number): void {
  const hip: V3 = [side * m.hip.x, m.hip.y, 0];
  const { mid, end } = elbow(hip, [side * m.hip.x * 1.35, m.hip.y - (m.thigh + m.shin) * 0.985, forward], m.thigh, m.shin, [side * 0.15, 0, 1]);
  const thighDir = lerp(hip, mid, 1);
  k.part(side > 0 ? "legL" : "legR", hip, () => {
    k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
    k.add(sweep(smooth([
      { at: lerp(hip, mid, 0.08), w: 0.036 * m.leg },
      { at: lerp(hip, mid, 0.5), w: 0.038 * m.leg },
      { at: lerp(hip, mid, 0.95), w: 0.031 * m.leg },
    ], 16), { sides: 34, ends: [0.01, "open"] }), LEGS);
    k.add(sweep(smooth([
      { at: [side * m.hip.x * 0.85, hip[1] - m.thigh * 0.05, 0.002], w: 0.036 * m.leg },
      { at: [side * m.hip.x * 1.06, hip[1] - m.thigh * 0.45, 0.008 * m.unit], w: 0.041 * m.leg },
      { at: [side * m.hip.x * 1.17, hip[1] - m.thigh * 0.68, 0.011 * m.unit], w: 0.042 * m.leg },
      { at: [side * m.hip.x * 1.2, hip[1] - m.thigh * 0.82, 0.012 * m.unit], w: 0.04 * m.leg },
    ], 22), { sides: 46, ends: ["open", "open"] }), (_x, y) => (y < thighDir[1] + 0.025 ? GOLD : shade(BRIGHT, 0.94)), { shine: 0.9, crisp: true });
    rivet(k, [mid[0] + side * 0.036, mid[1] + 0.035, mid[2] + 0.016], 0.0036, GOLD);

    k.part(side > 0 ? "shinL" : "shinR", mid, () => {
      const [x, y, z] = end;
      const l = m.leg;
      const u = m.unit;
      k.add(sweep(smooth([
        { at: [x, y - 0.012 * u, z], w: 0.027 * l },
        { at: [(x + mid[0]) / 2, (y + mid[1]) / 2, (z + mid[2]) / 2 - 0.004], w: 0.036 * l },
        { at: [mid[0], mid[1] - 0.004, mid[2]], w: 0.034 * l },
      ], 34), { sides: 64, ends: ["open", 0.008] }), BRIGHT, { shine: 0.94 });
      strapWithBuckle(k, [x, y + 0.055, z - 0.036], [x, y + 0.055, z - 0.04], 0.0055);
      strapWithBuckle(k, [x, y + 0.115, z - 0.042], [x, y + 0.115, z - 0.046], 0.0055);

      k.group({ x: mid[0], y: mid[1], z: mid[2] + 0.018 * l, rx: HALF - 0.1, s: l }, () => {
        k.add(lathe([[0.032, -0.004], [0.028, 0.012], [0.012, 0.022]], 36, { ends: ["open", 0.002] }), GOLD, { shine: 0.85 });
      });
      k.add(dome(oval(0.022, 0.026, 28), 0.011, 0.004, 4), BRIGHT, { x: mid[0] + side * 0.034, y: mid[1], z: mid[2] + 0.012, ry: side * HALF, shine: 0.92 });

      k.group({ x, y: y - 0.04 * u, z, ry: Math.sign(x) * 0.24, s: u }, () => {
        const w = l / u;
        for (let i = 0; i < 4; i++) {
          const z0 = 0.008 + i * 0.014;
          const ww = (0.031 - i * 0.0048) * w;
          k.add(sweep(smooth([
            { at: [0, 0.026 - i * 0.003, z0 - 0.005], w: ww, h: 0.02 - i * 0.002 },
            { at: [0, 0.021 - i * 0.003, z0 + 0.011], w: ww * 0.88, h: 0.016 - i * 0.002 },
          ], 8), { sides: 36, ends: ["open", i === 3 ? 0.008 : 0.004], square: 2.3 }), i % 2 ? shade(BRIGHT, 0.9) : BRIGHT, { shine: 0.92 });
        }
        k.add(sweep(smooth([
          { at: [0, 0.024, -0.034], w: 0.023 * w, h: 0.022 },
          { at: [0, 0.028, 0.004], w: 0.031 * w, h: 0.028 },
        ], 10), { sides: 36, ends: [0.008, "open"], square: 2.6 }), shade(BRIGHT, 0.9), { shine: 0.9 });
        k.add(sweep([{ at: [0, 0.0215, 0.032], w: 0.0325 * w, h: 0.0225 }, { at: [0, 0.0205, 0.041], w: 0.032 * w, h: 0.0215 }], { sides: 36, ends: [0, 0], square: 2.6 }), GOLD, { shine: 0.85 });
        k.add(sweep([{ at: [0, 0.018, -0.034], w: 0.0045 }, { at: [0, 0.02, -0.052], w: 0.002 }], { sides: 14 }), GOLD, { shine: 0.85 });
      });
    });
  });
}

function buildWeapon(k: Kit): void {
  k.group({ rx: 0.16, rz: 0.12 }, () => {
    const w = 0.026;
    const edge = (s: number): V3[] => [[s * w, 0.05, 0], [s * w * 0.93, 0.22, 0], [s * w * 0.82, 0.36, 0], [0, 0.44, 0]];
    const core = (s: number, z: number): V3[] => [[s * 0.011, 0.05, z], [s * 0.01, 0.22, z], [s * 0.0085, 0.36, z * 0.9], [0, 0.42, 0]];
    for (const z of [0.0085, -0.0085]) {
      k.add(sheet([edge(-1), core(-1, z)], 0), 0xf2f8ff, { facet: true, shine: 0.96 });
      k.add(sheet([core(1, z), edge(1)], 0), 0xf2f8ff, { facet: true, shine: 0.96 });
      k.add(sheet([core(-1, z * 1.02), core(1, z * 1.02)], 0), (_x, y) => (y > 0.3 ? 0xffffff : 0xcfeaff), { glow: true });
    }
    k.add(sweep(smooth([
      { at: [-0.078, 0.058, 0], w: 0.0135 },
      { at: [-0.05, 0.042, 0], w: 0.0095 },
      { at: [0, 0.04, 0], w: 0.0145 },
      { at: [0.05, 0.042, 0], w: 0.0095 },
      { at: [0.078, 0.058, 0], w: 0.0135 },
    ], 32), { sides: 34, ends: [0.006, 0.006], side: [0, 1, 0] }), GOLD, { shine: 0.88 });
    k.add(shape.rock(0.0135, 3), 0xd8f0ff, { y: 0.042, z: 0.013, glow: true });
    k.add(shape.rock(0.0135, 3), 0xd8f0ff, { y: 0.042, z: -0.013, glow: true });
    k.add(lathe(Array.from({ length: 25 }, (_, i) => [i % 2 ? 0.0132 : 0.0105, -0.05 + i * 0.0035] as const), 36), (_x, py) => (Math.round((py + 0.05) / 0.007) % 2 ? 0x3e5f9a : 0x5278ba));
    k.add(lathe([[0.01, -0.08], [0.019, -0.068], [0.019, -0.056], [0.01, -0.046]], 38, { ends: [0.004, 0.004] }), GOLD, { shine: 0.88 });
  });
}

function buildGodfrey(k: Kit, banner: number): void {
  const { m } = PALADIN;
  const dress: Dress = { tunic: BRIGHT, sleeve: STEEL, cuff: STEEL, ...PALADIN.cloth };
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

  buildLeg(k, m, -1, KIT.stance.feet.right);
  buildLeg(k, m, 1, KIT.stance.feet.left);

  k.part("chest", [0, m.waist.y, 0], () => {
    k.soft((_x, y) => (y - m.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, m)));
    k.group({ ry: twist }, () => {
      buildChestGear(k, fit);
      k.group({ ry: -twist }, () => k.part("head", [0, m.head.y - m.head.r * 1.1, m.head.z * 0.5], () => buildHead(k, m)));
      buildArm(k, m, -1, hands.R, hintR, (hand) => k.part("weapon", hand, () => k.group(held(hand), () => buildWeapon(k))));
      buildArm(k, m, 1, hands.L, hintL, () => {});
    });
  });
}

export const godfrey: Finished = {
  gait: GAIT,
  build: (k, banner) => buildGodfrey(k, banner),
};
