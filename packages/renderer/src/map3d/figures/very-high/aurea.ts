// Very-high-detail Aurea, the healer: serene sculpted face with eyelashes and
// pearl drop earrings, parted wavy chestnut hair with temple braids, back half-braid and front wavy locks,
// woven botanical wreath with 8-petal blossoms, forget-me-not buds and veined leaves, sage-green bodice with
// gold embroidery over white chemise, wide pleated open bell sleeves with hollow lining and green-gold cuffs,
// gracefully posed 5-finger open healing hands, 11-fold flowing white-and-green gown with embroidered trim,
// 9-fold banner mantle with veined gold leaf crest, pleated banner sashes, herb-filled leather satchel,
// and radiant healing light with smooth dual halos, starburst core and spiralling motes.
import { BufferAttribute, SphereGeometry, TorusGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead } from "../body";
import type { Finished } from "../finished";
import { byCell, CREST, drape, gaze, hair, visage } from "../hero-form";
import { person, plait, strand } from "../hero-kit-14";
import { AUREA } from "../aurea";
import { both, type Fit, GOLD, type Measures, shade } from "../soldier";

const SKIN = 0xf4cdae;
const HAIR = 0x9a5f38;
const WHITE = 0xf6f3ea;
const GREEN = 0x62ad72;
const LEAF = 0x7cc36a;
const BOOT = 0xc8a878;

const MEASURES = person({
  s: 1.18,
  legs: 1.12,
  shoulder: 0.077,
  chest: [0.071, 0.058],
  waist: [0.052, 0.043],
  hip: 0.04,
  head: 0.069,
  arm: 0.82,
  leg: 0.9,
  reach: 1,
  neck: 0.108,
});

const STANCE = {
  twist: -0.1,
  handR: [-0.42, 0.02, 0.72] as V3,
  handL: [0.62, -0.5, 0.42] as V3,
  elbowR: [-0.8, -0.9, -0.2] as V3,
  elbowL: [0.8, -0.7, -0.5] as V3,
  feet: { left: 0.02, right: -0.02 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    // Smooth sculpted face + neck.
    visage(k, SKIN, 0.82);
    k.add(sweep(smooth([
      { at: [0, -0.132, -0.012], w: 0.029 },
      { at: [0, -0.05, -0.006], w: 0.027 },
    ], 12), { sides: 36, ends: ["open", "open"] }), shade(SKIN, 0.88));
    // Delicate sculpted nose.
    k.add(sweep(smooth([
      { at: [0, 0.01, 0.061], w: 0.0042 },
      { at: [0, -0.012, 0.0715], w: 0.0068 },
      { at: [0, -0.024, 0.0685], w: 0.009, h: 0.0068 },
    ], 18), { sides: 28, ends: ["open", 0.003] }), shade(SKIN, 0.95));
    // Gentle serene smile.
    k.add(sweep(smooth([
      { at: [-0.014, -0.0445, 0.0525], w: 0.0018 },
      { at: [-0.005, -0.046, 0.057], w: 0.0038 },
      { at: [0, -0.047, 0.058], w: 0.0042 },
      { at: [0.005, -0.046, 0.057], w: 0.0038 },
      { at: [0.014, -0.0445, 0.0525], w: 0.0018 },
    ], 12), { sides: 16, ends: [0.001, 0.001], side: [0, 1, 0] }), 0xc0564e);

    both((s) => {
      gaze(k, s, [0.028, -0.001, 0.0585], 0.0144, 0x3f7a58, { tall: 1.18 });
      // Upper eyelashes & soft sympathetic chestnut brows.
      k.add(sweep(smooth([
        { at: [s * 0.014, 0.0135, 0.066], w: 0.003 },
        { at: [s * 0.029, 0.0185, 0.0625], w: 0.0045 },
        { at: [s * 0.046, 0.0095, 0.05], w: 0.002 },
      ], 10), { sides: 14, ends: [0.001, 0.003], side: [0, 1, 0] }), 0x33211d);
      k.add(sweep(smooth([
        { at: [s * 0.011, 0.032, 0.066], w: 0.003 },
        { at: [s * 0.029, 0.03, 0.063], w: 0.0036 },
        { at: [s * 0.05, 0.02, 0.047], w: 0.002 },
      ], 10), { sides: 14, ends: [0.002, 0.002], side: [0, 1, 0] }), shade(HAIR, 0.8));
      // Sculpted ears with pearl drop earrings & soft rosy cheeks.
      k.add(new SphereGeometry(0.0155, 22, 16), shade(SKIN, 0.94), { x: s * 0.067, y: -0.008, z: -0.002, s: [0.5, 1.1, 0.8] });
      k.add(new SphereGeometry(0.0052, 18, 12), 0xfff8ea, { x: s * 0.068, y: -0.024, z: 0.004, shine: 0.55 });
      k.add(new SphereGeometry(0.011, 18, 12), 0xe58f7c, { x: s * 0.0405, y: -0.026, z: 0.0465, s: [1, 0.62, 0.25], ry: s * 0.72 });
    });

    // Multi-layered parted chestnut hair: deep wavy locks + temple side-braids meeting at a half-up back plait!
    hair(k, [
      { at: [0, -0.335, -0.094], w: 0.035, h: 0.015 },
      { at: [0, -0.23, -0.1], w: 0.077, h: 0.031 },
      { at: [0, -0.12, -0.076], w: 0.081, h: 0.039 },
      { at: [0, -0.03, -0.036], w: 0.071, h: 0.05 },
      { at: [0, 0.034, -0.01], w: 0.076, h: 0.07 },
      { at: [0, 0.086, -0.006], w: 0.032, h: 0.036 },
    ], HAIR, { sides: 128, steps: 68, depth: 0.16, tips: 0.048, light: 1.15 });
    // Center back cascading braid bound with gold ring.
    plait(k, [[0, 0.02, -0.074], [0, -0.05, -0.086], [0, -0.14, -0.106], [0, -0.23, -0.118]], 0.016, shade(HAIR, 1.08), GOLD);
    both((s) => {
      // Temple braid sweeping back into the half-up knot.
      plait(k, [[s * 0.056, 0.028, 0.022], [s * 0.068, 0.01, -0.022], [s * 0.046, -0.006, -0.062], [s * 0.012, -0.018, -0.078]], 0.01, shade(HAIR, 1.1), GOLD);
      // Wavy front shoulder tresses with golden hair-ribbon cuffs.
      strand(k, [
        [s * 0.004, 0.078, 0.034],
        [s * 0.034, 0.05, 0.056],
        [s * 0.063, 0.01, 0.04],
        [s * 0.068, -0.05, 0.03],
        [s * 0.062, -0.12, 0.042],
        [s * 0.056, -0.19, 0.056],
        [s * 0.05, -0.238, 0.052],
      ], [0.012, 0.018, 0.019, 0.017, 0.02, 0.017, 0.003], shade(HAIR, 1.12), { side: [0, 0, 1], sides: 28, flat: 0.75 });
      k.add(lathe([[0.012, -0.004], [0.0135, 0], [0.012, 0.004]], 28), GOLD, { x: s * 0.056, y: -0.19, z: 0.056, rx: 0.25, shine: 0.8 });
    });

    // Woven vine circlet & detailed botanical wreath (8-petal white blossoms, forget-me-not buds & veined leaves).
    const circlet = Array.from({ length: 65 }, (_, i) => {
      const a = (i / 64) * Math.PI * 2;
      return { at: [Math.sin(a) * 0.078, 0.045 + Math.cos(a) * 0.006, Math.cos(a) * 0.075 - 0.008] as V3, w: 0.0048 };
    });
    k.add(sweep(circlet, { sides: 16, ends: ["open", "open"], side: [0, 1, 0] }), shade(GREEN, 0.75));
    const n = 18;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const at = { x: Math.sin(a) * 0.08, y: 0.046 + Math.cos(a) * 0.006, z: Math.cos(a) * 0.077 - 0.008 };
      if (i % 3 === 0) {
        // 8-petalled sculpted blossom with golden pollen stamen cluster.
        k.group({ ...at, ry: a, rx: -0.2 }, () => {
          for (let j = 0; j < 8; j++) {
            const pa = (j / 8) * Math.PI * 2;
            k.add(new SphereGeometry(0.0085, 16, 10), 0xffffff, { x: Math.cos(pa) * 0.0118, y: Math.sin(pa) * 0.0118, z: 0.004, s: [1.15, 0.78, 0.42], rz: pa, thin: 0.25 });
          }
          k.add(new SphereGeometry(0.0068, 18, 12), 0xf2c23e, { z: 0.008 });
        });
      } else {
        for (const t of [-1, 1]) {
          k.group({ ...at, ry: a, rz: t * 0.82, rx: -0.25 }, () => {
            k.add(sweep(smooth([
              { at: [0, -0.012, 0], w: 0.004, h: 0.003 },
              { at: [0, 0.012, 0.003], w: 0.014, h: 0.0045 },
              { at: [0, 0.044, 0], w: 0.0012, h: 0.0012 },
            ], 14), { sides: 18, ends: ["open", "open"] }), t > 0 ? LEAF : GREEN);
          });
        }
        if (i % 3 === 1) {
          k.add(new SphereGeometry(0.0052, 14, 10), 0xd8f0ff, { x: at.x * 1.04, y: at.y + 0.004, z: at.z * 1.04 });
        }
      }
    }
  });
}

function buildTrunk(k: Kit, m: Measures): void {
  const { waist: w, chest: c, shoulder: s, unit: u } = m;
  const n = 96;
  // Sage-green bodice tailored over white chemise neckline with gold embroidery.
  const bodiceRings = smooth([
    { at: [0, w.y - 0.012 * u, 0], w: w.w * 1.04, h: w.h * 1.04 },
    { at: [0, w.y + 0.012 * u, 0], w: w.w, h: w.h },
    { at: [0, c.y - 0.02 * u, 0.003], w: c.w * 0.88, h: c.h * 0.9 },
    { at: [0, c.y + 0.008 * u, 0.008], w: c.w, h: c.h * 1.1 },
    { at: [0, c.y + 0.026 * u, 0.005], w: c.w * 1.0, h: c.h * 1.02 },
    { at: [0, s.y - 0.002, 0], w: c.w * 0.97, h: c.h * 0.82 },
    { at: [0, s.y + 0.03 * u, 0], w: 0.036 * u, h: 0.032 * u },
  ], 56);
  k.add(sweep(bodiceRings, { sides: n, ends: ["open", "open"], square: 2.15 }), (x, y, z) => {
    if (y > c.y + 0.018 * u) return WHITE;
    if (z > c.h * 0.7 && Math.abs(Math.abs(x) - 0.022 * u) < 0.004 && y > w.y + 0.005) return GOLD;
    return GREEN;
  }, { crisp: true });
  k.add(sweep([
    { at: [0, c.y + 0.012 * u, 0.007], w: c.w * 1.03, h: c.h * 1.115 },
    { at: [0, c.y + 0.022 * u, 0.006], w: c.w * 1.025, h: c.h * 1.085 },
  ], { sides: n, ends: [0, 0], square: 2.15 }), GOLD, { shine: 0.68 });

  // Tilted bevelled gold girdle chain at waist + filigree belt links.
  k.add(lathe([[0.99, -0.011 * u], [1.08, -0.004 * u], [1.08, 0.004 * u], [0.99, 0.011 * u]], 64, { ends: ["open", "open"], square: 2.15 }), GOLD, { y: w.y - 0.006, rx: 0.12, s: [w.w * 1.08, 1, w.h * 1.12], shine: 0.78 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    const f = (Math.abs(ca) ** 2.15 + Math.abs(sa) ** 2.15) ** (-1 / 2.15);
    k.add(shape.gem(0.0044 * u), GOLD, { x: ca * f * w.w * 1.15, y: w.y - 0.006 - sa * 0.006, z: sa * f * w.h * 1.2, shine: 0.82 });
  }
}

function buildChestGear(k: Kit, f: Fit, twist: number): void {
  const { m, banner } = f;
  const u = m.unit;

  // Mantle cloak (`tail`, parent `chest`) in owner's colour with deep folds, gold border & veined leaf crest.
  const y0 = m.shoulder.y + 0.022 * u;
  const z0 = -m.chest.h * 1.02 - 0.006;
  k.part("tail", [0, y0, z0], () => k.soft((_x, y) => Math.max(0, (y0 - y) / (y0 - 0.045)) ** 1.3, () => drape(k, {
    y: y0,
    end: 0.045,
    top: m.shoulder.x * 1.12,
    hem: m.shoulder.x * 1.75,
    z: -z0,
    back: 0.12,
    wrap: [m.chest.h * 0.62, m.chest.h * 0.62 + 0.03],
    folds: 24,
    depth: 0.017,
    colour: banner,
    trim: GOLD,
    edge: 0.07,
    lining: GREEN,
    crest: { outline: CREST.leaf, colour: GOLD, at: 0.72, size: 0.054 },
  })));

  // Draped shoulder stole ribbons & pleated banner sashes hanging down front of skirt.
  both((s) => {
    strand(k, [
      [s * m.shoulder.x * 1.12, m.shoulder.y + 0.012, -m.chest.h * 0.6],
      [s * m.shoulder.x * 0.98, m.shoulder.y + 0.04 * u, 0.0],
      [s * m.shoulder.x * 0.6, m.shoulder.y + 0.014 * u, m.chest.h * 0.86],
      [s * 0.012, m.chest.y + 0.022 * u, m.chest.h * 1.14],
    ], [0.026 * u, 0.028 * u, 0.02 * u, 0.012 * u], banner, { side: [0, 1, 0.3], flat: 0.5, sides: 28 });

    const sashRows = Array.from({ length: 14 }, (_, r) => r / 13).map((t) =>
      Array.from({ length: 13 }, (__, c) => (c / 12) * 2 - 1).map((w): V3 => [
        s * (0.008 + t * 0.018 * u) + w * (0.011 + t * 0.01) * u,
        m.waist.y - 0.01 - t * 0.158 * u,
        m.waist.h * (1.22 + t * 0.96) + (Math.cos(w * Math.PI * 2) * 0.0025 + 0.0025),
      ]),
    );
    k.add(sheet(sashRows.reverse(), 0.004), (_x, y) => (y < m.waist.y - 0.146 * u ? GOLD : banner), { crisp: true });
  });

  // Ornate multi-leaf gold brooch clasp at chest with glowing pale-emerald healing gem.
  k.add(plate([[0, -0.034], [0.022, -0.006], [0.016, 0.015], [0, 0.03], [-0.016, 0.015], [-0.022, -0.006]], 0.012, 0.004), GOLD, { y: m.chest.y + 0.02 * u, z: m.chest.h * 1.2, s: u, shine: 0.85 });
  k.add(new SphereGeometry(0.01, 22, 16), 0x8ff0b0, { y: m.chest.y + 0.02 * u, z: m.chest.h * 1.2 + 0.008, s: [0.85, 1.15, 0.6], glow: true });

  // Detailed herbalist leather satchel at her left hip filled with healing herbs & white blossoms.
  k.group({ x: m.waist.w * 1.2 + 0.014, y: m.waist.y - 0.055, z: 0.024, rz: 0.2, ry: 1.2, s: u }, () => {
    k.add(sweep(smooth([
      { at: [0, -0.032, 0], w: 0.034, h: 0.017 },
      { at: [0, 0.0, 0], w: 0.038, h: 0.021 },
      { at: [0, 0.026, 0], w: 0.03, h: 0.014 },
    ], 20), { sides: 34, ends: [0.006, 0.004], square: 2.8 }), 0xb98556);
    k.add(plate([[-0.032, 0.026], [-0.03, -0.006], [0, -0.016], [0.03, -0.006], [0.032, 0.026]], 0.006, 0.002), 0x9a6a40, { z: 0.02 });
    k.add(shape.box(0.014, 0.012, 0.006), GOLD, { y: -0.008, z: 0.024, shine: 0.82 });
    for (const [x, h] of [[-0.016, 0.068], [-0.006, 0.078], [0.004, 0.072], [0.014, 0.066], [0.02, 0.058]] as const) {
      k.add(sweep(smooth([
        { at: [x, 0.02, 0], w: 0.004 },
        { at: [x * 1.4, 0.048, 0.002], w: 0.011, h: 0.0045 },
        { at: [x * 1.8, h, 0.004], w: 0.0012 },
      ], 10), { sides: 14 }), x > 0.006 ? GREEN : LEAF);
    }
    k.add(new SphereGeometry(0.006, 16, 12), 0xffffff, { x: -0.008, y: 0.074, z: 0.004 });
    k.add(new SphereGeometry(0.0055, 16, 12), 0xffffff, { x: 0.012, y: 0.068, z: 0.005 });
  });
  void twist;
}

function buildRobeHalf(k: Kit, m: Measures, side: 1 | -1): void {
  const { waist } = m;
  const top = waist.y - 0.002;
  const hem = 0.014;
  const long = top - hem;
  const wide = 2.55;
  const deep = 2.7;
  const fold = 0.095;
  const bell = 0.78;
  const edge = 0.08;
  const at = (t: number, a: number, f: number): V3 => {
    const grow = t ** bell;
    const r = 1 + f * fold * t;
    return [
      side * Math.max(0, Math.sin(a)) ** 0.92 * waist.w * (0.98 + (wide - 0.98) * grow) * r,
      top - t * long,
      Math.cos(a) * waist.h * (0.98 + (deep - 0.98) * grow) * r,
    ];
  };
  const n = 168;
  k.soft((x, y) => Math.min(1, Math.abs(x) / (waist.w * 0.8)) * Math.min(1, Math.max(0, (top - y) / long)) * 0.85, () => {
    const tSteps = Array.from({ length: 46 }, (_, r) => 1 - r / 45);
    const rows = tSteps.map((t) =>
      Array.from({ length: n + 1 }, (_, i) => at(t, (i / n) * Math.PI, -Math.sin((i / n) * Math.PI * 5) * 1.15)),
    );
    k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0), byCell(n, (j) => {
      const t = (tSteps[j]! + tSteps[j + 1]!) / 2;
      if (t > 1 - edge * 0.95) return GREEN;
      if (t > 1 - edge - 0.025) return GOLD;
      return WHITE;
    }));
  });
}

function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const u = m.unit;
  const size = 0.027 * u;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  const side = Math.sign(at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    // Gracefully posed open 5-finger healer palm.
    k.add(new SphereGeometry(0.76, 24, 18), SKIN, { x: c * 0.12, z: d * 0.12, s: [0.95, 0.52, 1.08] });
    const finger = (lat: number, len: number, w: number): void => {
      const a = wrist + Math.PI + lat * 0.28;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      const pts: Ring[] = smooth([
        { at: [dx * 0.42, lat * 0.06, dz * 0.42], w },
        { at: [dx * (0.42 + len * 0.5), 0.15 + lat * 0.06, dz * (0.42 + len * 0.5)], w: w * 0.85 },
        { at: [dx * (0.42 + len), 0.24 + lat * 0.04, dz * (0.42 + len)], w: w * 0.55 },
      ], 10);
      k.add(sweep(pts, { sides: 18, ends: ["open", w * 0.35], side: [0, 1, 0] }), shade(SKIN, 1.02));
    };
    finger(-1.1, 0.88, 0.17);
    finger(-0.35, 1.08, 0.18);
    finger(0.35, 1.02, 0.18);
    finger(1.05, 0.8, 0.16);
    k.add(sweep(smooth([
      { at: [-side * 0.32, 0.08, 0.32], w: 0.21 },
      { at: [-side * 0.82, 0.26, 0.52], w: 0.18 },
      { at: [-side * 1.12, 0.34, 0.62], w: 0.12 },
    ], 10), { sides: 18, ends: ["open", 0.07], side: [0, 1, 0] }), shade(SKIN, 0.98));
  });
}

function buildFoot(k: Kit, m: Measures, ankle: V3): void {
  const [x, y, z] = ankle;
  k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.2, s: m.unit }, () => {
    k.add(sweep(smooth([
      { at: [0, 0.022, -0.026], w: 0.019, h: 0.018 },
      { at: [0, 0.024, 0.004], w: 0.023, h: 0.022 },
      { at: [0, 0.014, 0.05], w: 0.02, h: 0.013 },
    ], 20), { sides: 36, ends: [0.008, 0.014] }), (_px, py) => (py > 0.02 ? GOLD : BOOT));
  });
}

function buildWeapon(k: Kit): void {
  // Radiant healing light (`spark`) hovering above Aurea's raised open palm.
  k.part("spark", [0, 0.085, 0.02], () => {
    k.add(new SphereGeometry(0.034, 32, 22), 0xf0ffd8, { y: 0.085, z: 0.02, glow: true });
    k.add(shape.gem(0.022), 0xffffff, { y: 0.085, z: 0.02, glow: true });
    for (let i = 0; i < 14; i++) {
      const a = i * 0.449;
      const r = 0.052 + (i % 2) * 0.011;
      const at: V3 = [Math.cos(a) * r, 0.085 + Math.sin(a * 2) * 0.025, 0.02 + Math.sin(a) * r];
      k.add(shape.gem(i % 2 ? 0.008 : 0.0115), i % 2 ? 0xfff2a8 : 0x9af0a8, { x: at[0], y: at[1], z: at[2], glow: true });
    }
    // Smooth dual tilted glowing light halos.
    k.add(new TorusGeometry(0.058, 0.0042, 20, 68), 0xffe88a, { y: 0.085, z: 0.02, rx: 1.25, ry: 0.3, glow: true });
    k.add(new TorusGeometry(0.048, 0.003, 16, 60), 0x9af0a8, { y: 0.085, z: 0.02, rx: -0.95, ry: -0.45, glow: true });
  });
}

function buildAurea(k: Kit, banner: number): void {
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
  const left = elbow([m.shoulder.x, m.shoulder.y, 0], hands.L, m.upper, m.fore, hintL);
  const seen = (from: V3, to: V3): V3 => turned([(to[0] - from[0]) / m.unit, (to[1] - from[1]) / m.unit, (to[2] - from[2]) / m.unit], twist);
  const fit: Fit = {
    m,
    banner,
    handR: hands.R,
    handL: hands.L,
    dress: { tunic: GREEN, sleeve: WHITE, cuff: WHITE, legs: WHITE, boots: BOOT, belt: GOLD },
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
      buildRobeHalf(k, m, side);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, m, end));
    });
  });

  k.part("chest", [0, m.waist.y, 0], () => {
    k.soft((_x, y) => (y - m.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, m)));
    k.group({ ry: twist }, () => {
      buildChestGear(k, fit, twist);
      k.group({ ry: -twist }, () => k.part("head", [0, m.head.y - m.head.r * 1.1, m.head.z * 0.5], () => buildHead(k, m)));

      const buildArm = (side: 1 | -1, handPt: V3, hint: V3, hold: (hand: V3) => void): void => {
        const shoulder: V3 = [side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0];
        const { mid, end } = elbow(shoulder, handPt, m.upper, m.fore, hint);
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / m.upper + (end[i]! - mid[i]!) / m.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * m.arm);
        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              const n = 96;
              const rings = smooth([
                { at: lerp(shoulder, mid, -0.14), w: 0.029 * m.arm },
                { at: lerp(shoulder, mid, 0.25), w: 0.036 * m.arm },
                { at: lerp(shoulder, mid, 0.85), w: 0.031 * m.arm },
                { at: lerp(mid, end, 0.16), w: 0.035 * m.arm },
                { at: lerp(mid, end, 0.52), w: 0.046 * m.arm },
                { at: lerp(mid, end, 0.82), w: 0.058 * m.arm },
                { at: lerp(mid, end, 0.9), w: 0.06 * m.arm },
              ], 64);
              const sleeve = sweep(rings, { sides: n, ends: [0.014 * m.arm, -0.024 * m.arm] });
              const sp = sleeve.getAttribute("position") as BufferAttribute;
              for (let j = 24; j < 64; j++) {
                const t = (j - 24) / 39;
                const [cx, cy, cz] = rings[j]!.at;
                for (let i = 0; i < n; i++) {
                  const idx = j * n + i;
                  const f = 1 + Math.cos((i / n) * Math.PI * 14) * 0.11 * t;
                  sp.setXYZ(idx, cx + (sp.getX(idx) - cx) * f, cy + (sp.getY(idx) - cy) * f, cz + (sp.getZ(idx) - cz) * f);
                }
              }
              sleeve.computeVertexNormals();
              k.add(sleeve, byCell(n, (j) => {
                if (j >= 61) return shade(WHITE, 0.76);
                if (j >= 58) return GREEN;
                if (j >= 55) return GOLD;
                return WHITE;
              }));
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

export const aurea: Finished = {
  gait: AUREA.gait,
  build: buildAurea,
};
