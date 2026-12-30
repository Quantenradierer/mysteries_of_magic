// Very-high-detail Pip, the wind mage: sculpted elfin face with expressive eyes and curved ears,
// ornate gold circlet with air crystal, layered wind-blown silver hair, sky-blue V-lapels with gold piping, folded
// banner scarf with crisp gold swallowtail tips and brooch, pleated wind-swept robe with inner lining, trailing sash
// ribbons and gold hem, wide lined wizard sleeves with gold piping and open fingers, gathered knee breeches, bare feet
// with sculpted toes and beaded gold anklets, and swirling multi-layered wind vortices.
import { SphereGeometry, TorusGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { TAU } from "../../motion";
import { elbow, lathe, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, neck, rosy } from "../body";
import type { Finished } from "../finished";
import { byCell, hair, visage } from "../hero-form";
import { BODY, GOWN, pip as ordinary, KIT } from "../pip";
import { gownPoint, strand } from "../persons";
import { both, type EquipmentSet, type Fit, GOLD, type Measures, type Race, shade, soldier } from "../soldier";

const SKIN = 0xf0d3b8;
const HAIR = 0xf3f5fa;
const ROBE = 0xd3e4f2;
const BLUE = 0x8fb6dc;
const AIR = 0xdff3ff;
const HALF = Math.PI / 2;

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    // Sculpted elfin face with warm cheeks, nose, lips, and slender neck.
    visage(k, SKIN, 0.9);
    neck(k, SKIN, 0.03);
    k.add(sweep(smooth([
      { at: [0, 0.013, 0.06], w: 0.0055, h: 0.0055 },
      { at: [0, -0.01, 0.072], w: 0.0085, h: 0.008 },
      { at: [0, -0.02, 0.074], w: 0.0108, h: 0.009 },
    ], 18), { sides: 24, ends: ["open", 0.005] }), rosy(SKIN));
    k.add(sweep(smooth([
      { at: [-0.017, -0.045, 0.053], w: 0.0028 },
      { at: [0, -0.046, 0.06], w: 0.0054, h: 0.0044 },
      { at: [0.017, -0.045, 0.053], w: 0.0028 },
    ], 10), { sides: 14, ends: [0.002, 0.002], side: [0, 1, 0] }), 0xc98a7a);

    both((s) => {
      // Sculpted eye: sclera, sky-blue iris, pupil, bright highlight, and upper/lower eyelids.
      k.add(new SphereGeometry(0.0124, 24, 16), 0xf8f4ec, { x: s * 0.0275, y: 0, z: 0.057, s: [1.02, 1.08, 0.56] });
      k.add(new SphereGeometry(0.0088, 20, 14), 0x3a78b8, { x: s * 0.027, y: 0, z: 0.0612, s: [0.92, 1.08, 0.5] });
      k.add(new SphereGeometry(0.0052, 16, 12), 0x101c2c, { x: s * 0.027, y: 0, z: 0.0636, s: [0.9, 1.06, 0.45] });
      k.add(new SphereGeometry(0.0032, 10, 8), 0xffffff, { x: s * 0.027 + 0.0035, y: 0.0042, z: 0.0652 });
      k.add(sweep(smooth([-1, 0, 1].map((t): Ring => ({
        at: [s * 0.0275 + t * 0.0125, 0.0095 - Math.abs(t) * 0.0048, 0.061 - Math.abs(t) * 0.006],
        w: 0.0032,
        h: 0.0034,
      })), 10), { sides: 12, ends: ["open", "open"], side: [0, 1, 0] }), shade(SKIN, 0.86));
      k.add(sweep(smooth([
        { at: [s * 0.009, 0.019, 0.069], w: 0.0048 },
        { at: [s * 0.03, 0.025, 0.065], w: 0.006 },
        { at: [s * 0.052, 0.024, 0.047], w: 0.0028 },
      ], 16), { sides: 14, ends: [0.002, 0.002], side: [0, 1, 0] }), 0xc3cad8);
      // Gracefully curved pointed elfin ears.
      k.add(sweep(smooth([
        { at: [s * 0.058, -0.012, 0.004], w: 0.019, h: 0.0085 },
        { at: [s * 0.092, 0.014, -0.014], w: 0.016, h: 0.006 },
        { at: [s * 0.144, 0.058, -0.042], w: 0.002, h: 0.002 },
      ], 22), { sides: 24, ends: ["open", 0.002], side: [0, 1, 0] }), shade(SKIN, 0.96));
    });

    // Combed silver-white hair crown and fine wind-swept bangs sweeping smoothly to his left.
    hair(k, [
      { at: [0, -0.056, -0.03], w: 0.047, h: 0.035 },
      { at: [0, -0.012, -0.022], w: 0.067, h: 0.053 },
      { at: [0, 0.036, -0.012], w: 0.075, h: 0.067 },
      { at: [0, 0.07, -0.008], w: 0.059, h: 0.063 },
      { at: [0, 0.086, -0.008], w: 0.031, h: 0.035 },
    ], HAIR, { sides: 64, steps: 24, depth: 0.09, tips: 0.016, light: 0.94 });

    for (let i = 0; i < 16; i++) {
      const x = -0.056 + i * 0.0075;
      const y = 0.058 - Math.abs(x) * 0.28;
      const z = 0.056 - Math.abs(x) * 0.35;
      strand(k, [
        [x - 0.01, y + 0.014, z - 0.014],
        [x + 0.012, y - 0.002, z + 0.004],
        [x + 0.036, y - 0.022, z - 0.012],
      ], [0.0075, 0.008, 0.0018], shade(HAIR, i % 2 ? 0.95 : 1), { flat: 0.55, sides: 14 });
    }

    // Ornate gold circlet with temple scrolls and 4-pointed star bezel cradling the glowing air crystal.
    k.add(sweep(Array.from({ length: 72 }, (_, i): Ring => {
      const a = ((i / 71) * 2 - 1) * 1.95;
      return { at: [Math.sin(a) * 0.076, 0.036 + Math.cos(a) * 0.004, Math.cos(a) * 0.0695 - 0.002], w: 0.0052, h: 0.004 };
    }), { sides: 20, ends: [0.003, 0.003], side: [0, 1, 0] }), GOLD, { shine: 0.88 });
    both((s) => k.add(new SphereGeometry(0.0055, 16, 12), GOLD, { x: s * 0.074, y: 0.036, z: 0.012, shine: 0.88 }));
    k.add(shape.rock(0.012, 2), AIR, { y: 0.044, z: 0.07, s: [0.82, 1.38, 0.6], glow: true });
    k.add(new TorusGeometry(0.0115, 0.0028, 16, 44), GOLD, { y: 0.044, z: 0.0675, s: [0.82, 1.38, 0.6], shine: 0.88 });

    // 20 lush overlapping wind-blown silver-white hair locks (`x1`).
    k.part("x1", [0.02, 0.02, -0.05], () =>
      k.soft((x, _y, z) => Math.min(1, Math.max(0, Math.hypot(x, z + 0.03) - 0.05) / 0.12), () => {
        for (let i = 0; i < 20; i++) {
          const y = 0.068 - i * 0.0068;
          const r = 0.18 + ((i * 5) % 8) * 0.013;
          const rx = -0.006 + (i % 3) * 0.009;
          const pts = smooth([
            { at: [rx, y, -0.034], w: 0.019, h: 0.011 },
            { at: [0.065, y + 0.012, -0.09], w: 0.021, h: 0.011 },
            { at: [0.068 + r * 0.45, y - 0.004 + Math.sin(i) * 0.012, -0.12 - (i % 3) * 0.012], w: 0.017, h: 0.009 },
            { at: [0.048 + r * 0.85, y + 0.026 + Math.cos(i * 1.7) * 0.014, -0.16], w: 0.011, h: 0.006 },
            { at: [0.04 + r * 1.08, y + 0.016 + Math.sin(i * 2.1) * 0.02, -0.2], w: 0.002, h: 0.002 },
          ], 26);
          k.add(sweep(pts, { sides: 20, ends: ["open", 0.002], side: [0, 1, 0] }), i % 2 ? HAIR : shade(HAIR, 0.94));
        }
      }),
    );
  });
}

function buildWindGown(k: Kit, m: Measures, side: 1 | -1): void {
  const cols = 72;
  const down = Array.from({ length: 32 }, (_, i) => 1 - i / 31);
  const rows = down.map((t) =>
    Array.from({ length: cols }, (_, i) => {
      const a = (i / (cols - 1)) * Math.PI;
      const p = gownPoint(m, GOWN, side, t, a, 0);
      const mask = Math.min(1, Math.max(0, (a - 0.25) / 0.4));
      const fold = 1 - Math.sin(a * 7) * 0.082 * t * mask;
      return [p[0] * fold, p[1], p[2] * fold] as V3;
    }),
  );
  const colour = (t: number, a: number): number => {
    if (t > 0.94) return GOLD;
    if (t > 0.9) return BLUE;
    if (a < 0.33) return BLUE;
    if (a < 0.37) return GOLD;
    return ROBE;
  };
  k.add(
    sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0.0045),
    byCell(cols - 1, (j, i) => {
      const rowIdx = j < down.length - 1 ? j : down.length - 2;
      const colIdx = i % (cols - 1);
      return colour((down[rowIdx]! + down[rowIdx + 1]!) / 2, (((side > 0 ? colIdx : cols - 2 - colIdx) + 0.5) / (cols - 1)) * Math.PI);
    }),
  );
}

function buildTrunk(k: Kit, m: Measures): void {
  const { waist, chest, shoulder, unit: u } = m;
  k.add(sweep(smooth([
    { at: [0, waist.y - 0.02, 0], w: waist.w, h: waist.h },
    { at: [0, waist.y + 0.02, 0], w: waist.w * 0.99, h: waist.h },
    { at: [0, chest.y, 0.004], w: chest.w, h: chest.h },
    { at: [0, shoulder.y, 0], w: chest.w * 0.93, h: chest.h * 0.86 },
    { at: [0, shoulder.y + 0.034 * u, 0], w: 0.036 * u, h: 0.034 * u },
  ], 34), { sides: 64, ends: ["open", "open"], square: 2.2 }), ROBE);

  // Tailored sky-blue V-lapels with gold piping.
  for (const s of [1, -1] as const) {
    const lapelRows: V3[][] = [
      [[s * 0.004, waist.y + 0.02, 0.062], [s * 0.022, waist.y + 0.045, 0.055], [s * 0.039, (waist.y + shoulder.y) * 0.5 + 0.016, 0.048], [s * 0.057, shoulder.y - 0.012, 0.041], [s * 0.074, shoulder.y + 0.012, 0.034]],
      [[s * 0.018, waist.y + 0.02, 0.061], [s * 0.035, waist.y + 0.043, 0.053], [s * 0.051, (waist.y + shoulder.y) * 0.5 + 0.012, 0.046], [s * 0.068, shoulder.y - 0.014, 0.039], [s * 0.084, shoulder.y + 0.008, 0.031]],
      [[s * 0.032, waist.y + 0.02, 0.06], [s * 0.048, waist.y + 0.041, 0.052], [s * 0.063, (waist.y + shoulder.y) * 0.5 + 0.008, 0.044], [s * 0.079, shoulder.y - 0.016, 0.036], [s * 0.094, shoulder.y + 0.004, 0.028]],
    ];
    k.add(sheet(s > 0 ? lapelRows.reverse() : lapelRows, 0.01), BLUE);
    k.add(sweep(smooth(lapelRows[0]!.map((at): Ring => ({ at, w: 0.0034 })), 12), { sides: 14, ends: [0.002, 0.002], side: [0, 0, 1] }), GOLD, { shine: 0.85 });
  }

  // Pleated sky-blue sash with crisp straight gold borders and ornate waist medallion.
  k.add(lathe([[1.02, -0.022], [1.06, -0.016], [1.09, 0], [1.06, 0.016], [1.02, 0.022]], 64, { ends: ["open", "open"] }), (_x, y) => (Math.abs(y) > 0.0165 ? GOLD : BLUE), { y: waist.y, s: [waist.w * 1.05, 1, waist.h * 1.06], crisp: true });
  k.add(new TorusGeometry(0.018, 0.0045, 18, 52), GOLD, { y: waist.y, z: waist.h * 1.12, shine: 0.88 });
  k.add(shape.rock(0.015, 2), AIR, { y: waist.y, z: waist.h * 1.15, s: [0.9, 0.9, 0.55], glow: true });

  // Flowing wind-swept open robe and wind-blown trailing waist sash ribbons (`x3`).
  k.part("x3", [0, waist.y, 0], () =>
    k.soft((_x, y) => Math.max(0, (waist.y - y) / 0.2), () => {
      buildWindGown(k, m, 1);
      buildWindGown(k, m, -1);
      // Two sky-blue sash ribbons trailing directly from beneath the waist clasp into the wind.
      for (const [off, len, phase] of [[-0.008, 0.22, 0], [0.008, 0.18, 1.4]] as const) {
        const ts = Array.from({ length: 29 }, (_, i) => i / 28);
        const ribbonAt = (t: number, v: number): V3 => [
          off + t * 0.12 + Math.sin(t * 6 + phase) * 0.008,
          waist.y - 0.008 - t * len + Math.cos(t * 5 + phase) * 0.012,
          waist.h * 1.1 + t * 0.04 - t * t * 0.08 + v * 0.013,
        ];
        k.add(sheet([-1, -0.5, 0, 0.5, 1].map((v) => ts.map((t) => ribbonAt(t, v))), 0.0035), byCell(28, (_j, i) => (i >= 24 ? GOLD : BLUE)));
      }
    }),
  );
}

function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const u = m.unit;
  const way: V3 = [at[0] - from[0], at[1] - from[1], at[2] - from[2]];
  const long = Math.hypot(...way);
  const [tx, ty, tz] = way.map((v) => v / long) as unknown as V3;
  const flat = Math.hypot(tx, tz) || 1;
  const [sx, sz] = [tz / flat, -tx / flat];
  const up: V3 = [ty * sz, tz * sx - tx * sz, -ty * sx];
  const sides = 64;
  const ring = (t: number, w: number, hang: number): V3[] =>
    Array.from({ length: sides + 1 }, (_, i): V3 => {
      const a = -HALF + (i / sides) * TAU;
      const under = Math.max(0, -Math.sin(a)) * hang;
      const pleat = 1 + Math.sin(a * 6) * 0.036 * hang;
      const [x, y] = [Math.cos(a) * w * pleat * (1 - 0.32 * hang - 0.28 * under), Math.sin(a) * w * pleat];
      const along = t * long - under * 0.09 * u * 0.35;
      return [from[0] + tx * along + sx * x + up[0] * y, from[1] + ty * along + up[1] * y - under ** 1.3 * 0.09 * u, from[2] + tz * along + sz * x + up[2] * y];
    });
  const rim = ring(0.76, 0.066 * u, 1);
  k.add(sheet([ring(-0.16, 0.033 * m.arm, 0), ring(0.0, 0.037 * u, 0.08), ring(0.14, 0.042 * u, 0.2), ring(0.28, 0.047 * u, 0.35), ring(0.4, 0.052 * u, 0.5), ring(0.5, 0.057 * u, 0.65), ring(0.6, 0.061 * u, 0.8), ring(0.68, 0.064 * u, 0.92), rim], 0), ROBE);
  k.add(sheet([rim, ring(0.68, 0.05 * u, 0.8), ring(0.6, 0.038 * u, 0.6), ring(0.48, 0.03 * u, 0.4), ring(0.36, 0.022 * u, 0.25)], 0), shade(BLUE, 0.72));
  k.add(sweep(rim.map((p): Ring => ({ at: p, w: 0.006 * u })), { sides: 14, ends: ["open", "open"], side: [tx, ty, tz] }), BLUE);
  k.add(sweep(ring(0.73, 0.064 * u, 0.96).map((p): Ring => ({ at: p, w: 0.0028 * u })), { sides: 10, ends: ["open", "open"], side: [tx, ty, tz] }), GOLD, { shine: 0.85 });

  // Sculpted open spellcasting hand with palm, wrist and 5 articulated fingers.
  const side = at[0] > 0 ? 1 : -1;
  const size = 0.027 * u;
  k.group({ x: at[0], y: at[1], z: at[2], s: size, rx: -0.5 }, () => {
    k.add(sweep(smooth([
      { at: [0, -0.1, -0.7], w: 0.56, h: 0.44 },
      { at: [0, -0.08, 0], w: 0.84, h: 0.4 },
      { at: [0, 0, 0.55], w: 0.78, h: 0.34 },
    ], 10), { sides: 26, ends: [0.2, 0.15] }), SKIN);
    for (let i = 0; i < 4; i++) {
      const fx = (i - 1.5) * 0.42;
      const lenScale = 1 - Math.abs(i - 1.4) * 0.08;
      k.add(sweep(smooth([
        { at: [fx, 0, 0.5], w: 0.2, h: 0.18 },
        { at: [fx * 1.15, 0.08, 0.95 * lenScale], w: 0.18, h: 0.16 },
        { at: [fx * 1.22, 0.28, 1.32 * lenScale], w: 0.15, h: 0.14 },
        { at: [fx * 1.25, 0.52, 1.58 * lenScale], w: 0.11, h: 0.1 },
      ], 16), { sides: 16, ends: ["open", 0.08], side: [1, 0, 0] }), shade(SKIN, 1.03));
    }
    k.add(sweep(smooth([
      { at: [side * 0.65, 0, -0.1], w: 0.23, h: 0.2 },
      { at: [side * 1.05, 0.16, 0.22], w: 0.2, h: 0.18 },
      { at: [side * 1.28, 0.58, 0.48], w: 0.13, h: 0.12 },
    ], 14), { sides: 16, ends: ["open", 0.1], side: [0, 1, 0] }), shade(SKIN, 1.03));
  });
}

function buildFoot(k: Kit, m: Measures, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const side = Math.sign(x) || 1;
  k.add(sweep(smooth([
    { at: ankle, w: 0.02 * m.leg },
    { at: [x * 0.5 + knee[0] * 0.5, y * 0.45 + knee[1] * 0.55, z * 0.5 + knee[2] * 0.5 - 0.008], w: 0.03 * m.leg },
    { at: knee, w: 0.029 * m.leg },
  ], 22), { sides: 36, ends: ["open", 0.01] }), SKIN);

  k.group({ x, y: y - 0.004, z, rx: 0.75 }, () => {
    k.add(sweep(smooth([
      { at: [0, 0, -0.024], w: 0.017, h: 0.018 },
      { at: [0, -0.003, 0.008], w: 0.022, h: 0.02 },
      { at: [0, -0.012, 0.044], w: 0.024, h: 0.012 },
    ], 16), { sides: 28, ends: [0.008, 0.004] }), SKIN);
    for (let i = -2; i <= 2; i++) {
      const tx = i * 0.009 * (side > 0 ? 1 : -1);
      const len = 0.068 - (i + 2) * 0.003;
      k.add(sweep(smooth([
        { at: [tx * 0.8, -0.012, 0.04], w: 0.0048, h: 0.0042 },
        { at: [tx, -0.014, len], w: 0.0035, h: 0.0032 },
      ], 6), { sides: 14, ends: ["open", 0.0025] }), shade(SKIN, 1.02));
    }
  });

  k.add(new TorusGeometry(0.024, 0.0045, 16, 44), GOLD, { x, y: y + 0.016, z, rx: HALF, shine: 0.88 });
}

function buildWhirl(k: Kit, from: number, r0: number, r1: number, y0: number, y1: number, turns: number, w: number, steps = 80): void {
  const row = (v: number): V3[] =>
    Array.from({ length: steps + 1 }, (_, i): V3 => {
      const t = i / steps;
      const a = from + t * turns * TAU;
      const r = r0 + (r1 - r0) * t;
      const thick = w * Math.sin(Math.PI * Math.min(1, t * 0.96 + 0.02)) ** 0.6;
      return [Math.cos(a) * (r + v * 0.004), y0 + (y1 - y0) * t + v * thick, Math.sin(a) * (r + v * 0.004)];
    });
  k.add(sheet([row(1), row(0.5), row(0), row(-0.5), row(-1)], 0.0024), AIR, { glow: true });
}

function buildChest(k: Kit, f: Fit): void {
  const { m, banner } = f;
  const u = m.unit;
  const y = m.shoulder.y + 0.022 * u;

  // Folded banner scarf wrapped around the neck with cloth crease shading.
  k.add(sweep(Array.from({ length: 85 }, (_, i): Ring => {
    const a = (i / 84) * TAU;
    const wave = 1 + Math.sin(a * 9) * 0.08;
    return {
      at: [Math.sin(a) * 0.064 * u, y - Math.cos(a) * 0.014, Math.cos(a) * 0.056 * u],
      w: 0.022 * u * wave,
      h: 0.018 * u * wave,
    };
  }), { sides: 32, ends: ["open", "open"], side: [0, 1, 0] }), banner);

  // Two broad streaming scarf tails with travelling wind ripples and crisp straight gold tips (`x2`).
  k.part("x2", [0.02, y, -0.05], () =>
    k.soft((x) => Math.max(0, x - 0.02) / 0.16, () => {
      for (const [long, up, back, phase] of [
        [0.36, 0.05, -0.13, 0],
        [0.31, -0.05, -0.16, 1.6],
      ] as const) {
        const at = (t: number, v: number): V3 => [
          0.012 + t * long,
          y + up * t * 1.4 + Math.sin(t * 7 + phase) * 0.026 * t ** 0.5 + v * (0.022 + 0.034 * t ** 0.7),
          -0.05 + back * t + Math.cos(t * 7 + phase) * 0.018 * t + v * 0.006,
        ];
        const ts = Array.from({ length: 53 }, (_, i) => i / 52);
        const vs = [1, 0.75, 0.5, 0.25, 0, -0.25, -0.5, -0.75, -1];
        k.add(
          sheet(vs.map((v) => ts.map((t) => (t === 1 && v === 0 ? at(0.93, 0) : at(t, v)))), 0.0055),
          byCell(ts.length - 1, (_j, i) => (i >= ts.length - 6 ? GOLD : banner)),
        );
      }
    }),
  );

  // Ornate gold throat brooch with glowing pale air crystal.
  k.add(lathe([[0.018, 0], [0.02, 0.005], [0.015, 0.011], [0.004, 0.015]], 48, { ends: ["open", 0.002] }), GOLD, { y: y - 0.016, z: 0.082, rx: HALF, shine: 0.88 });
  k.add(new SphereGeometry(0.008, 12, 8), AIR, { y: y - 0.016, z: 0.095, s: [0.85, 0.85, 0.5], glow: true });
}

function buildLeg(k: Kit, f: Fit, side: 1 | -1): void {
  const { m } = f;
  const hip: V3 = [side * m.hip.x, m.hip.y, 0];
  const { mid } = elbow(hip, [side * m.hip.x * 1.35, m.hip.y - (m.thigh + m.shin) * 0.985, side > 0 ? 0.012 : -0.035], m.thigh, m.shin, [side * 0.15, 0, 1]);
  const knee = mid;
  // Gathered puffed knee breeches with blue cuff and gold piping.
  k.add(sweep(smooth([
    { at: hip, w: 0.036 * m.leg },
    { at: [hip[0] * 0.5 + knee[0] * 0.5, hip[1] * 0.5 + knee[1] * 0.5, hip[2] * 0.5 + knee[2] * 0.5], w: 0.043 * m.leg },
    { at: [hip[0] * 0.15 + knee[0] * 0.85, hip[1] * 0.15 + knee[1] * 0.85, hip[2] * 0.15 + knee[2] * 0.85], w: 0.039 * m.leg },
    { at: knee, w: 0.036 * m.leg },
  ], 24), { sides: 40, ends: ["open", 0.005] }), (_x, y) => (y < knee[1] + 0.007 ? GOLD : y < knee[1] + 0.022 ? BLUE : shade(ROBE, 0.9)), { crisp: true });
}

function buildWeapon(k: Kit): void {
  k.part("spark", [0, 0.07, 0.012], () =>
    k.group({ y: 0.07, z: 0.012 }, () => {
      k.add(shape.rock(0.026, 2), 0xb4e6ff, { glow: true });
      k.add(shape.gem(0.029), AIR, { s: [0.65, 1.15, 0.65], glow: true });
      k.group({ y: -0.032, s: 0.95 }, () => {
        buildWhirl(k, 0, 0.028, 0.062, 0, 0.064, 1.4, 0.009, 64);
        buildWhirl(k, Math.PI, 0.022, 0.052, 0.008, 0.068, 1.2, 0.0065, 60);
        buildWhirl(k, HALF, 0.018, 0.044, 0.014, 0.07, 1.1, 0.005, 52);
      });
    }),
  );
}

const VERY_HIGH_BODY: Race = {
  ...BODY,
  head: buildHead,
  trunk: buildTrunk,
  hand: buildHand,
  foot: buildFoot,
};

const VERY_HIGH_KIT: EquipmentSet = {
  ...KIT,
  chest: buildChest,
  leg: buildLeg,
  weapon: buildWeapon,
};

export const pip: Finished = {
  gait: ordinary.gait,
  build(k, banner) {
    k.group({ y: 0.062 }, () => soldier(k, VERY_HIGH_BODY, VERY_HIGH_KIT, banner));
    k.part("x4", [0, 0.02, 0], () => {
      for (const i of [0, 1, 2]) buildWhirl(k, (i / 3) * TAU, 0.065, 0.17 + i * 0.012, 0.014, 0.075 + i * 0.016, 0.85, 0.0095, 84);
      for (const i of [0, 1]) buildWhirl(k, (i / 2) * TAU + 0.5, 0.048, 0.135, 0.022, 0.095, 1.15, 0.0055, 72);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU;
        const r = 0.1 + (i % 3) * 0.026;
        k.add(new SphereGeometry(0.0048, 10, 8), AIR, { x: Math.cos(a) * r, y: 0.032 + (i % 3) * 0.02, z: Math.sin(a) * r, glow: true });
      }
    });
  },
};
