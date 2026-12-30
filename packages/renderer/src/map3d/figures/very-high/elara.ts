// Very-high-detail Elara, the bard: sculpted face with eyelashes and helical copper curls,
// broad cavalier hat with gold filigree brooch, gem and multi-frond feather plume, crimson doublet
// with woven gold lacing, eyelets and pleated peplum, physically fluted slashed puffed sleeves,
// lace wrist ruffles and flared leather gauntlets, tall cuffed boots with spur rowels and ankle
// buckles, 13-stave ribbed lute with carved gold rosette, frets, strings and tuning pegs, and
// swept-hilt rapier with scabbard.
import { BufferAttribute, SphereGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, mix } from "../body";
import type { Finished } from "../finished";
import { byCell, gaze, hair, visage } from "../hero-form";
import { person, strand } from "../hero-kit-14";
import { both, CREAM, DARK_LEATHER, type Fit, GOLD, type Measures, shade } from "../soldier";
import { ELARA } from "../elara";

const SKIN = 0xf2c6a2;
const HAIR = 0xb8492a;
const CRIMSON = 0xa8324a;
const BOOT = 0xa06c40;
const LUTE = 0xd9a45a;

const MEASURES = person({
  s: 1.18,
  legs: 1.14,
  torso: 1,
  shoulder: 0.081,
  chest: [0.074, 0.06],
  waist: [0.053, 0.044],
  hip: 0.042,
  head: 0.068,
  arm: 0.84,
  leg: 0.95,
  reach: 0.98,
  neck: 0.108,
});

const STANCE = {
  twist: 0.42,
  handR: [-0.3, -0.36, 0.74] as V3,
  handL: [0.62, -0.42, -0.1] as V3,
  elbowR: [-0.8, -0.7, -0.2] as V3,
  elbowL: [1, 0.2, -0.8] as V3,
  feet: { left: -0.05, right: 0.06 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

function buildHead(k: Kit, m: Measures, banner: number): void {
  inHead(k, m, () => {
    // Smooth sculpted face + neck.
    visage(k, SKIN, 0.8);
    k.add(sweep([
      { at: [0, -0.132, -0.012], w: 0.03 },
      { at: [0, -0.05, -0.006], w: 0.027 },
    ], { sides: 36, ends: ["open", "open"] }), shade(SKIN, 0.88));
    // Slender sculpted nose.
    k.add(sweep(smooth([
      { at: [0, 0.01, 0.061], w: 0.0045 },
      { at: [0, -0.012, 0.0725], w: 0.0072 },
      { at: [0, -0.024, 0.069], w: 0.0096, h: 0.0072 },
    ], 18), { sides: 24, ends: ["open", 0.003] }), shade(SKIN, 0.95));
    // Sculpted parted red lips.
    k.add(sweep(smooth([
      { at: [-0.014, -0.0455, 0.0525], w: 0.0018 },
      { at: [-0.005, -0.045, 0.057], w: 0.004 },
      { at: [0, -0.0465, 0.058], w: 0.0046 },
      { at: [0.005, -0.045, 0.057], w: 0.004 },
      { at: [0.014, -0.0455, 0.0525], w: 0.0018 },
    ], 12), { sides: 14, ends: [0.001, 0.001], side: [0, 1, 0] }), 0xc0564e);

    both((s) => {
      gaze(k, s, [0.028, -0.001, 0.0585], 0.0144, 0x2f7a4c, { tall: 1.18 });
      // Upper eyelashes & delicate arched brows.
      k.add(sweep(smooth([
        { at: [s * 0.014, 0.0135, 0.066], w: 0.0032 },
        { at: [s * 0.029, 0.0185, 0.0625], w: 0.0048 },
        { at: [s * 0.046, 0.0095, 0.05], w: 0.0022 },
      ], 12), { sides: 12, ends: [0.001, 0.003], side: [0, 1, 0] }), 0x33211d);
      k.add(sweep(smooth([
        { at: [s * 0.011, 0.023, 0.066], w: 0.0032 },
        { at: [s * 0.029, 0.03, 0.063], w: 0.0038 },
        { at: [s * 0.05, 0.025, 0.047], w: 0.0022 },
      ], 12), { sides: 12, ends: [0.002, 0.002], side: [0, 1, 0] }), shade(HAIR, 0.8));
      // Sculpted ears with gold drop earrings & rosy cheeks.
      k.add(new SphereGeometry(0.016, 22, 16), shade(SKIN, 0.94), { x: s * 0.067, y: -0.008, z: -0.002, s: [0.5, 1.1, 0.8] });
      k.add(new SphereGeometry(0.0055, 16, 12), GOLD, { x: s * 0.068, y: -0.026, z: 0.004, shine: 0.85 });
      k.add(new SphereGeometry(0.011, 16, 12), 0xe58f7c, { x: s * 0.0405, y: -0.026, z: 0.0465, s: [1, 0.62, 0.25], ry: s * 0.72 });
    });

    // Multi-layered wavy copper hair cascading down shoulders + helical spiral ringlets + fringe.
    hair(k, [
      { at: [0, -0.205, -0.052], w: 0.054, h: 0.02 },
      { at: [0, -0.132, -0.058], w: 0.089, h: 0.035 },
      { at: [0, -0.06, -0.042], w: 0.079, h: 0.045 },
      { at: [0, 0.0, -0.022], w: 0.074, h: 0.054 },
      { at: [0, 0.06, -0.006], w: 0.064, h: 0.066 },
    ], HAIR, { sides: 112, steps: 48, depth: 0.12, tips: 0.036, light: 1.2 });
    both((s) => {
      const curlPts: Ring[] = Array.from({ length: 36 }, (_, i) => {
        const t = i / 35;
        const a = t * Math.PI * 2.5;
        return {
          at: [
            s * (0.034 + 0.042 * Math.sin(t * Math.PI * 0.65) + Math.cos(a) * 0.008 * t),
            0.044 - t * 0.198,
            0.056 - t * 0.036 + Math.sin(a) * 0.01 * t,
          ] as V3,
          w: (0.014 + Math.sin(t * Math.PI) * 0.007) * (1 - t * 0.65),
        };
      });
      k.add(sweep(curlPts, { sides: 22, ends: [0.004, 0.003], side: [0, 0, 1] }), shade(HAIR, 1.12));
      k.add(new SphereGeometry(0.0074, 18, 14), GOLD, { x: s * 0.072, y: -0.036, z: 0.036, shine: 0.85 });
    });
    strand(k, [[-0.02, 0.048, 0.062], [0.014, 0.04, 0.069], [0.044, 0.02, 0.058], [0.054, -0.004, 0.05]], [0.01, 0.0145, 0.011, 0.002], HAIR, { side: [0, 1, 0], sides: 18 });

    // Broad cavalier hat in owner's colour with upturned brim, gold hatband, brooch & lush layered ostrich plume.
    k.group({ y: 0.044, z: -0.012, rx: -0.14, rz: -0.16 }, () => {
      const brim = (r: number, low: number): V3[] => Array.from({ length: 161 }, (_, i) => {
        const a = (i / 160) * Math.PI * 2;
        const up = Math.max(0, -Math.sin(a)) ** 1.6;
        return [Math.sin(a) * r * (1 - up * 0.2), low + up * (r - 0.07) * 1.05 - Math.cos(a) * 0.004, Math.cos(a) * r * 1.02];
      });
      k.add(sheet(
        Array.from({ length: 11 }, (_, i) => {
          const t = i / 10;
          const r = 0.074 + (0.142 - 0.074) * t;
          const low = 0.004 * (1 - t) ** 1.5 + (t > 0.7 ? (t - 0.7) * 0.006 : 0);
          return brim(r, low);
        }),
        0.007,
      ), (x, _y, z) => {
        const edge = Math.hypot(x, z) > 0.132;
        return edge ? shade(banner, 0.82) : banner;
      });
      k.add(sweep(brim(0.141, 0.002).map((at) => ({ at, w: 0.0042, h: 0.0042 })), { sides: 16, ends: ["open", "open"], side: [0, 1, 0] }), GOLD, { shine: 0.72 });

      // Crown & embossed gold hatband with buckle.
      k.add(sweep(smooth([
        { at: [0, -0.002, 0], w: 0.077, h: 0.077 },
        { at: [0, 0.018, 0], w: 0.076, h: 0.076 },
        { at: [0, 0.038, -0.001], w: 0.072, h: 0.072 },
        { at: [0, 0.056, -0.002], w: 0.062, h: 0.062 },
        { at: [0, 0.068, -0.002], w: 0.044, h: 0.044 },
      ], 32), { sides: 96, ends: ["open", 0.01] }), banner);
      k.add(lathe([[0.079, 0.003], [0.0825, 0.008], [0.0825, 0.019], [0.078, 0.025]], 96, { ends: ["open", "open"] }), GOLD, { shine: 0.78 });

      // Lush layered ostrich plume: curved quill + wide wavy feather web with natural notched barb edges + secondary plumelet.
      const plumeSpine = smooth([
        { at: [-0.07, 0.02, 0.036], w: 0.005 },
        { at: [-0.086, 0.078, 0.024], w: 0.0045 },
        { at: [-0.089, 0.132, -0.018], w: 0.0038 },
        { at: [-0.076, 0.15, -0.08], w: 0.003 },
        { at: [-0.052, 0.125, -0.14], w: 0.0022 },
        { at: [-0.032, 0.082, -0.184], w: 0.0012 },
      ], 56);
      k.add(sweep(plumeSpine, { sides: 16, ends: ["open", 0.001], side: [1, 0, 0] }), 0xefe0bc);
      const webCols = Array.from({ length: 15 }, (_, i) => -1 + (i / 14) * 2);
      const webRows = plumeSpine.map(({ at: [x, y, z] }, i) => {
        const t = i / (plumeSpine.length - 1);
        const notch = i > 4 && i < plumeSpine.length - 4 ? (i % 2 ? 1.05 : 0.86) : 1;
        const w = (0.006 + Math.sin(t * Math.PI * 0.92) * 0.044) * notch;
        return webCols.map((a): V3 => [
          x + a * w,
          y - Math.abs(a) ** 1.3 * w * 0.42 + (Math.abs(a) > 0.8 ? (i % 2 ? 0.003 : -0.003) : 0),
          z + (a === 0 ? 0.004 : -Math.abs(a) * 0.007),
        ]);
      });
      k.add(sheet(webRows, 0.0045), (x) => (x < -0.09 ? shade(CREAM, 0.94) : CREAM), { thin: 0.35 });
      const subSpine = smooth([
        { at: [-0.07, 0.02, 0.034], w: 0.003 },
        { at: [-0.084, 0.068, 0.014], w: 0.003 },
        { at: [-0.082, 0.104, -0.026], w: 0.002 },
        { at: [-0.066, 0.104, -0.074], w: 0.001 },
      ], 32);
      const subCols = Array.from({ length: 9 }, (_, i) => -1 + (i / 8) * 2);
      const subRows = subSpine.map(({ at: [x, y, z] }, i) => {
        const t = i / (subSpine.length - 1);
        const w = (0.004 + Math.sin(t * Math.PI) * 0.028) * (i % 2 ? 1.05 : 0.88);
        return subCols.map((a): V3 => [x + a * w * 0.9, y - Math.abs(a) * w * 0.35 - 0.006, z - Math.abs(a) * 0.005]);
      });
      k.add(sheet(subRows, 0.0035), shade(CREAM, 0.92), { thin: 0.35 });

      // Ornate filigree gold hatpin brooch with crimson ruby cabochon.
      k.add(plate(Array.from({ length: 32 }, (_, i) => [Math.cos(i * (Math.PI / 16)) * (i % 2 ? 0.014 : 0.019), Math.sin(i * (Math.PI / 16)) * (i % 2 ? 0.014 : 0.019)] as [number, number]), 0.009, 0.003), GOLD, { x: -0.078, y: 0.018, z: 0.03, ry: -1.1, shine: 0.85 });
      k.add(new SphereGeometry(0.0085, 22, 16), CRIMSON, { x: -0.081, y: 0.018, z: 0.032, ry: -1.1, s: [1, 1, 0.6], shine: 0.9 });
    });
  });
}

function buildTrunk(k: Kit, m: Measures): void {
  const { waist: w, chest: c, shoulder: s, unit: u } = m;
  const n = 96;
  // Sculpted crimson doublet with pleated flared peplum skirt and gold trim border.
  const doubletRings = smooth([
    { at: [0, w.y - 0.076 * u, 0], w: w.w * 1.74, h: w.h * 1.8 },
    { at: [0, w.y - 0.064 * u, 0], w: w.w * 1.68, h: w.h * 1.74 },
    { at: [0, w.y - 0.03 * u, 0], w: w.w * 1.36, h: w.h * 1.36 },
    { at: [0, w.y + 0.006, 0], w: w.w, h: w.h },
    { at: [0, c.y - 0.022 * u, 0.003], w: c.w * 0.86, h: c.h * 0.88 },
    { at: [0, c.y + 0.006 * u, 0.008], w: c.w, h: c.h * 1.1 },
    { at: [0, s.y - 0.004, 0], w: c.w * 0.97, h: c.h * 0.84 },
    { at: [0, s.y + 0.032 * u, 0], w: 0.035 * u, h: 0.032 * u },
  ], 56);
  const g = sweep(doubletRings, { sides: n, ends: ["open", "open"], square: 2.15 });
  const p = g.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const [px, py, pz] = [p.getX(i), p.getY(i), p.getZ(i)];
    if (py < w.y) {
      const t = Math.min(1, (w.y - py) / (0.076 * u));
      const a = Math.atan2(pz, px);
      const fold = 1 + 0.085 * t * Math.cos(a * 10);
      p.setXYZ(i, px * fold, py, pz * fold);
    }
  }
  g.computeVertexNormals();
  k.add(g, (x, y, z) => {
    if (y < w.y - 0.066 * u) return GOLD;
    if (z > 0.03 && Math.abs(x) < 0.011 && y > w.y + 0.006 && y < s.y - 0.01) return CREAM;
    return CRIMSON;
  }, { crisp: true });

  // Criss-cross cylindrical gold lacing cords + eyelet rings down the front bodice.
  for (let i = 0; i < 4; i++) {
    const ly = w.y + (0.016 + i * 0.019) * u;
    const lz = w.h * (1.07 + i * 0.13);
    const lx = 0.013 * u;
    k.add(sweep([{ at: [-lx, ly - 0.005, lz], w: 0.0022 }, { at: [lx, ly + 0.005, lz + 0.002], w: 0.0022 }], { sides: 12 }), GOLD, { shine: 0.8 });
    k.add(sweep([{ at: [lx, ly - 0.005, lz], w: 0.0022 }, { at: [-lx, ly + 0.005, lz + 0.002], w: 0.0022 }], { sides: 12 }), GOLD, { shine: 0.8 });
    both((side) => k.add(new SphereGeometry(0.0038, 12, 8), GOLD, { x: side * lx, y: ly, z: lz, shine: 0.85 }));
  }

  // Two-layered pleated scalloped white lace collar.
  both((side) => {
    const pts = [
      [[0.003, 0.004, 0.056], [0.009, -0.005, 0.0585], [0.015, -0.014, 0.061], [0.02, -0.02, 0.063], [0.024, -0.026, 0.065], [0.028, -0.031, 0.066], [0.032, -0.036, 0.067], [0.0365, -0.03, 0.0645], [0.041, -0.024, 0.062], [0.045, -0.019, 0.059], [0.049, -0.014, 0.056], [0.052, -0.011, 0.054], [0.055, -0.008, 0.052]],
      [[0.004, 0.016, 0.048], [0.0085, 0.015, 0.0495], [0.013, 0.014, 0.051], [0.017, 0.013, 0.0515], [0.021, 0.012, 0.052], [0.025, 0.011, 0.052], [0.029, 0.01, 0.052], [0.0325, 0.0105, 0.05], [0.036, 0.011, 0.048], [0.039, 0.0115, 0.0455], [0.042, 0.012, 0.043], [0.044, 0.012, 0.0405], [0.046, 0.012, 0.038]],
      [[0.004, 0.028, 0.04], [0.0075, 0.029, 0.0395], [0.011, 0.03, 0.039], [0.015, 0.03, 0.0385], [0.019, 0.03, 0.038], [0.0225, 0.0305, 0.037], [0.026, 0.031, 0.036], [0.028, 0.031, 0.0345], [0.03, 0.031, 0.033], [0.032, 0.0305, 0.031], [0.034, 0.03, 0.029], [0.035, 0.03, 0.0275], [0.036, 0.03, 0.026]],
    ].map((r) => r.map(([x, y, z]): V3 => [side * x! * u, s.y + y! * u, z! * u]));
    k.add(sheet(side > 0 ? pts : pts.map((r) => r.reverse()), 0.0045), CREAM);
  });

  // Stitched diagonal leather belt, open-frame gold buckle, loose belt tongue & leather hip pouch.
  k.add(lathe([[0.99, -0.012 * u], [1.07, -0.008 * u], [1.07, 0.008 * u], [0.99, 0.012 * u]], 64, { ends: ["open", "open"], square: 2.2 }), (_x, y) => (Math.abs(y) > 0.008 * u ? DARK_LEATHER : 0x7d5034), { y: w.y - 0.012, rz: 0.12, s: [w.w * 1.13, 1, w.h * 1.15] });
  const bz = w.h * 1.25;
  for (const [bw, bh, bx, by] of [[0.034, 0.005, 0, 0.014], [0.034, 0.005, 0, -0.014], [0.005, 0.028, 0.014, 0], [0.005, 0.028, -0.014, 0], [0.016, 0.004, 0.006, 0]] as const) {
    k.add(shape.box(bw * u, bh * u, 0.008), GOLD, { x: bx * u, y: w.y - 0.012 + by * u, z: bz, shine: 0.85 });
  }
  k.add(sheet([
    [[0.018, w.y - 0.01, bz], [0.032, w.y - 0.01, bz - 0.002]],
    [[0.024, w.y - 0.044, bz + 0.008], [0.037, w.y - 0.042, bz + 0.005]],
    [[0.026, w.y - 0.072, bz + 0.016], [0.034, w.y - 0.068, bz + 0.014]],
  ], 0.0035), 0x7d5034);
  k.group({ x: -w.w * 0.92, y: w.y - 0.026, z: w.h * 0.84, ry: -0.7 }, () => {
    k.add(sweep([
      { at: [0, -0.02, 0], w: 0.016, h: 0.01 },
      { at: [0, 0, 0], w: 0.018, h: 0.012 },
      { at: [0, 0.016, 0], w: 0.014, h: 0.009 },
    ], { sides: 28, square: 2.8, ends: [0.003, 0.002] }), 0x7d5034);
    k.add(plate([[-0.016, 0.014], [-0.013, -0.004], [0, -0.01], [0.013, -0.004], [0.016, 0.014]], 0.004), DARK_LEATHER, { z: 0.012 });
    k.add(new SphereGeometry(0.0045, 14, 10), GOLD, { y: -0.006, z: 0.016, shine: 0.82 });
  });
}

/** 13-stave ribbed Renaissance lute with carved gold rosette, frets, strings, bridge and tuning pegs. */
function buildLute(k: Kit): void {
  const bellyRings: Ring[] = smooth([
    { at: [0, -0.115, 0], w: 0.03, h: 0.014 },
    { at: [0, -0.085, 0], w: 0.072, h: 0.032 },
    { at: [0, -0.03, 0], w: 0.084, h: 0.038 },
    { at: [0, 0.03, 0], w: 0.06, h: 0.03 },
    { at: [0, 0.08, 0], w: 0.022, h: 0.014 },
  ], 56);
  const g = sweep(bellyRings, { sides: 112, ends: [0.012, "open"] });
  k.add(g, (x, _y, z) => {
    if (z >= -0.004) {
      const a = Math.atan2(x, z);
      const rib = Math.floor(a * 6.5 + 12) % 2;
      return rib ? 0xa2683a : 0x87522c;
    }
    return Math.abs(x) > 0.074 ? 0x87522c : LUTE;
  }, { crisp: true });

  // Soundhole bezel, dark soundwell & carved gold filigree rosette.
  k.add(lathe([[0.024, -0.004], [0.028, 0], [0.024, 0.004]], 64, { ends: [0, 0] }), GOLD, { y: -0.026, z: -0.038, rx: Math.PI / 2, shine: 0.72 });
  k.add(shape.cylinder(0.021, 0.021, 0.005, 48), 0x3b2419, { y: -0.026, z: -0.041, rx: Math.PI / 2 });
  for (let i = 0; i < 6; i++) {
    k.add(shape.box(0.039, 0.0024, 0.002), GOLD, { y: -0.026, z: -0.0425, rz: (i * Math.PI) / 6, shine: 0.65 });
  }
  k.add(lathe([[0.011, -0.002], [0.013, 0], [0.011, 0.002]], 36), GOLD, { y: -0.026, z: -0.0425, rx: Math.PI / 2, shine: 0.65 });

  // Dark walnut pickguard below soundhole + carved bridge with cream string pins.
  k.add(plate([[-0.03, -0.01], [0.03, -0.01], [0.022, 0.01], [-0.022, 0.01]], 0.003), 0x6b4024, { y: -0.06, z: -0.038 });
  k.add(shape.box(0.064, 0.011, 0.011), 0x7a4a2c, { y: -0.078, z: -0.034 });
  for (const x of [-0.018, -0.011, -0.004, 0.004, 0.011, 0.018]) {
    k.add(new SphereGeometry(0.0025, 10, 8), CREAM, { x, y: -0.078, z: -0.04 });
  }

  // Fretted fingerboard, ivory position inlays, brass frets & angled pegbox.
  k.add(shape.box(0.027, 0.175, 0.014), 0x8a5a34, { y: 0.15, z: -0.022, rx: 0.03 });
  k.add(shape.box(0.024, 0.17, 0.004), 0x3e2a1e, { y: 0.15, z: -0.029, rx: 0.03 });
  for (let i = 0; i < 10; i++) {
    k.add(shape.box(0.025, 0.0018, 0.0025), GOLD, { y: 0.072 + i * 0.016, z: -0.0315 + i * 0.0005, shine: 0.72 });
  }
  for (const y of [0.112, 0.16, 0.192]) k.add(new SphereGeometry(0.0026, 10, 8), CREAM, { y, z: -0.032 });

  k.add(shape.box(0.034, 0.07, 0.012), 0x7a4a2c, { y: 0.252, z: 0.0, rx: 0.75 });
  k.add(new SphereGeometry(0.012, 20, 14), GOLD, { y: 0.278, z: 0.026, s: [1.1, 0.8, 0.8], shine: 0.8 });
  for (const x of [-0.009, -0.0054, -0.0018, 0.0018, 0.0054, 0.009]) {
    k.add(sweep([
      { at: [x, -0.08, -0.04], w: 0.0012 },
      { at: [x, -0.02, -0.045], w: 0.0012 },
      { at: [x, 0.228, -0.032], w: 0.0012 },
    ], { sides: 8 }), CREAM);
  }
  for (const i of [0, 1, 2]) {
    both((s) => {
      k.add(shape.cylinder(0.0036, 0.0026, 0.018, 18), GOLD, { x: s * 0.021, y: 0.232 + i * 0.018, z: -0.014 + i * 0.016, rz: Math.PI / 2, shine: 0.75 });
      k.add(new SphereGeometry(0.0062, 16, 12), GOLD, { x: s * 0.029, y: 0.232 + i * 0.018, z: -0.014 + i * 0.016, shine: 0.8 });
    });
  }
}

function buildChestGear(k: Kit, f: Fit): void {
  const { m } = f;
  const u = m.unit;

  // Physically fluted slashed puffed sleeves in owner's colour and cream silk.
  both((s) => k.group({ x: s * m.shoulder.x * 1.05, y: m.shoulder.y - 0.012 * u, rz: s * 0.5 }, () => {
    const n = 80;
    const puff = sweep(smooth([
      { at: [0, -0.045 * u, 0], w: 0.029 * u },
      { at: [0, -0.026 * u, 0], w: 0.052 * u },
      { at: [0, 0.006 * u, 0], w: 0.055 * u },
      { at: [0, 0.036 * u, 0], w: 0.035 * u },
    ], 36), { sides: n, ends: ["open", 0.006] });
    const pp = puff.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < pp.count; i++) {
      const col = i % n;
      const [px, py, pz] = [pp.getX(i), pp.getY(i), pp.getZ(i)];
      const bulge = col % 10 < 5 ? 1.09 : 0.87;
      pp.setXYZ(i, px * bulge, py, pz * bulge);
    }
    puff.computeVertexNormals();
    k.add(puff, byCell(n, (_j, i) => (i % 10 < 5 ? f.banner : CREAM)));
    k.add(lathe([[0.028 * u, -0.047 * u], [0.032 * u, -0.043 * u], [0.029 * u, -0.039 * u]], 48, { ends: ["open", "open"] }), GOLD, { shine: 0.8 });
  }));

  // Lute strapped across her back + leather strap with gold buckle.
  k.group({ x: -0.004, y: m.chest.y + 0.012, z: -m.chest.h - 0.042 * u, rz: -0.62, s: u * 1.16 }, () => buildLute(k));
  const y0 = m.shoulder.y + 0.022;
  k.add(sweep(smooth([
    { at: [m.chest.w * 0.72, y0, 0], w: 0.013, h: 0.005 },
    { at: [m.chest.w * 0.5, m.chest.y + 0.03, m.chest.h * 1.08], w: 0.013, h: 0.005 },
    { at: [0, m.chest.y - 0.022, m.chest.h * 1.16], w: 0.013, h: 0.005 },
    { at: [-m.waist.w * 0.9, m.waist.y + 0.016, m.waist.h * 0.72], w: 0.013, h: 0.005 },
  ], 24), { sides: 20, side: [0.6, 0.8, 0] }), 0x8a5a38);
  k.add(shape.box(0.018, 0.014, 0.008), GOLD, { x: m.chest.w * 0.25, y: m.chest.y + 0.004, z: m.chest.h * 1.14, rz: 0.5, shine: 0.8 });

  // Rapier scabbard on her left hip with gold locket, chape & belt hanger straps.
  k.add(sweep(smooth([
    { at: [m.waist.w * 1.2, m.waist.y - 0.012, 0.05], w: 0.012 },
    { at: [m.waist.w * 1.48, m.waist.y - 0.072, -0.055], w: 0.0095 },
    { at: [m.waist.w * 1.75, m.waist.y - 0.13, -0.16], w: 0.007 },
  ], 20), { sides: 32, ends: [0.004, 0.01] }), (_x, _y, z) => (z > 0.025 || z < -0.125 ? GOLD : 0x7d5034), { shine: 0.5 });
  k.add(sweep([
    { at: [m.waist.w * 1.15, m.waist.y - 0.005, 0.04], w: 0.005, h: 0.003 },
    { at: [m.waist.w * 1.26, m.waist.y - 0.022, 0.032], w: 0.005, h: 0.003 },
  ], { sides: 14 }), DARK_LEATHER);
}

function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const size = 0.0265 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.8, 22, 16), 0xb98556, { x: c * 0.28, z: d * 0.28, s: [1, 1.05, 1] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const pts = [0, 0.15, 0.3, 0.48, 0.65, 0.82, 1].map((t, idx): Ring => {
        const e = wrist + a + (b - a) * t;
        const kn = idx === 2 || idx === 4 ? 1.18 : 0.92;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.18) * kn };
      });
      k.add(sweep(pts, { sides: 16, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(0xb98556, 1.04));
    };
    [-0.64, -0.22, 0.22, 0.62].forEach((y, i) => finger(y, 0.65, 3.85 - Math.abs(i - 1.5) * 0.14, 0.84, 0.21));
    finger(0.52, -0.35, -2.0, 0.88, 0.22, 0.14);
  });

  // Flared leather gauntlets with rolled gold cuff piping & ruffled cream lace under-cuff.
  const cuffG = sweep([
    { at: mix(at, from, 0.64), w: 0.044 },
    { at: mix(at, from, 0.56), w: 0.04 },
    { at: mix(at, from, 0.4), w: 0.028 },
    { at: mix(at, from, 0.22), w: 0.024 },
  ], { sides: 48, ends: [-0.006, "open"] });
  k.add(cuffG, 0xb98556);
  k.add(sweep([
    { at: mix(at, from, 0.65), w: 0.045 },
    { at: mix(at, from, 0.6), w: 0.043 },
  ], { sides: 48, ends: ["open", "open"] }), GOLD, { shine: 0.75 });
  k.add(sweep([
    { at: mix(at, from, 0.68), w: 0.041 },
    { at: mix(at, from, 0.58), w: 0.032 },
  ], { sides: 36, ends: ["open", "open"] }), CREAM);
}

function buildFoot(k: Kit, m: Measures, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  // Tall thigh-high cavalier boots with ankle creases, folded cuff, brass buckle & spur rowel.
  k.add(sweep(smooth([
    { at: [x, y - 0.012, z], w: 0.0245 },
    { at: mix(ankle, knee, 0.14), w: 0.0268 },
    { at: mix(ankle, knee, 0.26), w: 0.0255 },
    { at: mix(ankle, knee, 0.52), w: 0.035 },
    { at: mix(ankle, knee, 0.85), w: 0.032 },
    { at: mix(ankle, knee, 1.12), w: 0.036 },
  ], 48), { sides: 64, ends: ["open", 0.01] }), BOOT);
  k.add(sweep([
    { at: mix(ankle, knee, 0.83), w: 0.053 },
    { at: mix(ankle, knee, 0.94), w: 0.05 },
    { at: mix(ankle, knee, 1.14), w: 0.041 },
  ], { sides: 48, ends: ["open", 0] }), shade(BOOT, 1.22));
  k.add(shape.box(0.012, 0.012, 0.006), GOLD, { x: x + Math.sign(x) * 0.021, y: y + 0.018, z: z + 0.016, ry: Math.sign(x) * 0.7, shine: 0.82 });
  k.add(shape.cone(0.0045, 0.022, 18), GOLD, { x, y: y - 0.008, z: z - 0.034, rx: -Math.PI / 2, shine: 0.82 });
  k.add(shape.gem(0.007), GOLD, { x, y: y - 0.008, z: z - 0.044, s: [0.4, 1.1, 1.1], shine: 0.85 });

  // Sculpted boot foot, welted sole & stacked heel.
  k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.22, s: m.unit }, () => {
    const footRings = smooth([
      { at: [0, 0.026, -0.024], w: 0.019, h: 0.02 },
      { at: [0, 0.027, 0.004], w: 0.024, h: 0.023 },
      { at: [0, 0.016, 0.036], w: 0.022, h: 0.016 },
      { at: [0, 0.013, 0.052], w: 0.017, h: 0.012 },
    ], 24);
    k.add(sweep(footRings, { sides: 40, ends: [0.008, 0.012] }), shade(BOOT, 0.88));
    k.add(sweep(footRings.map(({ at, w }) => ({ at: [0, 0.004, at[2] * 1.03] as V3, w: w * 1.08, h: 0.004 })), { sides: 20, ends: [0.004, 0.008] }), DARK_LEATHER);
    k.add(shape.box(0.024, 0.022, 0.018), 0x6b4a34, { y: 0.01, z: -0.024 });
  });
}

function buildWeapon(k: Kit): void {
  // Ornate swept-hilt rapier.
  k.group({ rx: 0.62, rz: 0.12 }, () => {
    k.add(sweep(smooth([
      { at: [0, 0.035, 0], w: 0.0125, h: 0.0068 },
      { at: [0, 0.14, 0], w: 0.011, h: 0.0062 },
      { at: [0, 0.27, 0], w: 0.009, h: 0.0052 },
      { at: [0, 0.36, 0], w: 0.0055, h: 0.0038 },
      { at: [0, 0.408, 0], w: 0.0015, h: 0.0015 },
    ], 18), { sides: 8 }), 0xdde5ec, { facet: true, shine: 0.95 });

    k.add(lathe([[0.042, 0.022], [0.038, 0.036], [0.014, 0.046]], 64, { ends: ["open", 0] }), GOLD, { shine: 0.85 });
    k.add(lathe([[0.014, 0.044], [0.036, 0.034], [0.04, 0.022]].reverse() as [number, number][], 56, { ends: [0, "open"] }), shade(GOLD, 0.78), { shine: 0.6 });

    k.add(sweep(smooth([
      { at: [0, 0.026, 0.038], w: 0.0042 },
      { at: [0, 0.006, 0.046], w: 0.0042 },
      { at: [0, -0.022, 0.042], w: 0.0042 },
      { at: [0, -0.046, 0.012], w: 0.0042 },
    ], 20), { sides: 20 }), GOLD, { shine: 0.85 });
    both((s) => {
      k.add(sweep(smooth([
        { at: [s * 0.014, 0.028, 0.014], w: 0.0032 },
        { at: [s * 0.036, 0.016, 0.032], w: 0.0032 },
        { at: [s * 0.012, 0.004, 0.042], w: 0.0032 },
      ], 16), { sides: 16 }), GOLD, { shine: 0.85 });
      k.add(sweep(smooth([
        { at: [s * 0.018, 0.032, 0.008], w: 0.0028 },
        { at: [s * 0.038, 0.044, 0.016], w: 0.0028 },
        { at: [s * 0.02, 0.036, -0.014], w: 0.0028 },
      ], 16), { sides: 16 }), GOLD, { shine: 0.82 });
      k.add(new SphereGeometry(0.0075, 18, 14), GOLD, { x: s * 0.052, y: 0.03, shine: 0.85 });
    });
    k.add(sweep([
      { at: [-0.052, 0.03, 0], w: 0.0045 },
      { at: [0, 0.03, 0], w: 0.0055 },
      { at: [0.052, 0.03, 0], w: 0.0045 },
    ], { sides: 22, side: [0, 0, 1] }), GOLD, { shine: 0.85 });

    k.add(lathe(Array.from({ length: 29 }, (_, i) => [i % 2 ? 0.0115 : 0.009, -0.04 + i * 0.0026] as const), 36, { ends: ["open", "open"] }), (_x, y) => (Math.round((y + 0.04) / 0.0026) % 2 ? 0x6b4a34 : DARK_LEATHER));
    k.add(new SphereGeometry(0.0145, 32, 22), GOLD, { y: -0.052, s: [0.95, 1.15, 0.95], shine: 0.85 });
    k.add(new SphereGeometry(0.006, 16, 12), CRIMSON, { y: -0.064, shine: 0.88 });
  });
}

function buildElara(k: Kit, banner: number): void {
  const m = MEASURES;
  const reach = m.upper + m.fore;
  const twist = STANCE.twist;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -twist);
  const hintL = turned(STANCE.elbowL, -twist);
  const left = elbow([m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], hands.L, m.upper, m.fore, hintL);
  const seen = (from: V3, to: V3): V3 => turned([(to[0] - from[0]) / m.unit, (to[1] - from[1]) / m.unit, (to[2] - from[2]) / m.unit], twist);
  const fit: Fit = {
    m,
    banner,
    handR: hands.R,
    handL: hands.L,
    dress: { tunic: CRIMSON, sleeve: CREAM, cuff: CREAM, legs: CREAM, boots: BOOT, belt: 0x7d5034 },
    skin: SKIN,
    foreL: seen(left.end, left.mid),
    shaft: seen(hands.R, hands.L),
    trunk: -twist * 0.3,
    twoHands: false,
  };

  both((side) => {
    const hip: V3 = [side * m.hip.x, m.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * m.hip.x * 1.35, m.hip.y - (m.thigh + m.shin) * 0.985, forward], m.thigh, m.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      k.add(sweep(smooth([
        { at: lerp(hip, mid, 0.08), w: 0.036 * m.leg },
        { at: lerp(hip, mid, 0.45), w: 0.038 * m.leg },
        { at: lerp(hip, mid, 1.05), w: 0.031 * m.leg },
      ], 24), { sides: 44, ends: ["open", 0.015 * m.leg] }), CREAM);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, m, end, mid));
    });
  });

  k.part("chest", [0, m.waist.y, 0], () => {
    k.soft((_x, y) => (y - m.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, m)));
    k.group({ ry: twist }, () => {
      buildChestGear(k, fit);
      k.group({ ry: -twist }, () => k.part("head", [0, m.head.y - m.head.r * 1.1, m.head.z * 0.5], () => buildHead(k, m, banner)));

      const buildArm = (side: 1 | -1, handPt: V3, hint: V3, hold: (hand: V3) => void): void => {
        const shoulder: V3 = [side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0];
        const { mid, end } = elbow(shoulder, handPt, m.upper, m.fore, hint);
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / m.upper + (end[i]! - mid[i]!) / m.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * m.arm);
        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              const rings = smooth([
                { at: lerp(shoulder, mid, -0.14), w: 0.029 * m.arm },
                { at: lerp(shoulder, mid, 0.25), w: 0.036 * m.arm },
                { at: lerp(shoulder, mid, 0.85), w: 0.03 * m.arm },
                { at: lerp(mid, end, 0.2), w: 0.031 * m.arm },
                { at: lerp(mid, end, 0.5), w: 0.031 * m.arm },
                { at: lerp(mid, end, 0.82), w: 0.024 * m.arm },
              ], 56);
              k.add(sweep(rings, { sides: 64, ends: [0.014 * m.arm, "open"] }), CREAM);
            });
            buildHand(k, m, end, mid);
            hold(end);
          });
        });
      };

      buildArm(-1, hands.R, hintR, (handPt) => {
        k.part("weapon", handPt, () => k.group({ x: handPt[0], y: handPt[1], z: handPt[2], ry: -twist, s: m.unit }, () => buildWeapon(k)));
      });
      buildArm(1, hands.L, hintL, () => {});
    });
  });
}

export const elara: Finished = {
  gait: ELARA.gait,
  build: buildElara,
};
