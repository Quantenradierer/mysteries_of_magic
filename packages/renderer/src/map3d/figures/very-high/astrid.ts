// Very-high-detail Astrid, the Amazon: tall athletic warrior with winged bronze-and-gold
// diadem, sculpted face, hoop earrings, banded cascading combed ponytail plume; embossed bronze cuirass
// with sun-crest and side clasps, spiral gold armlet, leather-and-bronze pteruges kilt over deeply pleated
// owner-colour skirt, draped cape with shoulder brooch and layered bronze pauldron; strapped sandals with
// sculpted toes, laced bronze greaves and winged poleyns, articulated 5-fingered hands, fluted leaf-bladed
// spear and riveted crescent pelta shield.
import { BufferAttribute, SphereGeometry, TorusGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { dome, elbow, lathe, oval, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, rosy } from "../body";
import type { Finished } from "../finished";
import { byCell, combed } from "../hero-form";
import { along, band, cloak, HALF, mirrored, PALE_GOLD, trunkOf } from "../heroes-16";
import { strapped } from "../sets";
import { astrid as ordinary } from "../astrid";
import { both, DARK_LEATHER, type Fit, GOLD, LEATHER, type Measures, shade, WOOD } from "../soldier";

const SKIN = 0xc2855a;
const HAIR = 0x5a2c1e;
const BRONZE = 0xd08a45;
const BRONZE_DARK = shade(BRONZE, 0.78);
const KILT = 0xa8563a;
const LIPS = 0x9e3f38;
const STEEL_HEAD = 0xcad4de;
const DARK_STEEL = 0x6f7a86;

const M: Measures = {
  unit: 1.2,
  hip: { x: 0.052, y: 0.305 },
  thigh: 0.134,
  shin: 0.128,
  shoulder: { x: 0.112, y: 0.51 },
  upper: 0.108,
  fore: 0.104,
  head: { y: 0.63, z: 0.014, r: 0.074 },
  chest: { y: 0.462, w: 0.094, h: 0.072 },
  waist: { y: 0.37, w: 0.067, h: 0.054 },
  arm: 1.1,
  leg: 1.2,
};

const STANCE = {
  twist: -0.5,
  handR: [-0.52, 0.5, -0.12] as V3,
  handL: [0.68, -0.52, 0.32] as V3,
  elbowR: [-1, 0, -0.1] as V3,
  elbowL: [1, -0.6, -0.2] as V3,
};

const FEET = {
  L: { x: 0.082, z: 0.095, knee: [0.2, 0, 1] as V3 },
  R: { x: -0.082, z: -0.075, knee: [-0.5, 0, 1] as V3 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

function buildHead(k: Kit, banner: number): void {
  inHead(k, M, () => {
    // Refined feminine skull/face & slender neck.
    k.add(sweep(smooth([
      { at: [0, -0.084, 0.018], w: 0.021, h: 0.019 },
      { at: [0, -0.064, 0.01], w: 0.042, h: 0.043 },
      { at: [0, -0.024, 0.004], w: 0.062, h: 0.063 },
      { at: [0, 0.024, 0], w: 0.066, h: 0.066 },
      { at: [0, 0.058, -0.004], w: 0.051, h: 0.053 },
    ], 34), { sides: 60, ends: [0.004, 0.014] }), rosy(SKIN));
    k.add(sweep(smooth([
      { at: [0, -0.135, -0.012], w: 0.036, h: 0.034 },
      { at: [0, -0.09, -0.008], w: 0.03, h: 0.029 },
      { at: [0, -0.05, -0.004], w: 0.029, h: 0.029 },
    ], 12), { sides: 32, ends: ["open", "open"] }), shade(SKIN, 0.88));

    // Delicate nose with bridge & nostrils.
    k.add(sweep(smooth([
      { at: [0, 0.012, 0.062], w: 0.0052, h: 0.005 },
      { at: [0, -0.012, 0.072], w: 0.0075, h: 0.0085 },
      { at: [0, -0.022, 0.074], w: 0.009, h: 0.008 },
      { at: [0, -0.026, 0.066], w: 0.008, h: 0.0055 },
    ], 18), { sides: 22, ends: ["open", 0.003] }), shade(SKIN, 0.96));
    both((s) => k.add(new SphereGeometry(0.0042, 12, 8), shade(SKIN, 0.92), { x: s * 0.0075, y: -0.023, z: 0.066 }));

    // Sculpted lips.
    k.add(sweep(smooth([
      { at: [-0.018, -0.045, 0.054], w: 0.0032 },
      { at: [0, -0.047, 0.061], w: 0.0068, h: 0.0052 },
      { at: [0.018, -0.045, 0.054], w: 0.0032 },
    ], 12), { sides: 18, ends: [0.002, 0.002], side: [0, 1, 0] }), LIPS);

    // Detailed eyes with sclera, warm amber iris, pupil, lash line, specular highlight & ears with gold hoop rings.
    both((s) => {
      k.group({ x: s * 0.0275, y: 0, z: 0.0595, ry: s * 0.3 }, () => {
        k.add(new SphereGeometry(0.0135, 22, 16), 0xf8f3eb, { s: [1.05, 1.1, 0.55] });
        k.add(new SphereGeometry(0.0092, 18, 14), 0x4c2e1c, { z: 0.0042, s: [0.92, 1.12, 0.5] });
        k.add(new SphereGeometry(0.0058, 14, 10), 0x160e0b, { z: 0.0062, s: [0.9, 1.1, 0.45] });
        k.add(shape.gem(0.0034), 0xffffff, { x: s * 0.0025, y: 0.0038, z: 0.0085 });
      });
      k.add(sweep(smooth([
        { at: [s * 0.015, 0.012, 0.063], w: 0.0026 },
        { at: [s * 0.03, 0.017, 0.0615], w: 0.0042 },
        { at: [s * 0.046, 0.014, 0.05], w: 0.0018 },
      ], 10), { sides: 14, ends: [0.001, 0.001], side: [0, 1, 0] }), 0x2a1c22);
      k.add(sweep(smooth([
        { at: [s * 0.011, 0.026, 0.0655], w: 0.0042 },
        { at: [s * 0.03, 0.03, 0.062], w: 0.0042 },
        { at: [s * 0.049, 0.025, 0.048], w: 0.002 },
      ], 10), { sides: 14, ends: [0.002, 0.002], side: [0, 1, 0] }), HAIR);
      k.add(new SphereGeometry(0.015, 18, 14), shade(SKIN, 0.94), { x: s * 0.067, y: -0.008, z: -0.004, s: [0.46, 1.1, 0.78] });
      k.add(new TorusGeometry(0.0095, 0.0026, 14, 34), PALE_GOLD, { x: s * 0.069, y: -0.025, z: -0.002, ry: HALF, shine: 0.85 });
    });

    // Drawn-back combed hair crown + ornate gold hair-collar + rich multi-strand ponytail with mid-gold band.
    k.add(combed(sweep(smooth([
      { at: [0, -0.05, -0.03], w: 0.048, h: 0.032 },
      { at: [0, -0.02, -0.02], w: 0.0695, h: 0.053 },
      { at: [0, 0.03, -0.01], w: 0.074, h: 0.069 },
      { at: [0, 0.064, -0.008], w: 0.061, h: 0.064 },
      { at: [0, 0.086, -0.012], w: 0.032, h: 0.036 },
    ], 36), { sides: 76, ends: [0.004, 0.006] }), 76, 36, 0.1), byCell(76, (_j, i) => (i % 4 < 2 ? HAIR : shade(HAIR, 1.2))));

    k.add(sweep(smooth([
      { at: [0, 0.076, -0.033], w: 0.027 },
      { at: [0, 0.095, -0.042], w: 0.0295 },
      { at: [0, 0.114, -0.051], w: 0.024 },
    ], 10), { sides: 38, ends: ["open", "open"] }), (_x, y) => (y > 0.09 && y < 0.102 ? PALE_GOLD : GOLD), { shine: 0.88, crisp: true });

    const strands: readonly [x: number, w: number, end: number, c: number][] = [
      [0, 0.036, -0.26, HAIR],
      [0.026, 0.025, -0.2, shade(HAIR, 1.26)],
      [-0.026, 0.025, -0.215, shade(HAIR, 1.16)],
      [0.014, 0.021, -0.235, shade(HAIR, 1.32)],
      [-0.014, 0.021, -0.24, shade(HAIR, 1.22)],
    ];
    for (const [x, w, end, c] of strands) {
      const pts: V3[] = [
        [x * 0.3, 0.1, -0.044],
        [x * 0.7, 0.152, -0.084],
        [x, 0.122, -0.144],
        [x * 1.3, 0.02, -0.16],
        [x * 1.5, -0.1, -0.132],
        [x * 1.1, end, -0.144],
      ];
      k.add(combed(sweep(smooth(pts.map((at, i) => ({
        at,
        w: w * (i === 0 ? 0.52 : i === 5 ? 0.14 : 1 - (i / 5) ** 3 * 0.4),
        h: w * 0.85 * (i === 0 ? 0.52 : i === 5 ? 0.14 : 1 - (i / 5) ** 3 * 0.4),
      })), 48), { sides: 46, ends: [w * 0.2, w * 0.1] }), 46, 48, 0.14), byCell(46, (_j, i) => (i % 4 < 2 ? c : shade(c, 1.18))));
    }
    k.add(new TorusGeometry(0.029, 0.0052, 16, 36), GOLD, { y: 0.022, z: -0.154, rx: 1.48, s: [1.15, 0.85, 1], shine: 0.88 });

    // Bronze & pale-gold winged diadem with central owner-colour jewel and layered ear wings.
    const row = (up: number, out: number): V3[] => Array.from({ length: 61 }, (_, i) => {
      const a = (i / 60) * 3.6 - 1.8;
      const peak = Math.max(0, 1 - Math.abs(a) / 0.8);
      return [Math.sin(a) * (0.075 + out), 0.03 + up * (0.02 + peak * 0.036), Math.cos(a) * (0.074 + out) - 0.006];
    });
    k.add(sheet(Array.from({ length: 11 }, (_, r) => r / 10).map((u) => row(u, u < 0.7 ? u * 0.0064 : 0.0045 - (u - 0.7) * 0.008)), 0.005), (_x, y) => (y > 0.052 ? PALE_GOLD : BRONZE), { shine: 0.9, crisp: true });
    k.add(sheet([0, 0.07, 0.14, 0.22].map((u) => row(u, 0.004 + u * 0.007)), 0.004), PALE_GOLD, { shine: 0.85 });
    k.add(lathe([[0.015, 0], [0.016, 0.004], [0.012, 0.008]], 28), PALE_GOLD, { y: 0.054, z: 0.073, rx: HALF, shine: 0.88 });
    k.add(shape.gem(0.012), banner, { y: 0.054, z: 0.078, s: [0.88, 1.3, 0.55], shine: 0.6 });

    both((s) => {
      k.group({ x: s * 0.073, y: 0.026, z: 0.004, ry: s * 1.25 }, () => {
        for (const [a, long, i] of [[0.06, 0.068, 0], [0.36, 0.06, 1], [0.66, 0.05, 2], [0.96, 0.04, 3]] as const) {
          k.group({ rz: s * (0.32 + a) }, () => {
            k.add(plate(mirrored([[-0.012, 0], [0.012, 0], [0.014, long * 0.55], [0.002, long], [-0.011, long * 0.5]], s), 0.007, 0.002), i % 2 ? BRONZE : PALE_GOLD, { shine: 0.88 });
          });
        }
      });
    });
  });
}

function buildTrunk(k: Kit): void {
  const { waist: w, chest: c, shoulder: s } = M;
  trunkOf(k, [
    [w.y - 0.075, w.w * 1.28, w.h * 1.3],
    [w.y - 0.03, w.w * 1.16, w.h * 1.14],
    [w.y + 0.012, w.w * 0.98, w.h * 0.98],
    [c.y - 0.03, c.w * 0.82, c.h * 0.84, 0.003],
    [c.y + 0.02, c.w * 0.94, c.h * 0.94, 0.004],
    [s.y + 0.006, c.w * 0.92, c.h * 0.74],
    [s.y + 0.036, 0.044, 0.042],
  ], SKIN, { sides: 64 });
  k.add(shape.gem(0.0048), shade(SKIN, 0.6), { y: w.y + 0.004, z: w.h * 0.98, s: [0.7, 1.2, 0.5] });
  band(k, w.y - 0.03, [w.w * 1.22, w.h * 1.24], 0.016, LEATHER, 0, 64);
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    if (Math.cos(a) > 0.8 && Math.abs(Math.sin(a)) < 0.35) continue;
    k.add(new SphereGeometry(0.0045, 10, 8), PALE_GOLD, { x: Math.sin(a) * w.w * 1.27, y: w.y - 0.03, z: Math.cos(a) * w.h * 1.29, shine: 0.85 });
  }
}

function buildChestGear(k: Kit, banner: number): void {
  const { waist: w, chest: c, shoulder: s } = M;
  const trunkTurn = -STANCE.twist * 0.3;
  k.group({ ry: trunkTurn }, () => {
    // Embossed bronze cuirass with pale-gold borders, central sun-ray medallion, shoulder straps & side clasps.
    trunkOf(k, [
      [c.y - 0.05, c.w * 0.85, c.h * 0.95, 0.003],
      [c.y - 0.02, c.w * 0.98, c.h * 1.06, 0.004],
      [c.y + 0.012, c.w * 1.06, c.h * 1.1, 0.005],
      [c.y + 0.034, c.w * 0.98, c.h * 0.98, 0.004],
    ], BRONZE, { sides: 64, shine: 0.9 });
    both((e) => {
      k.add(new SphereGeometry(0.035, 28, 20), BRONZE, { x: e * 0.036, y: c.y + 0.002, z: c.h * 0.86, s: [1, 0.95, 0.76], shine: 0.9 });
      k.add(sweep(smooth([
        { at: [e * 0.056, c.y + 0.026, c.h * 0.78], w: 0.014, h: 0.005 },
        { at: [e * 0.068, s.y + 0.018, 0.004], w: 0.015, h: 0.005 },
        { at: [e * 0.058, c.y + 0.024, -c.h * 0.82], w: 0.014, h: 0.005 },
      ], 22), { sides: 16, ends: ["open", "open"], side: [1, 0, 0] }), LEATHER);
      k.add(shape.gem(0.005), PALE_GOLD, { x: e * 0.056, y: c.y + 0.026, z: c.h * 0.84, shine: 0.85 });
      for (const dy of [-0.02, 0.01]) {
        k.add(shape.box(0.008, 0.01, 0.026), DARK_LEATHER, { x: e * c.w * 1.04, y: c.y + dy, z: 0 });
        k.add(shape.gem(0.004), PALE_GOLD, { x: e * c.w * 1.09, y: c.y + dy, z: 0, shine: 0.85 });
      }
    });
    k.add(shape.box(0.012, 0.066, 0.014), PALE_GOLD, { y: c.y - 0.01, z: c.h * 1.06, shine: 0.88 });
    k.add(shape.gem(0.009), banner, { y: c.y - 0.012, z: c.h * 1.16, s: [0.8, 1.1, 0.55], shine: 0.7 });
    band(k, c.y - 0.05, [c.w * 0.89, c.h * 1.0], 0.008, PALE_GOLD, 0.85, 64);
    band(k, c.y + 0.036, [c.w * 0.98, c.h * 0.98], 0.007, PALE_GOLD, 0.85, 64);

    // Deeply pleated owner-colour skirt with stepped gold embroidery hem under 10 articulated pteruges strips.
    const skirt = (t: number, i: number, r = 1): V3 => {
      const a = (i / 192) * Math.PI * 2;
      return [Math.sin(a) * w.w * (1.24 + t * 0.62) * r, w.y - 0.036 - t * 0.115, Math.cos(a) * w.h * (1.28 + t * 0.75) * r];
    };
    k.add(sheet(Array.from({ length: 22 }, (_, r) => 1 - r / 21).map((t) => Array.from({ length: 193 }, (_, i) => skirt(t, i, i % 2 ? 1.055 : 0.955))), 0.004), (_x, y) => {
      if (y < w.y - 0.036 - 0.1) return PALE_GOLD;
      if (y < w.y - 0.036 - 0.09) return shade(banner, 0.82);
      return banner;
    }, { crisp: true });

    // 10 articulated leather & bronze pteruges strips with double studs.
    for (let i = 0; i < 10; i++) {
      const center = (i / 10) * 192;
      k.add(sheet(Array.from({ length: 14 }, (_, r) => 0.88 * (1 - r / 13)).map((t) =>
        Array.from({ length: 11 }, (__, c) => center - 4.05 + (c / 10) * 8.1).map((j) => skirt(t, j, 1.11)),
      ), 0.0055), (_x, y) => (y < w.y - 0.036 - 0.084 ? BRONZE : y < w.y - 0.036 - 0.074 ? PALE_GOLD : KILT), { crisp: true, shine: 0.38 });
      for (const t of [0.22, 0.52]) {
        const pt = skirt(t, center, 1.15);
        k.add(new SphereGeometry(0.0042, 10, 8), PALE_GOLD, { x: pt[0], y: pt[1], z: pt[2], shine: 0.85 });
      }
    }
    k.add(dome(oval(0.029, 0.029, 36), 0.0135, 0.01, 6), GOLD, { y: w.y - 0.03, z: w.h * 1.26, shine: 0.88 });
    k.add(shape.gem(0.009), banner, { y: w.y - 0.03, z: w.h * 1.26 + 0.0135, shine: 0.7 });
  });

  // Layered two-lame bronze & gold pauldron on left shoulder + rivets + brooch pinning the draped cape.
  k.group({ x: s.x * 1.02, y: s.y + 0.008, rz: -0.4 }, () => {
    for (let i = 1; i >= 0; i--) {
      k.add(sweep(smooth([
        { at: [0, -0.026 - i * 0.024, 0], w: 0.054, h: 0.057 },
        { at: [0, 0.002 - i * 0.022, 0], w: 0.05, h: 0.053 },
        { at: [0, 0.026 - i * 0.02, 0], w: 0.03, h: 0.032 },
      ], 10), { sides: 48, ends: ["open", 0.008] }), (_x, y) => (y < -0.02 - i * 0.022 ? PALE_GOLD : i ? BRONZE_DARK : BRONZE), { shine: 0.9, crisp: true });
    }
    for (let r = 0; r < 8; r++) {
      const a = (r / 8) * Math.PI * 2;
      k.add(new SphereGeometry(0.0042, 10, 8), PALE_GOLD, { x: Math.cos(a) * 0.053, y: -0.044, z: Math.sin(a) * 0.056, shine: 0.85 });
    }
  });
  const drapeSpine: readonly V3[] = [
    [-0.09, s.y - 0.028, c.h * 0.74],
    [-0.02, s.y + 0.012, c.h * 0.82],
    [0.05, s.y + 0.034, 0.046],
    [0.078, s.y + 0.036, 0],
    [0.05, s.y + 0.03, -0.05],
  ];
  k.add(sheet(Array.from({ length: 8 }, (_, r) => (r / 7) * 2 - 1).map((o) =>
    Array.from({ length: 13 }, (__, ci) => {
      const t = (ci / 12) * (drapeSpine.length - 1);
      const seg = Math.min(drapeSpine.length - 2, Math.floor(t));
      const p = lerp(drapeSpine[seg]!, drapeSpine[seg + 1]!, t - seg);
      return [p[0], p[1] + o * 0.012, p[2] + 0.006] as V3;
    }),
  ), 0.006), (_x, _y, z) => (z > 0.042 ? PALE_GOLD : banner), { crisp: true });
  k.add(dome(oval(0.017, 0.017, 28), 0.0075, 0.005, 4), PALE_GOLD, { x: 0.052, y: s.y + 0.033, z: 0.054, ry: 0.4, shine: 0.9 });

  cloak(k, M, {
    colour: banner,
    trim: PALE_GOLD,
    edge: 0.09,
    lining: KILT,
    wide: [0.052, 0.095],
    x: 0.055,
    long: 0.24,
    folds: 14,
    back: [c.h * 0.95, c.h + 0.045],
  });
}

function buildHandAndBracer(k: Kit, at: V3, from: V3, side: 1 | -1): void {
  const on = along(at, from);
  if (side < 0) {
    const arm = along(from, [side * M.shoulder.x, M.shoulder.y, 0]);
    for (const t of [0.38, 0.44, 0.5]) {
      k.add(sweep([
        { at: arm(t - 0.02), w: 0.042 * M.arm },
        { at: arm(t + 0.02), w: 0.042 * M.arm },
      ], { sides: 34, ends: ["open", "open"] }), PALE_GOLD, { shine: 0.88 });
    }
  }
  // Contoured bronze forearm bracer with pale-gold rolled borders and rivets.
  k.add(sweep(smooth([
    { at: on(0.8), w: 0.035 * M.arm },
    { at: on(0.55), w: 0.036 * M.arm },
    { at: on(0.24), w: 0.028 * M.arm },
  ], 14), { sides: 42, ends: [0, 0] }), BRONZE, { shine: 0.88 });
  for (const t of [0.78, 0.26]) {
    k.add(sweep([
      { at: on(t + 0.03), w: (0.032 + (t - 0.26) * 0.013) * M.arm },
      { at: on(t - 0.03), w: (0.032 + (t - 0.26) * 0.013) * M.arm },
    ], { sides: 42, ends: [0, 0] }), PALE_GOLD, { shine: 0.85 });
  }
  for (const t of [0.42, 0.62]) {
    const p = on(t);
    k.add(new SphereGeometry(0.0045, 10, 8), PALE_GOLD, { x: p[0] + side * 0.036, y: p[1], z: p[2], shine: 0.85 });
  }

  // Articulated 5-fingered hand.
  const size = 0.032;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.84, 24, 18), SKIN, { x: c * 0.3, z: d * 0.3, s: [1, 1.08, 1] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const pts = Array.from({ length: 12 }, (_, idx): Ring => {
        const t = idx / 11;
        const e = wrist + a + (b - a) * t;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.18) };
      });
      k.add(sweep(pts, { sides: 18, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(SKIN, 1.05));
    };
    [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.7, 3.9 - Math.abs(i - 1.5) * 0.14, 0.86, 0.23));
    finger(0.54, -0.35, -2.05, 0.9, 0.24, 0.15);
  });
}

function buildFootAndGreave(k: Kit, ankle: V3, knee: V3): void {
  const [ax, , az] = ankle;
  const side = Math.sign(ax) || 1;
  const on = along(ankle, knee);

  // Muscular calf behind the greave.
  k.add(sweep(smooth([
    { at: on(-0.15), w: 0.025 * M.leg },
    { at: on(0.22), w: 0.028 * M.leg },
    { at: on(0.58), w: 0.036 * M.leg },
    { at: on(0.95), w: 0.035 * M.leg },
  ], 16), { sides: 42, ends: ["open", 0] }), SKIN);

  // Strapped sandal foot with 5 sculpted toes, sole welt & crossed leather straps.
  k.group({ x: ax, y: 0, z: az, ry: side * 0.26, s: M.unit }, () => {
    const foot = smooth([
      { at: [0, 0.022, -0.034], w: 0.021, h: 0.02 },
      { at: [0, 0.026, 0.004], w: 0.026, h: 0.024 },
      { at: [0, 0.017, 0.038], w: 0.026, h: 0.014 },
    ], 16);
    k.add(sweep(foot, { sides: 36, ends: [0.007, 0.005], square: 2.5 }), SKIN);
    for (let i = -2; i <= 2; i++) {
      const tx = i * 0.0095;
      const len = 0.058 - Math.abs(i) * 0.0035;
      k.add(sweep(smooth([
        { at: [tx * 0.72, 0.014, 0.032], w: 0.0048, h: 0.0044 },
        { at: [tx * 0.94, 0.011, len], w: 0.0042, h: 0.0038 },
      ], 6), { sides: 16, ends: ["open", 0.003] }), shade(SKIN, 1.04));
    }
    k.add(sweep(smooth([
      { at: [0, 0.005, -0.038], w: 0.023, h: 0.005 },
      { at: [0, 0.005, 0.004], w: 0.029, h: 0.005 },
      { at: [0, 0.005, 0.064], w: 0.028, h: 0.0045 },
    ], 12), { sides: 22, ends: [0.006, 0.006] }), shade(LEATHER, 0.85));
    k.add(sweep(smooth([
      { at: [-0.025, 0.015, 0.022], w: 0.0045, h: 0.003 },
      { at: [0, 0.024, 0.03], w: 0.005, h: 0.003 },
      { at: [0.025, 0.015, 0.022], w: 0.0045, h: 0.003 },
    ], 12), { sides: 14, ends: [0.001, 0.001], side: [0, 1, 0] }), shade(LEATHER, 1.2));
    k.add(lathe([[0.027, 0.028], [0.028, 0.042]], 32, { ends: ["open", "open"] }), shade(LEATHER, 1.2));
  });

  // Sculpted bronze shin greaves with pale-gold trim, back lacing straps & gold poleyn knee guard.
  k.add(sweep(smooth([
    { at: on(0.18), w: 0.032 * M.leg },
    { at: on(0.6), w: 0.038 * M.leg },
    { at: on(0.92), w: 0.035 * M.leg },
  ], 16), { sides: 44, ends: ["open", 0] }), BRONZE, { shine: 0.88 });
  for (const t of [0.34, 0.56, 0.76]) {
    const p = on(t);
    k.add(shape.box(0.016, 0.006, 0.01), DARK_LEATHER, { x: p[0], y: p[1], z: p[2] - 0.036 * M.leg });
  }
  k.add(sweep([
    { at: on(0.17), w: 0.033 * M.leg },
    { at: on(0.24), w: 0.035 * M.leg },
  ], { sides: 44, ends: ["open", "open"] }), PALE_GOLD, { shine: 0.85 });
  k.add(sweep([
    { at: on(0.86), w: 0.037 * M.leg },
    { at: on(0.93), w: 0.036 * M.leg },
  ], { sides: 44, ends: ["open", "open"] }), PALE_GOLD, { shine: 0.85 });

  const out = knee[0] < 0 ? -0.46 : 0.2;
  k.add(plate([[-0.024, -0.032], [0.024, -0.032], [0.028, 0.012], [0, 0.048], [-0.028, 0.012]], 0.014, 0.0045), PALE_GOLD, {
    x: knee[0] + Math.sin(out) * 0.045,
    y: knee[1] - 0.004,
    z: knee[2] + Math.cos(out) * 0.045,
    ry: out,
    shine: 0.88,
  });
  k.add(shape.gem(0.0065), BRONZE, {
    x: knee[0] + Math.sin(out) * 0.053,
    y: knee[1] - 0.002,
    z: knee[2] + Math.cos(out) * 0.053,
    shine: 0.9,
  });
}

function buildWeapon(k: Kit, banner: number): void {
  k.group({ rx: 1.22, rz: 0 }, () => {
    k.add(sweep(smooth([
      { at: [0, -0.36, 0], w: 0.0095 },
      { at: [0, 0, 0], w: 0.0125 },
      { at: [0, 0.31, 0], w: 0.0105 },
    ], 22), { sides: 34, ends: [0.004, 0] }), WOOD);
    for (let i = -3; i <= 3; i++) {
      const y = i * 0.016;
      k.add(lathe([[0.0138, y - 0.006], [0.0148, y], [0.0138, y + 0.006]], 28, { ends: ["open", "open"] }), i % 2 ? LEATHER : DARK_LEATHER);
    }
    k.add(lathe([[0.012, 0.268], [0.02, 0.285], [0.018, 0.308]], 34), GOLD, { shine: 0.88 });
    k.add(lathe([[0.013, 0.25], [0.014, 0.268]], 28, { ends: ["open", "open"] }), banner);
    const streamRows = Array.from({ length: 8 }, (_, r) => r / 7).map((t) =>
      Array.from({ length: 6 }, (__, c) => c / 5).map((u): V3 => [
        u * (0.01 + t * 0.006) - t * 0.004,
        0.26 - t * 0.06,
        -0.012 - t * 0.016 + Math.sin(t * 4) * 0.002,
      ]),
    );
    k.add(sheet(streamRows, 0.003), banner);

    k.group({ y: 0.3, s: 1.2 }, () => {
      const head = sweep([
        { at: [0, 0.018, 0], w: 0.013, h: 0.01 },
        { at: [0, 0.052, 0], w: 0.037, h: 0.013 },
        { at: [0, 0.098, 0], w: 0.021, h: 0.008 },
        { at: [0, 0.152, 0], w: 0.0025, h: 0.0025 },
      ], { sides: 10, ends: ["open", 0.002] });
      const hp = head.getAttribute("position") as BufferAttribute;
      for (let j = 0; j < 3; j++) {
        for (const idx of [1, 4, 6, 9]) {
          const ki = j * 10 + idx;
          hp.setX(ki, hp.getX(ki) * 0.52);
          hp.setZ(ki, hp.getZ(ki) * 1.15);
        }
      }
      head.computeVertexNormals();
      k.add(head, (x) => (Math.abs(x) < 0.01 ? DARK_STEEL : STEEL_HEAD), { facet: true, shine: 0.92 });
      k.add(lathe([[0.0175, 0], [0.0145, 0.026]], 32, { ends: ["open", "open"] }), DARK_STEEL, { shine: 0.7 });
    });
    k.add(lathe([[0.014, -0.355], [0.014, -0.37], [0.002, -0.41]], 28), BRONZE, { shine: 0.85 });
  });
}

function buildShield(k: Kit, f: Fit): void {
  strapped(k, f, 0.35, -0.55, () => {
    const arc = Array.from({ length: 65 }, (_, i): [number, number] => {
      const a = Math.PI * (0.86 + (i / 64) * 1.28);
      return [Math.cos(a) * 0.132, Math.sin(a) * 0.132];
    });
    const inner: [number, number][] = [[0.066, 0.036], [0.03, 0.012], [0, 0.044], [-0.03, 0.012], [-0.066, 0.036]];
    const outline = [...arc, ...inner];
    const small = outline.map(([x, y]): [number, number] => [x * 0.84, y * 0.86 - 0.006]);
    k.group({ y: 0.035 }, () => {
      k.add(plate(outline, 0.016, 0.005), (_x, _y, _z, n) => (n.z < -0.7 ? shade(f.banner, 0.85) : BRONZE), { z: 0.004, shine: 0.9 });
      k.add(plate(small, 0.014, 0.003), f.banner, { z: 0.013 });
      k.add(sweep([{ at: [0, -0.055, 0.003], w: 0.007 }, { at: [0, -0.055, -0.012], w: 0.007 }, { at: [0, 0.005, 0.003], w: 0.007 }], { sides: 14, ends: ["open", "open"] }), DARK_LEATHER);

      k.add(dome(oval(0.038, 0.038, 44), 0.025, 0.008, 6), PALE_GOLD, { y: -0.052, z: 0.018, shine: 0.9 });
      k.add(shape.gem(0.0115), BRONZE, { y: -0.052, z: 0.042, s: [1, 1, 0.55], shine: 0.9 });
      for (let i = 0; i < 13; i++) {
        const a = Math.PI * (0.94 + (i / 12) * 1.12);
        k.add(new SphereGeometry(0.0042, 12, 8), PALE_GOLD, { x: Math.cos(a) * 0.121, y: Math.sin(a) * 0.121, z: 0.021, shine: 0.85 });
      }
      both((s) => k.add(new SphereGeometry(0.0095, 18, 12), PALE_GOLD, { x: s * 0.082, y: -0.03, z: 0.021, shine: 0.85 }));
    });
  });
}

function buildAstrid(k: Kit, banner: number): void {
  const reach = M.upper + M.fore;
  const twist = STANCE.twist;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -twist);
  const hintL = turned(STANCE.elbowL, -twist);
  const left = elbow([M.shoulder.x, M.shoulder.y, 0], hands.L, M.upper, M.fore, hintL);
  const seen = (from: V3, to: V3): V3 => turned([(to[0] - from[0]) / M.unit, (to[1] - from[1]) / M.unit, (to[2] - from[2]) / M.unit], twist);
  const fit: Fit = {
    m: M,
    banner,
    handR: hands.R,
    handL: hands.L,
    dress: { tunic: BRONZE, sleeve: SKIN, cuff: SKIN, legs: SKIN, boots: BRONZE, belt: LEATHER },
    skin: SKIN,
    foreL: seen(left.end, left.mid),
    shaft: seen(hands.R, hands.L),
    trunk: -twist * 0.3,
    twoHands: false,
  };

  both((side) => {
    const foot = side > 0 ? FEET.L : FEET.R;
    const hip: V3 = [side * M.hip.x, M.hip.y, 0];
    const { mid, end } = elbow(hip, [foot.x, 0.04 * M.unit, foot.z], M.thigh, M.shin, foot.knee);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      k.add(sweep(smooth([
        { at: lerp(hip, mid, -0.05), w: 0.043 * M.leg },
        { at: lerp(hip, mid, 0.35), w: 0.044 * M.leg },
        { at: lerp(hip, mid, 0.72), w: 0.038 * M.leg },
        { at: lerp(hip, mid, 1.05), w: 0.034 * M.leg },
      ], 40), { sides: 64, ends: ["open", 0.014] }), SKIN);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFootAndGreave(k, end, mid));
    });
  });

  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k)));
    k.group({ ry: twist }, () => {
      buildChestGear(k, banner);
      k.group({ ry: -twist }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k, banner)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: () => void): void => {
        const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, 0];
        const { mid, end } = elbow(shoulder, hand, M.upper, M.fore, hint);
        const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * M.arm });
        const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * M.arm });
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);
        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              k.add(sweep(smooth([
                up(-0.16, 0.029),
                up(0.2, 0.0385),
                up(0.86, 0.03),
                down(0.15, 0.0305),
                down(0.42, 0.0315),
                down(0.82, 0.024),
              ], 48), { sides: 60, ends: [0.014 * M.arm, "open"] }), SKIN);
            });
            buildHandAndBracer(k, end, mid, side);
            hold();
          });
        });
      };

      buildArm(-1, hands.R, hintR, () => {
        k.part("weapon", hands.R, () => k.group({ x: hands.R[0], y: hands.R[1], z: hands.R[2], ry: -twist, s: M.unit }, () => buildWeapon(k, banner)));
      });
      buildArm(1, hands.L, hintL, () => {
        k.group({ x: hands.L[0], y: hands.L[1], z: hands.L[2], ry: -twist, s: M.unit }, () => buildShield(k, fit));
      });
    });
  });
}

export const astrid: Finished = {
  gait: ordinary.gait,
  build: (k, banner) => buildAstrid(k, banner),
};
