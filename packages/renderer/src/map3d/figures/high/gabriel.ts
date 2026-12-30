// High-detail Gabriel, the Chosen (docs/art/high-detail.md): noble bare-headed paladin with swept-back auburn-gold
// hair and layered nape locks, embossed gold headband, woven golden beard with beaded ring, radiant 16-ray filigree
// halo, fluted white-and-gold cuirass with 12-ray chest sun, 3-lame sun-embossed pauldrons, diagonal owner-colour
// sash with shoulder brooch and hip tails, folded tabards with 3D sun crest, compact plated gauntlets, glowing
// riveted sun hammer, and curved knee poleyns with articulated sabatons.
import { SphereGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead } from "../body";
import type { Finished } from "../finished";
import { CREST, hair } from "../hero-form";
import { face, hoop, lock, measures } from "../heroes-17";
import { both, DARK_LEATHER, GOLD, type Measures, shade } from "../soldier";
import { gabriel as ordinary } from "../gabriel";

const SKIN = 0xd99c74;
const HAIR = 0xc9742c;
const WHITE = 0xf3efe6;
const LIGHT = 0xfff3bc;
const BELT = 0x9a6a34;

const HALF = Math.PI / 2;
const TAU = Math.PI * 2;
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

const M: Measures = measures({ unit: 1.24, legs: 1.08, trunk: 1.08, wide: 1.2, waist: 1.02, deep: 1.14, head: 1.0, arm: 1.2, leg: 1.12 });
const STANCE = {
  twist: -0.14,
  handR: [-0.44, -0.4, 0.6] as V3,
  handL: [0.06, -0.58, 0.55] as V3,
  elbowR: [-1, -0.5, -0.1] as V3,
  elbowL: [1, -0.5, 0] as V3,
  feet: { left: 0.045, right: -0.04 },
};

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    face(k, { skin: SKIN, eye: 0x3a78b0, brow: shade(HAIR, 0.8), tilt: 0.16, jaw: 1.2, nose: 1.12, neck: 0.04 });

    // Rich swept-back auburn-gold hair + flowing crest locks + layered nape hair locks + embossed gold headband.
    hair(k, [
      { at: [0, -0.125, -0.07], w: 0.05, h: 0.02 },
      { at: [0, -0.07, -0.056], w: 0.073, h: 0.038 },
      { at: [0, -0.01, -0.034], w: 0.076, h: 0.055 },
      { at: [0, 0.035, -0.014], w: 0.077, h: 0.072 },
      { at: [0, 0.078, -0.012], w: 0.062, h: 0.066 },
      { at: [0, 0.104, -0.018], w: 0.026, h: 0.032 },
    ], HAIR, { sides: 32, steps: 11, depth: 0.13, tips: 0.028, light: 1.16 });
    for (let i = -2; i <= 2; i++) {
      lock(k, [
        [i * 0.016, 0.05, 0.058 - Math.abs(i) * 0.005],
        [i * 0.021, 0.084, 0.05 - Math.abs(i) * 0.006],
        [i * 0.023, 0.106, 0.012],
        [i * 0.02, 0.103, -0.04],
        [i * 0.016, 0.07, -0.078],
      ], 0.014, i % 2 ? shade(HAIR, 1.14) : HAIR, { sides: 8, tip: 0.12 });
      // Tapered flowing nape hair locks down the back.
      lock(k, [
        [i * 0.02, -0.04, -0.064],
        [i * 0.022, -0.095, -0.074],
        [i * 0.018, -0.15, -0.08],
      ], 0.016, i % 2 ? shade(HAIR, 1.08) : HAIR, { sides: 8, tip: 0.15 });
    }
    k.add(lathe([[0.97, 0.021], [1.035, 0.027], [1.04, 0.032], [1.035, 0.037], [0.97, 0.042]], 30, { ends: ["open", "open"] }), GOLD, { z: -0.013, s: [0.079, 1, 0.084], shine: 0.88 });
    k.add(plate([[0, -0.01], [0.009, 0], [0, 0.012], [-0.009, 0]], 0.006, 0.0015), GOLD, { y: 0.031, z: 0.073, shine: 0.88 });

    // Multi-strand sweeping moustache, side whiskers & great braided golden beard with embossed gold ring.
    both((s) => {
      lock(k, [
        [s * 0.063, 0.01, 0.02],
        [s * 0.062, -0.04, 0.036],
        [s * 0.05, -0.088, 0.056],
        [s * 0.036, -0.14, 0.074],
      ], 0.023, HAIR, { sides: 10 });
      lock(k, [
        [s * 0.002, -0.032, 0.076],
        [s * 0.026, -0.043, 0.075],
        [s * 0.048, -0.07, 0.066],
        [s * 0.054, -0.1, 0.066],
      ], 0.0135, shade(HAIR, 1.2), { side: [0, 1, 0], sides: 9 });
      lock(k, [
        [s * 0.014, -0.056, 0.056],
        [s * 0.017, -0.1, 0.074],
        [s * 0.012, -0.155, 0.083],
        [s * 0.006, -0.21, 0.077],
      ], 0.017, shade(HAIR, 1.12), { sides: 9 });
    });
    lock(k, [[0, -0.056, 0.05], [0, -0.09, 0.07], [0, -0.14, 0.084], [0, -0.196, 0.082], [0, -0.228, 0.073]], 0.033, shade(HAIR, 1.06), { sides: 14 });
    k.add(lathe([[0.019, -0.01], [0.0245, -0.004], [0.0245, 0.004], [0.019, 0.01]], 18), GOLD, { y: -0.186, z: 0.082, rx: 0.1, shine: 0.88 });

    // Radiant 16-ray filigree halo behind his head (`x2`).
    k.group({ y: 0.03, z: -0.115 }, () => k.part("x2", [0, 0, 0], () => {
      k.add(hoop(0.142, 0.0074, 40), LIGHT, { glow: true });
      k.add(hoop(0.12, 0.0032, 36), 0xffd86a, { glow: true });
      for (let i = 0; i < 16; i++) {
        k.group({ rz: (i / 16) * TAU }, () => {
          k.add(sweep([
            { at: [0, 0.152, 0], w: 0.0085, h: 0.003 },
            { at: [0, i % 2 ? 0.178 : 0.204, 0], w: 0.001, h: 0.001 },
          ], { sides: 4, ends: [0, "open"] }), 0xffe08a, { glow: true });
          // Small radiant light bridge between inner and outer rings.
          k.add(shape.gem(0.0042), LIGHT, { y: 0.131, glow: true });
        });
      }
    }));
  });
}

function buildTrunk(k: Kit, m: Measures): void {
  const { waist: w, chest: c, shoulder: s, unit: u } = m;
  // 3 overlapping white-and-gold fauld lames with brass rivets.
  for (let i = 2; i >= 0; i--) {
    const [top, low] = [w.y + 0.004 - i * 0.026 * u, w.y - 0.034 * u - i * 0.026 * u];
    const grow = (t: number): number => 1 + 0.3 * ((i + t) / 3);
    k.add(sweep([
      { at: [0, low, 0], w: w.w * grow(1.05), h: w.h * grow(1.15) },
      { at: [0, low + 0.007 * u, 0], w: w.w * grow(1), h: w.h * grow(1.1) },
      { at: [0, top, 0], w: w.w * grow(0.1), h: w.h * grow(0.1) },
    ], { sides: 30, ends: ["open", "open"], square: 2.3 }), (_x, y) => (i === 2 && y < low + 0.0065 * u ? GOLD : i % 2 ? shade(WHITE, 0.92) : WHITE), { shine: 0.88, crisp: true });
    for (let j = 0; j < 14; j++) {
      const a = ((j + 0.5) / 14) * TAU;
      k.add(shape.gem(0.0038), GOLD, { x: Math.sin(a) * w.w * grow(1.0), y: low + 0.008 * u, z: Math.cos(a) * w.h * grow(1.1), shine: 0.85 });
    }
  }

  // Sculpted white plate cuirass with center ridge & back plate gold filigree seam ribs.
  const front = (x: number, z: number, y: number): number => (z > 0 && Math.abs(x) < c.w * 0.28 && y > w.y + 0.02 * u ? 1.05 : 1);
  k.add(sweep(smooth([
    { at: [0, w.y - 0.004, 0], w: w.w * 1.02, h: w.h * 1.04 },
    { at: [0, w.y + (c.y - w.y) * 0.45, 0.003 * u], w: w.w * 0.45 + c.w * 0.58, h: w.h * 0.45 + c.h * 0.74 },
    { at: [0, c.y + 0.008 * u, 0.006 * u], w: c.w * 1.05, h: c.h * 1.2 },
    { at: [0, s.y - 0.002, 0.003 * u], w: c.w * 1.0, h: c.h * 1.02 },
    { at: [0, s.y + 0.034 * u, 0.002 * u], w: 0.052 * u, h: 0.049 * u },
  ], 16), { sides: 32, ends: ["open", 0], square: 2.35 }), (x, y, z) => shade(WHITE, front(x, z, y)), { shine: 0.92 });
  both((sd) => {
    k.add(sweep(smooth([
      { at: [sd * 0.024, s.y - 0.012, -c.h * 0.96], w: 0.0055, h: 0.0045 },
      { at: [sd * c.w * 0.46, c.y + 0.022, -c.h * 1.02], w: 0.0065, h: 0.005 },
      { at: [sd * c.w * 0.62, c.y - 0.03, -c.h * 0.82], w: 0.005, h: 0.0045 },
    ], 7), { sides: 7, ends: [0.002, 0.002], side: [0, 1, 0] }), GOLD, { shine: 0.85 });
  });

  // Gold-trimmed gorget with brass rivets.
  k.add(sweep([
    { at: [0, s.y + 0.018 * u, 0.002 * u], w: 0.066 * u * 1.05, h: 0.06 * u * 1.05 },
    { at: [0, s.y + 0.032 * u, 0.002 * u], w: 0.062 * u * 1.05, h: 0.057 * u * 1.05 },
    { at: [0, s.y + 0.046 * u, 0.002 * u], w: 0.05 * u * 1.05, h: 0.047 * u * 1.05 },
  ], { sides: 26, ends: ["open", 0] }), GOLD, { shine: 0.85 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    k.add(shape.gem(0.0038), shade(GOLD, 1.15), { x: Math.sin(a) * 0.068 * u, y: s.y + 0.024 * u, z: Math.cos(a) * 0.062 * u, shine: 0.88 });
  }

  // Heavy leather belt with studs and bevelled gold sunburst buckle.
  const bs: V3 = [w.w * 1.05, 1, w.h * 1.08];
  k.add(lathe([[1.0, -0.013 * u], [1.06, -0.006 * u], [1.06, 0.006 * u], [1.0, 0.013 * u]], 28, { square: 2.3, ends: ["open", "open"] }), BELT, { y: w.y, s: bs });
  for (let i = 0; i < 14; i++) {
    const a = ((i + 0.5) / 14) * TAU;
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    if (cz > 0.82 && Math.abs(cx) < 0.3) continue;
    k.add(shape.gem(0.004), GOLD, { x: cx * bs[0] * 1.06, y: w.y, z: cz * bs[2] * 1.06, shine: 0.85 });
  }
  k.add(plate([[-0.018, -0.017], [0.018, -0.017], [0.018, 0.017], [-0.018, 0.017]], 0.007, 0.002), GOLD, { y: w.y, z: bs[2] * 1.07, shine: 0.88 });
  k.add(shape.gem(0.007), LIGHT, { y: w.y, z: bs[2] * 1.1, glow: true });
}

function buildChestGear(k: Kit, m: Measures, banner: number): void {
  // 3-lame white-and-gold pauldrons with brass rivets & winged sun boss.
  both((s) => {
    k.group({ x: s * m.shoulder.x * 1.03, y: m.shoulder.y + 0.008 * m.unit, rz: -s * 0.36, s: m.unit * 1.16 }, () => {
      for (let i = 2; i >= 0; i--) {
        const [y, r] = [-i * 0.02, 0.056 - i * 0.004];
        k.add(sweep([
          { at: [s * i * 0.004, y - 0.026, 0], w: r, h: r * 1.05 },
          { at: [s * i * 0.004, y - 0.02, 0], w: r, h: r * 1.05 },
          { at: [s * i * 0.004, y + 0.004, 0], w: r * 0.9, h: r * 0.95 },
          { at: [s * i * 0.004, y + 0.024, 0], w: r * 0.5, h: r * 0.52 },
        ], { sides: 20, ends: ["open", 0.008] }), (_x, h) => (i === 0 && h < y - 0.0205 ? GOLD : i % 2 ? shade(WHITE, 0.9) : WHITE), { shine: 0.92, crisp: true });
        for (let j = 0; j < 7; j++) {
          const a = ((j + 0.5) / 7) * TAU;
          k.add(shape.gem(0.0032), GOLD, { x: s * i * 0.004 + Math.cos(a) * r, y: y - 0.017, z: Math.sin(a) * r * 1.05, shine: 0.85 });
        }
      }
      k.add(lathe([[0.015, 0.022], [0.008, 0.03], [0.002, 0.035]], 12), GOLD, { shine: 0.88 });
    });
  });

  // 12-ray 3D Gold Sunburst Emblem on the breastplate.
  k.group({ y: m.chest.y + 0.006, z: m.chest.h * 1.24 }, () => {
    k.add(lathe([[0.025, -0.004], [0.021, 0.008], [0.007, 0.013]], 16, { ends: ["open", 0.001] }), GOLD, { rx: HALF, shine: 0.88 });
    for (let i = 0; i < 12; i++) {
      k.group({ rz: (i / 12) * TAU }, () => {
        k.add(plate([[-0.006, 0.025], [0.006, 0.025], [0, i % 2 ? 0.044 : 0.056]], 0.006, 0.0015), GOLD, { shine: 0.88 });
      });
    }
  });

  // Clean diagonal owner-colour sash over the left shoulder, round the waist, and down the back, with gold clasp.
  const [w, h] = [m.chest.w * 1.09, m.chest.h * 1.24];
  const band = (d: number): V3[] => [
    [w * 0.62, m.shoulder.y + 0.026, -h * 0.5],
    [w * 0.66 + d * 0.4, m.shoulder.y + 0.034, 0],
    [w * 0.6 + d * 0.6, m.shoulder.y - 0.01 + d * 0.3, h * 0.72],
    [w * 0.36 + d * 0.5, m.chest.y + 0.012 + d * 0.8, h * 0.99],
    [-w * 0.1 + d * 0.3, m.chest.y - 0.042 + d, h * 0.99],
    [-w * 0.52, m.waist.y + 0.018 + d, h * 0.86],
    [-w * 0.84, m.waist.y - 0.004 + d, h * 0.3],
  ];
  k.add(sheet([band(-0.026), band(-0.018), band(0), band(0.018), band(0.026)], 0.005), banner);
  // Gold sun-clasp brooch pinned cleanly onto the front shoulder of the sash.
  k.add(lathe([[0.014, -0.003], [0.015, 0.004], [0.005, 0.007]], 12), GOLD, { x: w * 0.5, y: m.shoulder.y - 0.004, z: h * 0.85, rx: HALF - 0.25, ry: 0.35, shine: 0.88 });
  k.add(sheet([
    [[w * 0.66, m.shoulder.y + 0.02, -h * 0.5], [w * 0.36, m.shoulder.y + 0.026, -h * 0.72]],
    [[w * 0.3, m.chest.y + 0.012, -h * 0.94], [-w * 0.02, m.chest.y + 0.03, -h * 0.95]],
    [[-w * 0.44, m.waist.y - 0.008, -h * 0.86], [-w * 0.62, m.waist.y + 0.03, -h * 0.8]],
    [[-w * 0.84, m.waist.y - 0.03, -h * 0.36], [-w * 0.86, m.waist.y + 0.022, -h * 0.36]],
  ], 0.005), banner);

  // Folded front & rear owner-colour tabards (`x1` behind with 3D bevelled gold sun crest).
  const drapedTabard = (wide: number, long: number, out: number, way: 1 | -1, pointBy: number): void => {
    const y0 = m.waist.y - 0.008 * m.unit;
    const rows = [1, 0.86, 0.62, 0.38, 0.16, 0].map((t, j): V3[] =>
      [-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map((a, i) => [
        a * wide * (0.85 + t * 0.3) * way,
        y0 - t * long + (j === 0 ? Math.abs(a) * pointBy : 0),
        way * (m.waist.h * (1.1 + (out - 1.1) * Math.sqrt(t)) + 0.012 - Math.abs(a) * 0.008 + (i % 2 ? 0.004 : -0.003) * t),
      ]),
    );
    k.add(sheet(rows, 0.006), (x, y) => (Math.abs(x) > wide * 0.9 || y < y0 - long * 0.88 ? GOLD : banner), { crisp: true });
  };

  drapedTabard(0.062, 0.17, 1.42, 1, 0.03);
  k.part("x1", [0, m.waist.y, -m.waist.h], () => {
    drapedTabard(0.1, 0.17, 1.55, -1, 0);
    k.add(plate(CREST.sun[0]!, 0.12, 0.02), GOLD, { y: m.waist.y - 0.088, z: -m.waist.h * 1.42 - 0.019, rx: 0.16, s: 0.048, shine: 0.78 });
  });
}

function buildGauntlet(k: Kit, m: Measures, at: V3, from: V3): void {
  const u = m.arm;
  const back = (t: number): V3 => lerp(at, from, t);
  k.add(sweep([
    { at: back(0.68), w: 0.038 * u * 1.1 },
    { at: back(0.6), w: 0.037 * u * 1.1 },
    { at: back(0.2), w: 0.026 * u },
  ], { sides: 18, ends: [0, "open"] }), WHITE, { shine: 0.92 });
  k.add(sweep([
    { at: back(0.71), w: 0.04 * u * 1.1 },
    { at: back(0.62), w: 0.04 * u * 1.1 },
  ], { sides: 18, ends: [0, 0] }), GOLD, { shine: 0.85 });

  // Compact plated gauntlet fist with gold knuckle guard & thumb.
  const size = 0.031 * u;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(sweep([
      { at: [0, -0.62, 0], w: 0.72 },
      { at: [0, 0.05, 0], w: 1.0 },
      { at: [0, 0.66, 0], w: 0.68 },
    ], { sides: 14, ends: [0.32, 0.3] }), shade(WHITE, 0.86), { shine: 0.9 });
    // Subtle gold knuckle-plate ridge across the fist.
    k.add(sweep([
      { at: [-c * 0.45 + d * 0.65, -0.45, -d * 0.45 - c * 0.65], w: 0.22 },
      { at: [-c * 0.45 + d * 0.65, 0.45, -d * 0.45 - c * 0.65], w: 0.22 },
    ], { sides: 6, ends: [0.1, 0.1] }), GOLD, { shine: 0.88 });
    k.add(new SphereGeometry(0.46, 8, 6), shade(WHITE, 0.95), { x: -Math.sign(at[0] || 1) * 0.35, y: 0.5, z: 0.72, s: [1.35, 0.8, 0.9], shine: 0.9 });
  });
}

function buildGreave(k: Kit, m: Measures, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const l = m.leg;
  const u = m.unit;
  k.add(sweep(smooth([
    { at: [x, y - 0.012 * u, z], w: 0.027 * l },
    { at: lerp(ankle, knee, 0.45), w: 0.0365 * l },
    { at: [knee[0], knee[1] - 0.004, knee[2]], w: 0.0345 * l },
  ], 12), { sides: 20, ends: ["open", 0.008] }), WHITE, { shine: 0.92 });
  for (const t of [0.24, 0.7]) {
    const p = lerp(ankle, knee, t);
    k.add(lathe([[0.036 * l, -0.004], [0.038 * l, 0], [0.036 * l, 0.004]], 16), BELT, { x: p[0], y: p[1], z: p[2] });
  }
  // Curved gold-rimmed knee poleyn.
  k.group({ x: knee[0], y: knee[1], z: knee[2] + 0.018 * l, rx: HALF - 0.1, s: l }, () => {
    k.add(lathe([[0.031, -0.004], [0.028, 0.011], [0.014, 0.022]], 16, { ends: ["open", 0.002] }), GOLD, { shine: 0.88 });
  });
  // Articulated white-and-gold sabaton with leather sole.
  k.group({ x, y: y - 0.04 * u, z, ry: Math.sign(x) * 0.24, s: u }, () => {
    const w = l / u;
    const shoe = smooth([
      { at: [0, 0.024, -0.034], w: 0.023 * w, h: 0.022 },
      { at: [0, 0.028, 0.004], w: 0.031 * w, h: 0.028 },
      { at: [0, 0.02, 0.044], w: 0.03 * w, h: 0.02 },
      { at: [0, 0.012, 0.0738], w: 0.011 * w, h: 0.01 },
    ], 12);
    k.add(sweep(shoe, { sides: 18, ends: [0.008, 0.006], square: 2.6 }), shade(WHITE, 0.9), { shine: 0.88 });
    k.add(sweep([
      { at: [0, 0.0215, 0.032], w: 0.0325 * w, h: 0.0225 },
      { at: [0, 0.0205, 0.041], w: 0.032 * w, h: 0.0215 },
    ], { sides: 18, ends: [0, 0], square: 2.6 }), GOLD, { shine: 0.85 });
    k.add(sweep(shoe.map(({ at, w: sw }) => ({ at: [0, 0.0045, at[2] * 1.02] as V3, w: sw * 1.06, h: 0.0045 })), { sides: 6, ends: [0.005, 0.004] }), DARK_LEATHER);
  });
}

function buildWeapon(k: Kit): void {
  k.group({ rx: 0.12, rz: 0.12 }, () => {
    // Ribbed leather-and-gold-collar wooden haft with sculpted sun pommel.
    k.add(lathe([[0.0145, -0.2], [0.0135, 0], [0.0145, 0.24]], 16), 0xa8743e);
    for (const at of [-0.08, -0.02, 0.05, 0.11, 0.18]) {
      k.add(lathe([[0.016, at - 0.008], [0.0185, at], [0.016, at + 0.008]], 16, { ends: ["open", "open"] }), GOLD, { shine: 0.85 });
    }
    k.add(lathe([[0.008, -0.236], [0.024, -0.212], [0.018, -0.194]], 16), GOLD, { shine: 0.88 });

    // Heavy White-and-Gold Sun-Hammer head with riveted gold collars, glowing faces and inlaid 8-point light stars.
    k.group({ y: 0.29, ry: 0.5 }, () => {
      k.add(sweep([
        { at: [-0.105, 0, 0], w: 0.052, h: 0.052 },
        { at: [-0.09, 0, 0], w: 0.062, h: 0.062 },
        { at: [-0.06, 0, 0], w: 0.05, h: 0.05 },
        { at: [0.06, 0, 0], w: 0.05, h: 0.05 },
        { at: [0.09, 0, 0], w: 0.062, h: 0.062 },
        { at: [0.105, 0, 0], w: 0.052, h: 0.052 },
      ], { sides: 24, side: [0, 0, 1], square: 5, turn: Math.PI / 24 }), (px) => (Math.abs(px) > 0.058 ? GOLD : WHITE), { shine: 0.88, crisp: true });
      both((s) => {
        k.add(lathe([[0.038, 0], [0.03, 0.008]], 16, { ends: ["open", 0.003], turn: Math.PI / 8 }), LIGHT, { x: s * 0.105, rz: -s * HALF, glow: true });
        k.add(plate([
          [0, -0.037], [0.013, -0.011], [0.037, 0], [0.013, 0.011],
          [0, 0.037], [-0.013, 0.011], [-0.037, 0], [-0.013, -0.011],
        ], 0.007, 0.0015), LIGHT, { z: s * 0.051, glow: true });
        for (const sy of [-0.038, 0, 0.038]) {
          k.add(shape.gem(0.0052), GOLD, { x: s * 0.075, y: sy, z: 0.052, shine: 0.88 });
          k.add(shape.gem(0.0052), GOLD, { x: s * 0.075, y: sy, z: -0.052, shine: 0.88 });
        }
      });
      k.add(lathe([[0.025, 0.05], [0.019, 0.066], [0.002, 0.106]], 16, { ends: ["open", 0.001] }), GOLD, { shine: 0.88 });
    });
  });
}

function buildGabriel(k: Kit, banner: number): void {
  const reach = M.upper + M.fore;
  const twist = STANCE.twist;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -twist);
  const hintL = turned(STANCE.elbowL, -twist);

  // Legs: right then left.
  both((side) => {
    const hip: V3 = [side * M.hip.x, M.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * M.hip.x * 1.35, M.hip.y - (M.thigh + M.shin) * 0.985, forward], M.thigh, M.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      k.add(sweep([
        { at: lerp(hip, mid, 0.08), w: 0.036 * M.leg },
        { at: lerp(hip, mid, 0.55), w: 0.037 * M.leg },
        { at: lerp(hip, mid, 1.05), w: 0.031 * M.leg },
      ], { sides: 18, ends: ["open", 0.014 * M.leg] }), 0xc9bfa6);
      const y = M.hip.y;
      k.add(sweep([
        { at: [side * M.hip.x * 1.2, y - M.thigh * 0.8, 0.012 * M.unit], w: 0.04 * M.leg },
        { at: [side * M.hip.x * 1.17, y - M.thigh * 0.68, 0.011 * M.unit], w: 0.041 * M.leg },
        { at: [side * M.hip.x * 0.85, y - M.thigh * 0.05, 0.002], w: 0.036 * M.leg },
      ], { sides: 18, ends: ["open", "open"] }), (_x, h) => (h < y - M.thigh * 0.69 ? GOLD : shade(WHITE, 0.92)), { shine: 0.88, crisp: true });
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildGreave(k, M, end, mid));
    });
  });

  // Upper body: chest (with x1), head (with x2 halo), armR -> foreR -> weapon, armL -> foreL.
  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, M)));
    k.group({ ry: twist }, () => {
      buildChestGear(k, M, banner);
      k.group({ ry: -twist }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k, M)));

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
              k.add(sweep(smooth([up(-0.12, 0.036), up(0.5, 0.034), up(0.86, 0.031), down(0.24, 0.03)], 14), { sides: 20, ends: ["open", "open"] }), WHITE, { shine: 0.9 });
              k.add(sweep([down(0.1, 0.034), down(0.82, 0.026)], { sides: 20, ends: ["open", "open"] }), WHITE, { shine: 0.9 });
            });
            k.add(new SphereGeometry(0.037 * M.arm, 14, 9), WHITE, { x: mid[0], y: mid[1], z: mid[2], shine: 0.92 });
            buildGauntlet(k, M, end, mid);
            hold();
          });
        });
      };

      buildArm(-1, hands.R, hintR, () => {
        k.part("weapon", hands.R, () => k.group({ x: hands.R[0], y: hands.R[1], z: hands.R[2], ry: -twist, s: M.unit }, () => buildWeapon(k)));
      });
      buildArm(1, hands.L, hintL, () => {});
    });
  });
}

export const gabriel: Finished = {
  ...ordinary,
  build: buildGabriel,
};
