// Very-high-detail Fenris, the Wildheart: sculpted ram skull with 64-ring ridged curling horns,
// multi-layered combed white mane with braided side-locks and gold cuff, muscled hide-clad torso with
// fur-trimmed pelt mantle, pleated hide kilt with stitched rawhide tassets, carved beast-skull pauldron
// with cranial sutures, laced bone shoulder plates, cloven hooves with combed fetlock fur, carved ridged
// bone spear with feathered banner streamers, and a shaggy dire wolf with layered fur ruff, articulated
// jaw, fangs, tongue, clawed paws with pads, and embossed banner collar.
import { SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { elbow, lathe, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, mix, point, ragged } from "../body";
import type { Finished } from "../finished";
import { byCell, hair } from "../hero-form";
import { bracer, person, plait, strand } from "../hero-kit-14";
import { lock, pelt, tone } from "../pelt";
import { FENRIS } from "../fenris";
import { both, DARK_LEATHER, type Fit, GOLD, LEATHER, type Measures, shade, spike, withLeg } from "../soldier";

const HIDE = 0xa9805f;
const MANE = 0xe9e6dc;
const FUR = 0x8c6a54;
const BONE = 0xf4ead0;
const HORN = 0xc9b083;
const PELT = 0xdccbab;
const WOOD = 0x9a7348;

const X = -0.13;
const WOLF = 0.27;

const MEASURES = person({
  s: 1.24,
  legs: 1.08,
  reach: 1.06,
  shoulder: 0.112,
  chest: [0.104, 0.076],
  waist: [0.074, 0.058],
  hip: 0.05,
  head: 0.066,
  headZ: 0.045,
  arm: 1.28,
  leg: 1.25,
  lean: 0.014,
  neck: 0.1,
});

const STANCE = {
  twist: -0.14,
  handR: [-0.46, -0.36, 0.56] as V3,
  handL: [0.44, -0.72, 0.42] as V3,
  elbowR: [-0.9, -0.5, -0.4] as V3,
  elbowL: [1, -0.2, -0.6] as V3,
  feet: { left: 0.045, right: -0.04 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

/** High-subdivision carved beast skull oriented along +z on a human's scale. */
function beastSkull(k: Kit): void {
  const cranium: Ring[] = smooth([
    { at: [0, 0.002, -0.044], w: 0.028, h: 0.024 },
    { at: [0, 0.012, -0.014], w: 0.046, h: 0.037 },
    { at: [0, 0.002, 0.02], w: 0.033, h: 0.028 },
    { at: [0, -0.008, 0.068], w: 0.018, h: 0.016 },
  ], 34);
  k.add(sweep(cranium, { sides: 42, ends: [0.009, 0.006] }), (_x, y, z) => (z < -0.02 || y < -0.014 ? shade(BONE, 0.86) : BONE));
  // Sagittal crest along top of skull.
  k.add(sweep(smooth([
    { at: [0, 0.034, -0.036], w: 0.005, h: 0.008 },
    { at: [0, 0.046, -0.008], w: 0.0065, h: 0.011 },
    { at: [0, 0.022, 0.024], w: 0.004, h: 0.006 },
  ], 14), { sides: 16, ends: [0.002, 0.002], side: [1, 0, 0] }), shade(BONE, 0.94));
  // Nasal cavity & dark inner sockets.
  k.add(shape.gem(0.0095), 0x2a1d18, { y: -0.006, z: 0.069, s: [0.75, 0.95, 0.5] });
  both((s) => {
    k.add(new SphereGeometry(0.0145, 22, 16), 0x261a15, { x: s * 0.024, y: 0.011, z: 0.014, s: [0.9, 1.02, 0.68] });
    k.add(sweep(smooth([
      { at: [s * 0.02, 0.026, 0.002], w: 0.006, h: 0.005 },
      { at: [s * 0.039, 0.018, 0.014], w: 0.0065, h: 0.0055 },
      { at: [s * 0.043, 0.002, 0.029], w: 0.005, h: 0.005 },
    ], 14), { sides: 16, ends: [0.002, 0.002], side: [0, 1, 0] }), BONE);
    k.add(sweep(smooth([
      { at: [s * 0.035, -0.004, 0.024], w: 0.005, h: 0.006 },
      { at: [s * 0.049, -0.002, -0.002], w: 0.0048, h: 0.0052 },
      { at: [s * 0.042, 0.002, -0.022], w: 0.005, h: 0.005 },
    ], 14), { sides: 14, ends: ["open", "open"], side: [0, 1, 0] }), shade(BONE, 0.9));
    k.add(shape.cone(0.0055, 0.023, 14), 0xfff7df, { x: s * 0.011, y: -0.029, z: 0.058, rx: Math.PI });
    k.add(shape.cone(0.004, 0.014, 12), 0xf4ebd0, { x: s * 0.015, y: -0.022, z: 0.042, rx: Math.PI });
    k.add(shape.cone(0.0032, 0.011, 10), 0xf0e4c6, { x: s * 0.018, y: -0.019, z: 0.029, rx: Math.PI });
    k.add(point([s * 0.028, 0.028, -0.018], [s * 0.054, 0.054, -0.04], [s * 0.072, 0.074, -0.022], 0.011, { sides: 18 }), HORN);
  });
}

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    // Sculpted ram-man skull and face.
    const cranium = sweep(smooth([
      { at: [0, -0.072, -0.004], w: 0.038, h: 0.038 },
      { at: [0, -0.032, 0], w: 0.057, h: 0.059 },
      { at: [0, 0.018, 0], w: 0.064, h: 0.065 },
      { at: [0, 0.056, -0.004], w: 0.049, h: 0.052 },
    ], 42), { sides: 54, ends: ["open", 0.014] });
    k.add(cranium, (_x, y, z) => (y < -0.04 && z > 0.01 ? shade(HIDE, 0.92) : HIDE));

    // Neck musculature.
    k.add(sweep(smooth([
      { at: [0, -0.135, -0.032], w: 0.055 },
      { at: [0, -0.08, -0.02], w: 0.05 },
      { at: [0, -0.03, -0.008], w: 0.046 },
    ], 16), { sides: 34, ends: ["open", "open"] }), shade(HIDE, 0.88));

    // Sculpted arched ram muzzle with soft lip line and nostril slits.
    const muzzle = smooth([
      { at: [0, 0.004, 0.03], w: 0.048, h: 0.052 },
      { at: [0, -0.008, 0.068], w: 0.039, h: 0.044 },
      { at: [0, -0.026, 0.098], w: 0.034, h: 0.037 },
      { at: [0, -0.046, 0.122], w: 0.029, h: 0.029 },
      { at: [0, -0.058, 0.131], w: 0.021, h: 0.02 },
    ], 40);
    k.add(sweep(muzzle, { sides: 48, ends: ["open", 0.009], square: 2.3 }), (_x, y, z) => {
      const tip = Math.max(0, Math.min(1, (z - 0.095) * 28));
      const chin = y < -0.054 ? 0.5 : 0;
      return tone(HIDE, 0xe2c6a2, Math.max(tip, chin));
    });
    k.add(sweep(smooth([
      { at: [-0.02, -0.052, 0.124], w: 0.003, h: 0.003 },
      { at: [0, -0.054, 0.136], w: 0.004, h: 0.0035 },
      { at: [0.02, -0.052, 0.124], w: 0.003, h: 0.003 },
    ], 12), { sides: 14, ends: [0.001, 0.001], side: [0, 1, 0] }), 0x5c3c32);
    k.add(sweep(smooth([
      { at: [-0.015, -0.064, 0.122], w: 0.006, h: 0.005 },
      { at: [0, -0.066, 0.131], w: 0.008, h: 0.006 },
      { at: [0.015, -0.064, 0.122], w: 0.006, h: 0.005 },
    ], 12), { sides: 14, ends: [0.002, 0.002], side: [0, 1, 0] }), 0xd9b894);

    // Flared nostrils + philtrum crease.
    k.add(shape.box(0.004, 0.018, 0.006), 0x46302a, { y: -0.044, z: 0.137, rx: -0.5 });
    both((s) => {
      k.add(new SphereGeometry(0.007, 16, 12), 0x3b2722, { x: s * 0.014, y: -0.039, z: 0.134, s: [0.9, 0.7, 0.8], ry: s * 0.45 });
      k.add(new SphereGeometry(0.009, 16, 12), 0xe8ceb0, { x: s * 0.018, y: -0.034, z: 0.128, s: [0.9, 0.8, 0.7] });
    });

    // Expressive eyes, shaggy brows, sculpted ears, and deep-ridged curling horns.
    both((s) => {
      k.add(new SphereGeometry(0.016, 22, 16), shade(HIDE, 0.76), { x: s * 0.042, y: 0.012, z: 0.048, s: [0.72, 1.15, 0.9] });
      k.add(new SphereGeometry(0.0135, 22, 16), 0xf6f0e4, { x: s * 0.044, y: 0.012, z: 0.05, s: [0.68, 1.05, 0.95] });
      k.add(new SphereGeometry(0.0115, 20, 14), 0x63c4e8, { x: s * 0.0465, y: 0.012, z: 0.052, s: [0.65, 1.0, 0.92] });
      k.add(shape.gem(0.0072), 0x1f1613, { x: s * 0.049, y: 0.012, z: 0.0555, s: [0.55, 1.35, 0.9] });
      k.add(shape.gem(0.0032), 0xffffff, { x: s * 0.051, y: 0.016, z: 0.058 });

      strand(k, [[s * 0.008, 0.033, 0.064], [s * 0.028, 0.036, 0.061], [s * 0.048, 0.03, 0.052], [s * 0.062, 0.016, 0.032]], [0.007, 0.01, 0.01, 0.003], MANE, { side: [0, 1, 0], sides: 16 });

      // Sculpted leaf-shaped ram ears with inner ear hollow.
      k.add(sweep(smooth([
        { at: [s * 0.048, -0.01, -0.004], w: 0.021, h: 0.01 },
        { at: [s * 0.098, -0.032, 0.0], w: 0.025, h: 0.0095 },
        { at: [s * 0.138, -0.076, 0.008], w: 0.004, h: 0.003 },
      ], 18), { sides: 22, ends: ["open", 0.003], side: [0, 0, 1] }), shade(HIDE, 0.92));
      k.add(sweep(smooth([
        { at: [s * 0.058, -0.014, 0.003], w: 0.012, h: 0.004 },
        { at: [s * 0.098, -0.035, 0.006], w: 0.014, h: 0.004 },
        { at: [s * 0.125, -0.062, 0.01], w: 0.003, h: 0.002 },
      ], 14), { sides: 16, ends: ["open", 0.002], side: [0, 0, 1] }), shade(HIDE, 0.68));

      // Curled ram horns with 96 rings & crisp growth annuli.
      const curl: Ring[] = Array.from({ length: 96 }, (_, i) => {
        const t = i / 95;
        const a = 0.48 + t * 5.2;
        const r = 0.068 - t * 0.034;
        const ridge = i > 1 && i < 93 ? (i % 2 ? 1.1 : 0.9) : 1;
        return {
          at: [s * (0.033 + 0.08 * t ** 0.75), 0.012 + Math.sin(a) * r + 0.018, -0.028 + Math.cos(a) * r] as V3,
          w: (0.032 * (1 - t * 0.87) + 0.002) * ridge,
        };
      });
      k.add(sweep(curl, { sides: 52, ends: ["open", 0.003], side: [1, 0, 0] }), byCell(52, (j) => {
        if (j > 75) return shade(HORN, 0.74);
        return j % 2 ? shade(HORN, 0.82) : HORN;
      }), { shine: 0.28 });
    });

    // Multi-layered white mane flowing down back & shoulders.
    hair(k, [
      { at: [0, -0.265, -0.144], w: 0.038, h: 0.018 },
      { at: [0, -0.17, -0.122], w: 0.078, h: 0.036 },
      { at: [0, -0.055, -0.064], w: 0.072, h: 0.044 },
      { at: [0, 0.03, -0.03], w: 0.058, h: 0.05 },
      { at: [0, 0.094, 0.01], w: 0.026, h: 0.034 },
    ], shade(MANE, 0.94), { sides: 58, steps: 32, depth: 0.16, tips: 0.046 });
    strand(k, [[0, 0.094, 0.02], [0.005, 0.072, 0.056], [0.014, 0.038, 0.072], [0.018, 0.016, 0.072]], [0.018, 0.019, 0.012, 0.002], MANE, { sides: 20 });
    both((s) => {
      strand(k, [[s * 0.032, 0.074, 0.002], [s * 0.056, 0.01, -0.022], [s * 0.072, -0.08, -0.062], [s * 0.064, -0.15, -0.09]], [0.014, 0.018, 0.016, 0.003], shade(MANE, 1.05), { sides: 20, flat: 0.65 });
      strand(k, [[s * 0.044, -0.02, -0.045], [s * 0.076, -0.11, -0.082], [s * 0.078, -0.18, -0.105]], [0.014, 0.017, 0.003], shade(MANE, 0.98), { sides: 18, flat: 0.6 });
    });
    // Embossed gold hair cuff binding the mane.
    k.add(sweep(smooth([
      { at: [0, -0.181, -0.123], w: 0.07, h: 0.037 },
      { at: [0, -0.174, -0.121], w: 0.074, h: 0.04 },
      { at: [0, -0.165, -0.119], w: 0.072, h: 0.038 },
      { at: [0, -0.156, -0.117], w: 0.074, h: 0.04 },
      { at: [0, -0.149, -0.115], w: 0.071, h: 0.038 },
    ], 16), { sides: 40, ends: ["open", "open"] }), (_x, y) => (Math.abs(y + 0.165) > 0.009 ? shade(GOLD, 0.85) : GOLD), { shine: 0.82 });

    // Braided beard with gold cuff ring and flared tuft.
    plait(k, [[0, -0.068, 0.108], [0, -0.104, 0.108], [0, -0.146, 0.096], [0, -0.175, 0.091]], 0.019, MANE, GOLD);
  });
}

function buildTrunk(k: Kit, m: Measures, beltCol: number): void {
  const { waist: w, chest: c, shoulder: s, unit: u, lean = 0 } = m;
  const n = 56;
  const torsoRings = smooth([
    { at: [0, w.y - 0.03 * u, 0], w: w.w * 1.04, h: w.h * 1.04 },
    { at: [0, w.y, 0], w: w.w, h: w.h },
    { at: [0, (w.y + c.y) * 0.5, lean * 0.45], w: (w.w + c.w) * 0.52, h: (w.h + c.h) * 0.52 },
    { at: [0, c.y, lean], w: c.w, h: c.h },
    { at: [0, s.y + 0.002, lean], w: c.w * 0.97, h: c.h * 0.87 },
    { at: [0, s.y + 0.036 * u, lean * 1.3], w: 0.05 * u, h: 0.045 * u },
  ], 36);
  k.add(sweep(torsoRings, { sides: n, ends: ["open", "open"], square: 2.3 }), (x, y, z) => {
    const pec = y > c.y - 0.01 * u && y < s.y && z > c.h * 0.65 && Math.abs(x) > 0.012 ? 1.06 : 1;
    const groove = Math.abs(x) < 0.008 && z > 0.04 && y < s.y ? 0.92 : 1;
    return shade(HIDE, pec * groove);
  });

  // Diagonal fur-trimmed hide pelt draped over left shoulder across the chest.
  const peltRows = Array.from({ length: 17 }, (_, i) => {
    const uIdx = (i / 16) * 2 - 1;
    const a = uIdx * 0.94;
    const yBase = c.y + 0.002 + uIdx * 0.045 * u + Math.sin(uIdx * 2.2) * 0.008;
    return Array.from({ length: 11 }, (__, j): V3 => {
      const d = ((j / 10) * 2 - 1) * 0.035;
      const jag = i % 2 && j === 0 ? -0.012 : 0;
      const crown = Math.cos((j / 10 - 0.5) * Math.PI) * 0.006;
      return [
        a * c.w * 0.94 - d * 0.42,
        yBase + d * u * 1.15 + jag,
        Math.sqrt(1 - Math.min(0.96, a * a)) * c.h * 1.14 + lean + 0.007 + crown,
      ];
    });
  }).reverse();
  k.add(sheet(peltRows, 0.008), (_x, y) => (y < w.y + 0.04 ? shade(PELT, 0.92) : PELT));
  // Rolled leather border strap along the upper edge of the pelt.
  const strapPts = Array.from({ length: 15 }, (_, i) => {
    const uIdx = (i / 14) * 2 - 1;
    const a = uIdx * 0.92;
    const yBase = c.y + 0.002 + uIdx * 0.045 * u + Math.sin(uIdx * 2.2) * 0.008;
    return {
      at: [a * c.w * 0.92 - 0.014, yBase + 0.035 * u, Math.sqrt(1 - Math.min(0.96, a * a)) * c.h * 1.16 + lean + 0.009] as V3,
      w: 0.006,
      h: 0.004,
    };
  });
  k.add(sweep(strapPts, { sides: 14, side: [0, 1, 0], ends: ["open", "open"] }), DARK_LEATHER);

  // Thick leather belt with stitched bevelled borders and brass studs.
  const beltS: V3 = [w.w * 1.09, 1, w.h * 1.09];
  k.add(lathe([[1.0, -0.017 * u], [1.06, -0.013 * u], [1.06, 0.013 * u], [1.0, 0.017 * u]], 48, { square: 2.3, ends: ["open", "open"] }), (_x, y) => (Math.abs(y) > 0.012 * u ? shade(beltCol, 0.78) : beltCol), { y: w.y, s: beltS });
  for (let i = 0; i < 18; i++) {
    const a = ((i + 0.5) / 18) * Math.PI * 2;
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    const f = (Math.abs(ca) ** 2.3 + Math.abs(sa) ** 2.3) ** (-1 / 2.3);
    const [bx, bz] = [ca * f * beltS[0] * 1.06, sa * f * beltS[2] * 1.06];
    if (bz > w.h * 0.8 && Math.abs(bx) < 0.035) continue;
    k.add(new SphereGeometry(0.005, 14, 10), GOLD, { x: bx, y: w.y, z: bz, shine: 0.82 });
  }
}

function buildKilt(k: Kit, m: Measures, side: 1 | -1): void {
  const { waist: w, unit: u } = m;
  const hem = w.y - 0.1 * u;
  k.follow(side > 0 ? "legL" : "legR", withLeg(m), () => {
    const rows = Array.from({ length: 18 }, (_, r) => 1 - r / 17).map((t) =>
      Array.from({ length: 40 }, (_, i) => {
        const a = (i / 39) * Math.PI;
        const x = side * Math.sin(a) * w.w * (1.04 + t * 0.48);
        const z = Math.cos(a) * w.h * (1.04 + t * 0.58);
        const jag = t > 0.72 ? (i % 3 === 0 ? -0.02 * u : 0.003) * t : 0;
        const fold = Math.sin(a * 6) * 0.009 * t;
        return [x * (1 + fold), w.y - t * (w.y - hem) + jag, z * (1 + fold)] as V3;
      }),
    );
    k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0.005), (_x, y) => (y < hem + 0.026 * u ? shade(PELT, 0.86) : PELT));
    // Layered rawhide tasset panel on each hip with stitched leather trim.
    const tRows = Array.from({ length: 10 }, (_, r) => r / 9).map((t) =>
      Array.from({ length: 11 }, (__, c) => (c / 10 - 0.5)).map((off): V3 => {
        const a = Math.PI * 0.5 + off;
        return [
          side * Math.sin(a) * w.w * (1.09 + t * 0.48),
          w.y - t * 0.082 * u - (Math.abs(off) < 0.2 && t === 1 ? 0.015 * u : 0),
          Math.cos(a) * w.h * (1.09 + t * 0.48),
        ];
      }),
    );
    k.add(sheet(side > 0 ? tRows.reverse() : tRows, 0.005), (_x, y) => (y < w.y - 0.068 * u ? DARK_LEATHER : LEATHER));
  });
}

function buildChestGear(k: Kit, f: Fit): void {
  const { m, banner } = f;
  const u = m.unit;

  // Carved beast-skull pauldron on the right shoulder (-x) with leather harness straps.
  k.group({ x: -m.shoulder.x * 1.05, y: m.shoulder.y + 0.034 * u, z: 0.012, ry: -0.75, rx: 0.3, s: u * 1.15 }, () => beastSkull(k));
  k.add(sweep(smooth([
    { at: [-m.shoulder.x * 0.95, m.shoulder.y + 0.028 * u, -0.02], w: 0.012, h: 0.005 },
    { at: [-m.chest.w * 0.4, m.chest.y + 0.015 * u, m.chest.h * 1.08], w: 0.012, h: 0.005 },
    { at: [m.waist.w * 0.65, m.waist.y + 0.02 * u, m.waist.h * 1.12], w: 0.012, h: 0.005 },
  ], 14), { sides: 16, side: [0, 1, 0] }), DARK_LEATHER);

  // Overlapping bone shoulder plates on left shoulder (+x) with leather ties & gold rivets.
  for (let i = 0; i < 3; i++) {
    k.group({ x: m.shoulder.x * (1.0 + i * 0.1), y: m.shoulder.y + (0.034 - i * 0.024) * u, rz: -0.35 - i * 0.28 }, () => {
      k.add(sweep(smooth([
        { at: [0, 0, -0.068 * u], w: 0.013, h: 0.008 },
        { at: [0.002, 0.014, -0.032 * u], w: 0.021, h: 0.011 },
        { at: [0.003, 0.018, 0], w: 0.023, h: 0.012 },
        { at: [0.002, 0.014, 0.032 * u], w: 0.021, h: 0.011 },
        { at: [0, 0, 0.068 * u], w: 0.013, h: 0.008 },
      ], 26), { sides: 24, ends: [0.01, 0.01], side: [1, 0, 0] }), i % 2 ? shade(BONE, 0.88) : BONE);
      for (const rz of [-0.035 * u, 0.035 * u]) {
        k.add(new SphereGeometry(0.0046, 12, 8), GOLD, { x: 0.012, y: 0.016, z: rz, shine: 0.82 });
      }
    });
  }

  // Claw necklace with gold centerpiece claw & beads.
  k.add(sweep(Array.from({ length: 24 }, (_, i) => {
    const a = ((i / 23) * 2 - 1) * 1.05;
    return { at: [Math.sin(a) * m.chest.w * 0.84, m.shoulder.y - (0.01 + Math.cos(a) * 0.022) * u, Math.cos(a) * m.chest.h * 1.1] as V3, w: 0.004 };
  }), { sides: 14, side: [0, 1, 0] }), DARK_LEATHER);
  for (let i = 0; i < 9; i++) {
    const a = (i - 4) * 0.23;
    const fx = Math.sin(a) * m.chest.w * 0.83;
    const fy = m.shoulder.y - (0.018 + Math.cos(a) * 0.025) * u;
    const fz = Math.cos(a) * m.chest.h * 1.13;
    k.add(shape.cone(0.0085 * u, (0.028 + (i === 4 ? 0.016 : (i % 2) * 0.009)) * u, 16), i === 4 ? GOLD : BONE, { x: fx, y: fy, z: fz, rx: Math.PI, rz: -a * 0.4, shine: i === 4 ? 0.8 : 0.3 });
    if (i < 8) k.add(shape.gem(0.0045), GOLD, { x: fx + 0.01, y: fy + 0.01, z: fz, shine: 0.7 });
  }

  // Richly folded banner tabards front and back with gold border (held clear of the kilt).
  const tabardFolded = (back: boolean): void => {
    const dir = back ? -1 : 1;
    const y0 = m.waist.y - 0.004;
    const half = back ? 0.046 : 0.04;
    const long = 0.154;
    const rows = Array.from({ length: 14 }, (_, r) => r / 13).map((t) =>
      Array.from({ length: 17 }, (__, c) => (c / 16) * 2 - 1).map((s): V3 => [
        s * dir * half * u * (0.85 + t * 0.38),
        y0 - t * long * u - (t === 1 && Math.abs(s) < 0.2 ? 0.02 * u : 0),
        dir * (m.waist.h * (back ? 1.66 : 1.56) + t * 0.036 * u + Math.cos(s * Math.PI * 2) * 0.006 * t),
      ]),
    );
    k.add(sheet(rows.reverse(), 0.005), (_x, y) => (y < y0 - long * u * 0.88 ? GOLD : banner), { crisp: true, ry: f.trunk });
  };
  tabardFolded(false);
  tabardFolded(true);

  // Belt beast-skull buckle.
  k.group({ y: m.waist.y, z: m.waist.h * 1.22, s: u * 0.66 }, () => beastSkull(k));

  // Carved hunting horn at left hip with gold rim band & hollow mouth.
  const hornCurve: Ring[] = smooth([
    { at: [m.waist.w * 1.1, m.waist.y - 0.01, 0.052], w: 0.0075 },
    { at: [m.waist.w * 1.26, m.waist.y - 0.032, 0.044], w: 0.011 },
    { at: [m.waist.w * 1.38, m.waist.y - 0.052, 0.024], w: 0.016 },
    { at: [m.waist.w * 1.43, m.waist.y - 0.06, -0.022], w: 0.024 },
  ], 26);
  k.add(sweep(hornCurve, { sides: 28, ends: [0.004, -0.014] }), (_x, _y, z) => (z < -0.01 ? shade(HORN, 0.85) : BONE), { shine: 0.25 });
  k.add(sweep([hornCurve[hornCurve.length - 3]!, hornCurve[hornCurve.length - 1]!], { sides: 28, ends: ["open", "open"] }), GOLD, { shine: 0.8 });
}

function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const size = 0.028 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  const side = Math.sign(at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.84, 20, 14), shade(HIDE, 0.9), { x: c * 0.28, z: d * 0.28, s: [1, 1.05, 1] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const pts = Array.from({ length: 8 }, (_, idx): Ring => {
        const t = idx / 7;
        const e = wrist + a + (b - a) * t;
        const kn = idx === 2 || idx === 4 ? 1.18 : 0.94;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.16) * kn };
      });
      k.add(sweep(pts, { sides: 14, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(HIDE, 0.96));
    };
    [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.68, 3.9 - Math.abs(i - 1.5) * 0.15, 0.85, 0.23));
    finger(0.54, -0.35, -2.05, 0.9, 0.24, 0.15);
  });
  // Layered leather & bone-guarded bracer wrapped tightly round forearm.
  bracer(k, at, from, 0.3, 0.86, 0.028 * m.arm, 0x7d5638);
  for (const t of [0.42, 0.62]) bracer(k, at, from, t, t + 0.08, 0.0315 * m.arm, BONE, 0.2, 0.88);
  for (const t of [0.36, 0.52, 0.72]) {
    const p = mix(at, from, t);
    k.add(new SphereGeometry(0.0042 * m.unit, 12, 8), GOLD, { x: p[0] + side * 0.022 * m.arm, y: p[1], z: p[2] + 0.01 * m.arm, shine: 0.75 });
  }
}

function buildFoot(k: Kit, m: Measures, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const u = m.unit;
  // Sculpted goat/beastborn hock & fetlock.
  k.add(sweep(smooth([
    { at: [x, y - 0.012 * u, z + 0.008 * u], w: 0.022 * m.leg },
    { at: [x, y + 0.028 * u, z - 0.024 * u], w: 0.025 * m.leg },
    { at: mix(ankle, knee, 0.75), w: 0.038 * m.leg },
    { at: [knee[0], knee[1] + 0.006, knee[2]], w: 0.034 * m.leg },
  ], 22), { sides: 30, ends: ["open", 0.01] }), FUR);
  // Shaggy fetlock fur collar with ragged tufts.
  k.add(ragged(sweep(smooth([
    { at: [x, y - 0.014, z], w: 0.047 },
    { at: [x, y + 0.046, z - 0.022], w: 0.034 },
  ], 8), { sides: 36, ends: ["open", "open"] }), 36, 0.016), shade(FUR, 1.12));
  // Split cloven hooves (two distinct keratin toes + dewclaws).
  const hoofCol = 0x5d4a40;
  for (const s of [-1, 1]) {
    k.add(sweep(smooth([
      { at: [x + s * 0.014 * m.leg, y - 0.04 * u, z + 0.016 * u], w: 0.017 * m.leg, h: 0.024 * m.leg },
      { at: [x + s * 0.012 * m.leg, y - 0.006 * u, z + 0.01 * u], w: 0.014 * m.leg, h: 0.018 * m.leg },
    ], 10), { sides: 24, ends: [0, 0], square: 2.2 }), (_px, py) => (py < y - 0.03 * u ? shade(hoofCol, 0.85) : hoofCol), { shine: 0.25 });
  }
  both((s) => k.add(spike(0.007, 0.018, 14), hoofCol, { x: x + s * 0.016, y: y - 0.018, z: z - 0.018, rx: -2.5 }));
}

function buildWeapon(k: Kit, f: Fit): void {
  const foot = -f.handR[1] / f.m.unit + 0.012;
  // Gnarled wooden shaft with leather hand grip and butt spike.
  k.add(sweep(smooth([
    { at: [0, foot, 0], w: 0.014 },
    { at: [0.002, -0.06, 0], w: 0.013 },
    { at: [0, 0, 0], w: 0.0145 },
    { at: [0.003, 0.14, 0], w: 0.0125 },
    { at: [0, 0.36, 0], w: 0.0135 },
  ], 34), { sides: 30, ends: ["open", "open"] }), (_x, y) => (Math.abs(y) < 0.048 ? DARK_LEATHER : Math.sin(y * 95) > 0.4 ? shade(WOOD, 0.9) : WOOD));
  k.add(spike(0.014, 0.045, 20), BONE, { y: foot - 0.018, rx: Math.PI, shine: 0.2 });

  // Carved bone spearhead with bevelled central ridge, serrated notch and side bone tines.
  const bladeRings: Ring[] = smooth([
    { at: [0, 0.34, 0], w: 0.017, h: 0.011 },
    { at: [0, 0.368, 0], w: 0.027, h: 0.012 },
    { at: [0, 0.395, 0], w: 0.039, h: 0.014 },
    { at: [0, 0.445, 0], w: 0.031, h: 0.012 },
    { at: [0, 0.49, 0], w: 0.015, h: 0.008 },
    { at: [0, 0.528, 0], w: 0.002, h: 0.002 },
  ], 18);
  k.add(sweep(bladeRings, { sides: 16, ends: ["open", 0.002] }), (x, y) => (Math.abs(x) < 0.009 && y > 0.37 ? shade(BONE, 0.88) : BONE), { facet: true, shine: 0.25 });
  both((s) => k.add(point([s * 0.02, 0.375, 0], [s * 0.054, 0.375, 0], [s * 0.066, 0.424, 0], 0.012, { sides: 16 }), BONE));

  // Gold ferrule collar & leather binding straps.
  k.add(lathe([[0.018, 0.33], [0.021, 0.34], [0.018, 0.35]], 32, { ends: ["open", "open"] }), GOLD, { shine: 0.78 });
  k.add(lathe([[0.018, 0.312], [0.018, 0.33]], 32, { ends: ["open", "open"] }), LEATHER);

  // Flowing twin feathered/cloth streamers in banner colour and cream.
  for (const [s, c] of [[1, f.banner], [-1, 0xd9d4c8]] as const) {
    k.group({ x: s * 0.012, y: 0.31, rz: Math.PI + s * 0.28 }, () => {
      const rows = Array.from({ length: 14 }, (_, r) => r / 13).map((t) => {
        const w = t < 0.6 ? 0.005 + t * 0.024 : 0.019 * (1 - (t - 0.6) / 0.4);
        const wave = Math.sin(t * 5.2) * 0.006;
        return Array.from({ length: 9 }, (__, col) => (col / 8) * 2 - 1).map((u): V3 => [
          u * w,
          t * (0.11 + (1 - Math.abs(u)) * 0.002),
          wave + (1 - Math.abs(u)) * 0.004,
        ]);
      });
      k.add(sheet(rows, 0.003), (_x, y) => (y > 0.088 && s > 0 ? GOLD : c));
    });
  }
}

/** Very-high-detail Dire Wolf (`x1`..`x8`), matching Fenris's exact joint tree. */
function buildWolf(k: Kit, banner: number): void {
  const [GREY, PALE, DARK] = [0x8f97a3, 0xe6e6e4, 0x68707e];
  k.part("x1", [0, 0.2, 0], () => {
    const coat: Paint = (_x, y, z) => {
      const back = Math.max(0, (y - 0.25) * 10);
      const belly = Math.max(0, (0.205 - y) * 12);
      const chest = z > 0.07 && y < 0.24 ? (z - 0.07) * 8 : 0;
      if (belly > 0 || chest > 0) return tone(GREY, PALE, Math.max(belly, chest));
      return tone(GREY, DARK, back);
    };
    const bodyRings = smooth([
      { at: [0, 0.24, -0.215], w: 0.036, h: 0.042 },
      { at: [0, 0.236, -0.165], w: 0.065, h: 0.067 },
      { at: [0, 0.236, -0.07], w: 0.056, h: 0.058 },
      { at: [0, 0.232, 0.03], w: 0.072, h: 0.08 },
      { at: [0, 0.248, 0.105], w: 0.07, h: 0.084 },
      { at: [0, 0.264, 0.145], w: 0.05, h: 0.062 },
    ], 72);
    k.add(sweep(bodyRings, { sides: 68, ends: [0.022, 0.02] }), coat);

    // Sleek layered shoulder hackles & chest ruff.
    pelt(k, bodyRings, [
      { t: 0.62, from: Math.PI * 0.25, to: Math.PI * 0.75, n: 9 },
      { t: 0.72, from: Math.PI * 0.2, to: Math.PI * 0.8, n: 11 },
      { t: 0.82, from: Math.PI * 0.15, to: Math.PI * 0.85, n: 12 },
      { t: 0.91, from: Math.PI * 0.1, to: Math.PI * 0.9, n: 12 },
    ], () => ({
      long: 0.048,
      w: 0.015,
      flow: [0, 0.05, -1],
      lift: 0.14,
      colour: DARK,
      tip: shade(GREY, 0.9),
      flat: true,
    }));
    // Shoulder ruff tufts blending down the chest.
    for (let i = 0; i < 15; i++) {
      const a = (i - 7) * 0.16;
      k.add(shape.cone(0.018, 0.065, 14), i % 2 ? DARK : GREY, { x: Math.sin(a) * 0.054, y: 0.282 - Math.abs(i - 7) * 0.006, z: 0.062 + Math.cos(a) * 0.025, rx: -1.85, s: [1, 1, 0.65] });
    }
    pelt(k, bodyRings, [
      { t: 0.84, from: -Math.PI * 0.78, to: -Math.PI * 0.22, n: 8 },
      { t: 0.94, from: -Math.PI * 0.82, to: -Math.PI * 0.18, n: 8 },
    ], () => ({
      long: 0.042,
      w: 0.013,
      flow: [0, -0.9, -0.35],
      lift: 0.16,
      colour: PALE,
      tip: shade(PALE, 0.92),
      flat: true,
    }));

    const buildWolfLeg = (name: "x3" | "x4" | "x5" | "x6", s: 1 | -1, front: boolean, step: number): void => {
      const z = front ? 0.09 : -0.165;
      k.part(name, [s * 0.04, 0.22, z], () => {
        const line: [V3, number, number][] = front
          ? [
              [[s * 0.046, 0.235, z], 0.035, 0.046],
              [[s * 0.052, 0.145, z - 0.008], 0.025, 0.03],
              [[s * 0.052, 0.075, z + step * 0.5], 0.019, 0.021],
              [[s * 0.052, 0.026, z + step], 0.0195, 0.02],
            ]
          : [
              [[s * 0.044, 0.24, z], 0.037, 0.058],
              [[s * 0.054, 0.155, z + 0.02], 0.028, 0.038],
              [[s * 0.054, 0.09, z - 0.036 + step * 0.5], 0.018, 0.021],
              [[s * 0.054, 0.026, z - 0.016 + step], 0.0185, 0.019],
            ];
        const legRings = smooth(line.map(([at, w, h]) => ({ at, w, h })), 34);
        k.add(sweep(legRings, { sides: 40, ends: ["open", "open"] }), (_x, y) => tone(PALE, GREY, Math.min(1, Math.max(0, (y - 0.06) * 8))));
        for (let i = 0; i < 5; i++) {
          const py = 0.105 + i * 0.024;
          const pz = line[1]![0][2] - 0.018;
          lock(k, { at: [s * 0.052, py, pz], out: [s * 0.2, -0.2, -1] }, { long: 0.028, w: 0.009, flow: [0, -0.8, -0.6], lift: 0.15, colour: GREY, tip: PALE, flat: true });
        }
        // Sculpted paw with 4 articulated toes, pads and claws.
        const [px, , pz] = line[3]![0];
        k.add(sweep(smooth([
          { at: [px, 0.018, pz - 0.018], w: 0.02, h: 0.016 },
          { at: [px, 0.019, pz + 0.008], w: 0.025, h: 0.018 },
          { at: [px, 0.014, pz + 0.024], w: 0.022, h: 0.013 },
        ], 10), { sides: 24, ends: [0.006, 0.005] }), PALE);
        for (const t of [-1.5, -0.5, 0.5, 1.5]) {
          const tx = px + t * 0.0105;
          const tz = pz + 0.036 - Math.abs(t) * 0.004;
          k.add(sweep(smooth([
            { at: [tx * 0.99, 0.015, pz + 0.012], w: 0.0055, h: 0.0065 },
            { at: [tx, 0.012, tz], w: 0.005, h: 0.006 },
          ], 6), { sides: 16, ends: ["open", 0.003] }), PALE);
          k.add(spike(0.0032, 0.014, 12), 0x2c2624, { x: tx, y: 0.009, z: tz + 0.007, rx: 1.7 });
        }
      });
    };
    buildWolfLeg("x3", 1, true, 0.02);
    buildWolfLeg("x4", -1, true, -0.016);
    buildWolfLeg("x5", 1, false, -0.02);
    buildWolfLeg("x6", -1, false, 0.02);

    // Bushy tail with soft bend & combed fur profile.
    k.part("x7", [0, 0.258, -0.205], () => k.soft((_x, _y, z) => (-0.19 - z) / 0.05, () => {
      const tailRings = smooth([
        { at: [0, 0.256, -0.2], w: 0.021 },
        { at: [0, 0.248, -0.25], w: 0.036 },
        { at: [0, 0.2, -0.3], w: 0.044 },
        { at: [0, 0.14, -0.326], w: 0.029 },
        { at: [0, 0.098, -0.33], w: 0.004 },
      ], 44);
      k.add(sweep(tailRings, { sides: 44, ends: ["open", 0.005] }), (_x, y) => tone(DARK, GREY, Math.min(1, Math.max(0, (y - 0.12) * 8))));
    }));

    // Neck, ornate banner collar, sculpted wolf head and articulated jaw.
    k.part("x2", [0, 0.265, 0.115], () => {
      k.soft((_x, _y, z) => (z - 0.08) / 0.08, () => {
        const neckRings = smooth([
          { at: [0, 0.255, 0.085], w: 0.064, h: 0.078 },
          { at: [0, 0.3, 0.145], w: 0.056, h: 0.064 },
          { at: [0, 0.336, 0.185], w: 0.048, h: 0.052 },
        ], 26);
        k.add(sweep(neckRings, { sides: 40, ends: ["open", "open"] }), (_x, y) => (y > 0.305 ? DARK : GREY));
        pelt(k, neckRings, [
          { t: 0.35, from: Math.PI * 0.18, to: Math.PI * 0.82, n: 9 },
          { t: 0.58, from: Math.PI * 0.2, to: Math.PI * 0.8, n: 8 },
          { t: 0.78, from: Math.PI * 0.2, to: Math.PI * 0.8, n: 8 },
        ], () => ({ long: 0.036, w: 0.012, flow: [0, -0.3, -0.9], lift: 0.14, colour: DARK, tip: shade(GREY, 0.9), flat: true }));
      });

      // Banner-coloured collar with thin gold piping, studs and hanging gold medallion tag.
      k.add(sweep([
        { at: [0, 0.283, 0.125], w: 0.065, h: 0.073 },
        { at: [0, 0.286, 0.129], w: 0.067, h: 0.075 },
        { at: [0, 0.296, 0.139], w: 0.067, h: 0.075 },
        { at: [0, 0.305, 0.147], w: 0.065, h: 0.072 },
        { at: [0, 0.309, 0.15], w: 0.061, h: 0.068 },
      ], { sides: 44, ends: [0, 0] }), byCell(44, (j) => (j === 0 || j === 3 ? GOLD : banner)), { shine: 0.25 });
      for (let i = 0; i < 12; i++) {
        const a = ((i + 0.5) / 12) * Math.PI * 2;
        k.add(new SphereGeometry(0.005, 12, 8), GOLD, { x: Math.cos(a) * 0.066, y: 0.295 + Math.sin(a) * 0.01, z: 0.138 + Math.sin(a) * 0.062, shine: 0.8 });
      }
      k.add(shape.cylinder(0.017, 0.017, 0.008, 32), GOLD, { y: 0.243, z: 0.19, rx: 1.2, shine: 0.82 });
      k.add(shape.gem(0.008), banner, { y: 0.242, z: 0.196, s: [0.8, 0.8, 0.5] });

      k.group({ y: 0.352, z: 0.2, rx: 0.12, s: 1.12 }, () => {
        const headRings = smooth([
          { at: [0, 0, -0.045], w: 0.042, h: 0.044 },
          { at: [0, 0.006, -0.004], w: 0.059, h: 0.052 },
          { at: [0, -0.002, 0.03], w: 0.045, h: 0.041 },
          { at: [0, -0.012, 0.058], w: 0.027, h: 0.025 },
          { at: [0, -0.014, 0.106], w: 0.02, h: 0.018 },
        ], 52);
        k.add(sweep(headRings, { sides: 58, ends: [0.012, 0.007] }), (x, y, z) => {
          if (y < -0.008 && z > -0.02) return PALE;
          if (Math.abs(x) > 0.036 && y < 0.01) return PALE;
          if (z > 0.018 && y > 0.007) return DARK;
          return GREY;
        });

        // Wet black nose pad + nostril cavities + upper fangs.
        k.add(new SphereGeometry(0.0115, 22, 16), 0x242022, { y: -0.005, z: 0.112, s: [1.15, 0.82, 0.85], shine: 0.3 });
        both((s) => {
          k.add(shape.gem(0.0038), 0x100e10, { x: s * 0.0055, y: -0.007, z: 0.119 });
          k.add(shape.cone(0.0042, 0.015, 12), 0xffffff, { x: s * 0.011, y: -0.026, z: 0.095, rx: Math.PI });
          k.add(shape.cone(0.003, 0.009, 10), 0xf6eedb, { x: s * 0.014, y: -0.023, z: 0.078, rx: Math.PI });
        });

        // Articulated lower jaw (`x8`) with pink tongue & lower fangs.
        k.part("x8", [0, -0.024, 0.03], () => {
          k.add(sweep(smooth([
            { at: [0, -0.028, 0.026], w: 0.022, h: 0.012 },
            { at: [0, -0.034, 0.062], w: 0.017, h: 0.0095 },
            { at: [0, -0.034, 0.098], w: 0.0125, h: 0.0075 },
          ], 18), { sides: 24, ends: ["open", 0.005] }), PALE);
          k.add(sweep(smooth([
            { at: [0, -0.024, 0.042], w: 0.011, h: 0.003 },
            { at: [0, -0.026, 0.084], w: 0.009, h: 0.0025 },
          ], 10), { sides: 16, ends: [0.002, 0.003] }), 0xc8646e);
          both((s) => {
            k.add(shape.cone(0.0042, 0.016, 12), 0xffffff, { x: s * 0.009, y: -0.021, z: 0.09 });
            k.add(shape.cone(0.0028, 0.009, 10), 0xf6eedb, { x: s * 0.012, y: -0.023, z: 0.074 });
          });
        });

        // Eyes, hollowed ears & cheek fur tufts.
        both((s) => {
          k.add(new SphereGeometry(0.0115, 20, 14), 0x1e1a18, { x: s * 0.0285, y: 0.018, z: 0.032, s: [1.05, 0.95, 0.65] });
          k.add(new SphereGeometry(0.0098, 20, 14), 0xffc83a, { x: s * 0.0285, y: 0.018, z: 0.0345, s: [1, 0.9, 0.7] });
          k.add(shape.gem(0.0054), 0x1f1613, { x: s * 0.0285, y: 0.018, z: 0.0415 });
          k.add(shape.gem(0.0025), 0xffffff, { x: s * 0.031, y: 0.021, z: 0.043 });

          k.add(sweep(smooth([
            { at: [s * 0.034, 0.03, -0.012], w: 0.023, h: 0.011 },
            { at: [s * 0.042, 0.068, -0.016], w: 0.016, h: 0.008 },
            { at: [s * 0.043, 0.102, -0.012], w: 0.002, h: 0.002 },
          ], 16), { sides: 22, ends: ["open", 0.002] }), (_x, y) => (y > 0.07 ? DARK : GREY));
          k.add(sweep(smooth([
            { at: [s * 0.033, 0.036, -0.004], w: 0.012, h: 0.004 },
            { at: [s * 0.04, 0.066, -0.009], w: 0.009, h: 0.003 },
            { at: [s * 0.042, 0.088, -0.009], w: 0.002, h: 0.0015 },
          ], 12), { sides: 16, ends: ["open", 0.001] }), 0x544a48);

          for (let i = 0; i < 4; i++) {
            k.add(shape.cone(0.015, 0.048, 14), PALE, { x: s * (0.046 + i * 0.005), y: -0.016 - i * 0.006, z: -0.004 - i * 0.01, rx: -2.05, rz: s * 0.55, s: [0.65, 1, 1] });
          }
        });
      });
    });
  });
}

function buildFenris(k: Kit, banner: number): void {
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
    dress: { tunic: banner, sleeve: HIDE, cuff: HIDE, legs: FUR, boots: FUR, belt: 0x6e4a30 },
    skin: HIDE,
    foreL: seen(left.end, left.mid),
    shaft: seen(hands.R, hands.L),
    trunk: -twist * 0.3,
    twoHands: false,
  };

  k.group({ x: X }, () => {
    k.part("rider", [0, 0, 0], () => {
      both((side) => {
        const hip: V3 = [side * m.hip.x, m.hip.y, 0];
        const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
        const { mid, end } = elbow(hip, [side * m.hip.x * 1.35, m.hip.y - (m.thigh + m.shin) * 0.985, forward], m.thigh, m.shin, [side * 0.15, 0, 1]);
        k.part(side > 0 ? "legL" : "legR", hip, () => {
          k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
          k.add(sweep(smooth([
            { at: lerp(hip, mid, 0.05), w: 0.038 * m.leg },
            { at: lerp(hip, mid, 0.42), w: 0.041 * m.leg },
            { at: lerp(hip, mid, 0.8), w: 0.035 * m.leg },
            { at: lerp(hip, mid, 1.05), w: 0.032 * m.leg },
          ], 24), { sides: 36, ends: ["open", 0.015 * m.leg] }), FUR);
          buildKilt(k, m, side);
          k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, m, end, mid));
        });
      });

      k.part("chest", [0, m.waist.y, 0], () => {
        k.soft((_x, y) => (y - m.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, m, 0x6e4a30)));
        k.group({ ry: twist }, () => {
          k.group({ z: m.lean ?? 0 }, () => buildChestGear(k, m.lean ? { ...fit, m: { ...m, shoulder: { ...m.shoulder, z: 0 } } } : fit));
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
                  const rings = smooth([
                    { at: lerp(shoulder, mid, -0.14), w: 0.03 * m.arm },
                    { at: lerp(shoulder, mid, 0.2), w: 0.041 * m.arm },
                    { at: lerp(shoulder, mid, 0.55), w: 0.037 * m.arm },
                    { at: lerp(shoulder, mid, 0.88), w: 0.03 * m.arm },
                    { at: lerp(mid, end, 0.22), w: 0.032 * m.arm },
                    { at: lerp(mid, end, 0.55), w: 0.029 * m.arm },
                    { at: lerp(mid, end, 0.84), w: 0.024 * m.arm },
                  ], 46);
                  k.add(sweep(rings, { sides: 44, ends: [0.014 * m.arm, "open"] }), HIDE);
                });
                buildHand(k, m, end, mid);
                hold(end);
              });
            });
          };

          buildArm(-1, hands.R, hintR, (handPt) => {
            k.part("weapon", handPt, () => k.group({ x: handPt[0], y: handPt[1], z: handPt[2], ry: -twist, s: m.unit }, () => buildWeapon(k, fit)));
          });
          buildArm(1, hands.L, hintL, () => {});
        });
      });
    });
  });

  k.group({ x: WOLF, z: 0.05, ry: 0.0, s: 1.12 }, () => buildWolf(k, banner));
}

export const fenris: Finished = {
  gait: FENRIS.gait,
  build: buildFenris,
};
