// High-detail Shadowfang (docs/art/high-detail.md): fierce scarred face with lowered heavy brows, sleek combed hair, smooth
// braided topknot and layered streaked beard; fluted dark plate cuirass with pectoral bevels, lapped faulds, gorget, 4-lame
// spiked pauldrons, articulated arm/leg armor, straps & rivets; silky 11-fold cloak with bevelled sword crest; and diamond-section
// fullered greatsword with parrying lugs and wire-bound grip.
import { SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { dome, elbow, lathe, oval, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead } from "../body";
import { BODY, DRESS, SET } from "../shadowfang";
import type { Finished } from "../finished";
import { byCell, CREST, gaze } from "../hero-form";
import { along, HALF, mirrored, strand } from "../heroes-16";
import { both, DARK_LEATHER, type Fit, GOLD, LEATHER, MAIL, type Measures, shade } from "../soldier";

const SKIN = 0xd6a07c;
const HAIR = 0x2e2a30;
const GREY = 0x8e8c94;
const PLATE = 0x76808f;
const DEEP = 0x565e6d;
const RED = 0x9c2f2c;
const EDGE_STEEL = 0xe6ecf2;
const BLADE_MID = 0xb0bac6;
const FULLER = 0x677080;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];
const mailLinks = (colour: number, cell = 0.0048, round = 24): Paint => (x, y, z) =>
  shade(colour, (Math.floor(y / cell) + Math.floor((Math.atan2(z, x) / (Math.PI * 2) + 1) * round)) % 2 ? 0.91 : 1.05);
/** Normalized projection `t` along segment `a` -> `b`. */
const alongT = (a: V3, b: V3, x: number, y: number, z: number): number => {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  return ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz || 1);
};

function rivet(k: Kit, at: V3, r = 0.004, colour = GOLD, shine = 0.85): void {
  k.add(new SphereGeometry(r, 6, 4), colour, { x: at[0], y: at[1], z: at[2], shine });
}

function strapWithBuckle(k: Kit, a: V3, b: V3, w = 0.0075, buckleAt = 0.5): void {
  const m = lerp(a, b, buckleAt);
  k.add(sweep([
    { at: a, w, h: 0.003 },
    { at: m, w, h: 0.0035 },
    { at: b, w, h: 0.003 },
  ], { sides: 6, ends: ["open", "open"], side: [0, 1, 0] }), DARK_LEATHER);
  k.add(shape.box(w * 1.45, w * 1.45, 0.0065), GOLD, { x: m[0], y: m[1], z: m[2], shine: 0.82 });
}

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    // High-resolution sculpted face & jaw.
    k.add(sweep(smooth([
      { at: [0, -0.084, 0.018], w: 0.022 * 1.3, h: 0.02 },
      { at: [0, -0.064, 0.01], w: 0.045 * 1.3, h: 0.045 },
      { at: [0, -0.024, 0.004], w: 0.0625, h: 0.0635 },
      { at: [0, 0.024, 0], w: 0.066, h: 0.066 },
      { at: [0, 0.058, -0.004], w: 0.051, h: 0.053 },
    ], 10), { sides: 24, ends: [0.004, 0.014] }), SKIN);
    k.add(sweep(smooth([
      { at: [0, -0.138, -0.012], w: 0.056, h: 0.052 },
      { at: [0, -0.09, -0.008], w: 0.049, h: 0.047 },
      { at: [0, -0.05, -0.004], w: 0.045, h: 0.044 },
    ], 6), { sides: 18, ends: ["open", "open"] }), shade(SKIN, 0.88));

    // Sculpted nose with bridge, tip and nostril wings.
    k.add(sweep(smooth([
      { at: [0, 0.018, 0.062], w: 0.007, h: 0.007 },
      { at: [0, -0.008, 0.074], w: 0.01, h: 0.011 },
      { at: [0, -0.022, 0.078], w: 0.0125, h: 0.011 },
      { at: [0, -0.028, 0.067], w: 0.009, h: 0.007 },
    ], 8), { sides: 12, ends: ["open", 0.003] }), shade(SKIN, 0.96));
    both((s) => k.add(new SphereGeometry(0.006, 8, 6), shade(SKIN, 0.93), { x: s * 0.0105, y: -0.022, z: 0.067 }));

    // Grim mouth.
    k.add(sweep([-0.02, -0.009, 0, 0.009, 0.02].map((x) => ({
      at: [x, -0.046 - Math.abs(x) * 0.08, 0.059 - x * x * 12] as V3,
      w: Math.abs(x) > 0.015 ? 0.0018 : 0.004,
    })), { sides: 6, ends: [0.001, 0.001], side: [0, 1, 0] }), 0x8d5146);

    // Fierce eyes hooded by heavy low frowning brows & upper eyelid fold.
    both((s) => {
      gaze(k, s, [0.0275, 0.0, 0.059], 0.0122, 0x2c2220, { tall: 0.92, white: 0xeadfce });
      // Upper eyelid hood + frowning brow ridge.
      k.add(sweep(smooth([
        { at: [s * 0.013, 0.008, 0.063], w: 0.0032, h: 0.003 },
        { at: [s * 0.027, 0.012, 0.063], w: 0.0038, h: 0.0032 },
        { at: [s * 0.042, 0.011, 0.054], w: 0.0025, h: 0.0025 },
      ], 6), { sides: 6, ends: [0.001, 0.001], side: [0, 1, 0] }), shade(SKIN, 0.84));
      k.add(sweep(smooth([
        { at: [s * 0.008, 0.012, 0.067], w: 0.0058, h: 0.0048 },
        { at: [s * 0.029, 0.022, 0.0635], w: 0.0068, h: 0.0052 },
        { at: [s * 0.05, 0.028, 0.048], w: 0.0032, h: 0.0032 },
      ], 7), { sides: 8, ends: [0.002, 0.002], side: [0, 1, 0] }), HAIR);
      k.add(new SphereGeometry(0.015, 8, 6), shade(SKIN, 0.93), { x: s * 0.067, y: -0.008, z: -0.004, s: [0.48, 1.15, 0.8] });
    });

    // Jagged scar across the right eye & cheek.
    k.add(sweep(smooth([
      { at: [-0.037, 0.044, 0.055], w: 0.0018 },
      { at: [-0.031, 0.022, 0.066], w: 0.0033 },
      { at: [-0.033, 0.0, 0.065], w: 0.0027 },
      { at: [-0.036, -0.022, 0.0615], w: 0.0031 },
      { at: [-0.041, -0.036, 0.053], w: 0.0014 },
    ], 10), { sides: 6, ends: [0.001, 0.001] }), 0xa65a4c);

    // Sleek hair swept back tightly to the crown, with subtle combed grooves and grey temples.
    const hairCrown = sweep(smooth([
      { at: [0, -0.055, -0.03], w: 0.056, h: 0.038 },
      { at: [0, -0.01, -0.022], w: 0.072, h: 0.056 },
      { at: [0, 0.036, -0.012], w: 0.0755, h: 0.069 },
      { at: [0, 0.07, -0.008], w: 0.062, h: 0.066 },
      { at: [0, 0.092, -0.014], w: 0.034, h: 0.038 },
    ], 12), { sides: 26, ends: [0.004, 0.006] });
    const hp = hairCrown.getAttribute("position");
    for (let i = 0; i < hp.count; i++) {
      const [x, y, z] = [hp.getX(i), hp.getY(i), hp.getZ(i)];
      const a = Math.atan2(x, z);
      const groove = 1 + Math.cos(a * 13) * 0.02 * Math.min(1, Math.max(0, (y + 0.03) / 0.1));
      hp.setXYZ(i, x * groove, y, z * groove);
    }
    hairCrown.computeVertexNormals();
    k.add(hairCrown, (x, y) => (Math.abs(x) > 0.059 && y < 0.04 ? GREY : HAIR), { crisp: true });

    // Smoothly curved layered ponytail/topknot bound by an ornate gold ring.
    const smoothBraid = (dx: number, w: number, col: number): void => {
      const pts: V3[] = [[dx * 0.4, 0.086, -0.05], [dx * 0.85, 0.102, -0.088], [dx * 1.05 + 0.004, 0.05, -0.122], [dx * 0.75, -0.04, -0.116]];
      const rings = smooth(pts.map((at, i) => ({ at, w: w * [0.72, 1, 0.85, 0.14][i]!, h: w * 0.9 * [0.72, 1, 0.85, 0.14][i]! })), 12);
      k.add(sweep(rings, { sides: 10, ends: [w * 0.2, w * 0.1] }), col);
    };
    smoothBraid(0, 0.024, HAIR);
    smoothBraid(-0.011, 0.011, shade(HAIR, 1.14));
    smoothBraid(0.011, 0.011, shade(HAIR, 0.92));
    k.add(lathe([[0.017, -0.011], [0.022, -0.006], [0.023, 0], [0.022, 0.006], [0.017, 0.011]], 18, { ends: ["open", "open"] }), GOLD, { y: 0.096, z: -0.07, rx: 1.2, shine: 0.85 });

    // Sculpted square beard with combed lock grooves and twin grey chin streaks.
    const beard = sweep(smooth([
      { at: [0, -0.034, 0.026], w: 0.067, h: 0.036 },
      { at: [0, -0.062, 0.036], w: 0.058, h: 0.036 },
      { at: [0, -0.1, 0.046], w: 0.044, h: 0.028 },
      { at: [0, -0.132, 0.05], w: 0.026, h: 0.017 },
    ], 10), { sides: 24, ends: ["open", 0.006], square: 2.5 });
    const bp = beard.getAttribute("position");
    for (let i = 0; i < bp.count; i++) {
      const [x, y, z] = [bp.getX(i), bp.getY(i), bp.getZ(i)];
      const f = 1 + Math.cos(x * 165) * 0.035 * Math.min(1, (-0.04 - y) / 0.09);
      bp.setXYZ(i, x * f, y, z * f);
    }
    beard.computeVertexNormals();
    k.add(beard, (x, y) => (y < -0.06 && Math.abs(Math.abs(x) - 0.022) < 0.0085 ? GREY : HAIR), { crisp: true });

    for (const [x, yEnd, zEnd, w, grey] of [
      [-0.042, -0.096, 0.044, 0.008, false],
      [-0.032, -0.118, 0.051, 0.009, false],
      [-0.021, -0.136, 0.055, 0.01, true],
      [-0.01, -0.141, 0.057, 0.01, false],
      [0.0, -0.144, 0.058, 0.011, false],
      [0.01, -0.141, 0.057, 0.01, false],
      [0.021, -0.136, 0.055, 0.01, true],
      [0.032, -0.118, 0.051, 0.009, false],
      [0.042, -0.096, 0.044, 0.008, false],
    ] as const) {
      strand(k, [[x * 0.9, -0.052, 0.052], [x, -0.09, 0.058], [x * 0.95, yEnd, zEnd]], w, grey ? GREY : shade(HAIR, 1.06), { flat: 0.72, sides: 7 });
    }
    both((s) => {
      strand(k, [[s * 0.002, -0.03, 0.074], [s * 0.026, -0.036, 0.069], [s * 0.044, -0.058, 0.06]], 0.0115, HAIR, { flat: 0.75, sides: 8, side: [0, 1, 0] });
    });
  });
}

function buildTrunk(k: Kit, m: Measures): void {
  const { waist: w, chest: c, shoulder: s } = m;
  const cuirassRings = smooth([
    { at: [0, w.y - 0.07, 0], w: w.w * 1.12, h: w.h * 1.14 },
    { at: [0, w.y, 0], w: w.w, h: w.h },
    { at: [0, w.y + 0.05, 0.004], w: c.w * 0.92, h: c.h * 0.96 },
    { at: [0, c.y + 0.02, 0.008], w: c.w * 1.04, h: c.h * 1.13 },
    { at: [0, s.y + 0.008, 0.002], w: c.w * 0.96, h: c.h * 0.94 },
    { at: [0, s.y + 0.05, 0.004], w: 0.078, h: 0.072 },
  ], 14);
  const cuirass = sweep(cuirassRings, { sides: 34, ends: ["open", "open"], square: 2.6 });
  const cp = cuirass.getAttribute("position");
  for (let i = 0; i < cp.count; i++) {
    const [x, y, z] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
    if (z > 0.04 && y > w.y + 0.02) {
      let addZ = 0;
      if (Math.abs(x) < 0.045) addZ += (1 - Math.abs(x) / 0.045) * 0.013;
      // Subtle radial breastplate fluting.
      addZ += Math.cos(x * 85) * 0.0022 * Math.max(0, 1 - Math.abs(y - c.y) / 0.08);
      cp.setZ(i, z + addZ);
    }
  }
  cuirass.computeVertexNormals();
  k.add(cuirass, (x, y, z) => (z > 0.04 && y > w.y + 0.04 && Math.abs(x) < 0.012 ? shade(PLATE, 1.12) : PLATE), { shine: 0.92 });

  // Articulated abdomen lames (faulds) with crisp bevels and side rivets.
  for (const [idx, dy] of [[0, 0.018], [1, 0.038], [2, 0.058]] as const) {
    const [bw, bh] = [w.w * (1.02 + dy * 1.55), w.h * (1.06 + dy * 1.55)];
    k.add(lathe([[0.95, -0.011], [1.045, -0.005], [1.045, 0.007], [0.96, 0.011]], 28, { square: 2.6, ends: ["open", "open"] }), (_x, y) => (y < -0.007 && idx === 0 ? GOLD : DEEP), { y: w.y + dy, s: [bw, 1, bh], shine: 0.88, crisp: true });
    both((side) => rivet(k, [side * bw * 0.98, w.y + dy, bh * 0.45], 0.0042, GOLD));
  }

  // Thick bevelled leather waist belt with gold studs and side pouch.
  k.add(lathe([[0.96, -0.016], [1.05, -0.012], [1.05, 0.012], [0.96, 0.016]], 28, { square: 2.4, ends: ["open", "open"] }), (_x, y) => (Math.abs(y) > 0.01 ? shade(DARK_LEATHER, 0.78) : DARK_LEATHER), { y: w.y - 0.004, s: [w.w * 1.07, 1, w.h * 1.11] });
  for (let i = 0; i < 20; i++) {
    const a = ((i + 0.5) / 20) * Math.PI * 2;
    const [cx, cz] = [Math.cos(a) * w.w * 1.13, Math.sin(a) * w.h * 1.17];
    if (cz > w.h * 0.9 && Math.abs(cx) < 0.04) continue;
    rivet(k, [cx, w.y - 0.004, cz], 0.0044, GOLD);
  }
  k.group({ x: w.w * 0.98, y: w.y - 0.028, z: w.h * 0.5, ry: 1.05 }, () => {
    k.add(sweep([{ at: [0, -0.022, 0], w: 0.021, h: 0.013 }, { at: [0, 0.016, 0], w: 0.018, h: 0.011 }], { sides: 12, square: 2.8, ends: [0.003, 0.002] }), LEATHER);
    k.add(plate([[-0.019, 0.014], [-0.016, -0.006], [0, -0.014], [0.016, -0.006], [0.019, 0.014]], 0.005), DARK_LEATHER, { z: 0.013 });
    rivet(k, [0, -0.007, 0.018], 0.0045, GOLD);
  });
}

function pauldron(k: Kit, { m }: Fit, s: 1 | -1): void {
  k.group({ x: s * m.shoulder.x * 1.04, y: m.shoulder.y + 0.018, rz: -s * 0.34 }, () => {
    for (let i = 3; i >= 0; i--) {
      const [w, h, y] = [0.09 - i * 0.0055, 0.092 - i * 0.006, -i * 0.023];
      const rings: Ring[] = smooth([
        { at: [s * i * 0.005, y - 0.032, 0], w, h },
        { at: [s * i * 0.005, y - 0.004, 0], w: w * 0.97, h: h * 0.97 },
        { at: [s * i * 0.005, y + 0.028, 0], w: w * 0.64, h: h * 0.66 },
      ], 7);
      k.add(sweep(rings, { sides: 26, ends: ["open", 0.014] }), (_x, py) => (py < y - 0.026 && i > 0 ? GOLD : i % 2 ? DEEP : PLATE), { shine: 0.92, crisp: true });
      for (const a of [-0.75, -0.35, 0, 0.35, 0.75]) {
        rivet(k, [s * i * 0.005 + Math.cos(a) * s * w * 0.99, y - 0.018, Math.sin(a) * h * 0.99], 0.0038, GOLD);
      }
    }
    // Rolled lower gold rim.
    k.add(sweep([{ at: [0, -0.042, 0], w: 0.091, h: 0.093 }, { at: [0, -0.03, 0], w: 0.0925, h: 0.0945 }], { sides: 26, ends: ["open", "open"] }), GOLD, { shine: 0.85 });
    // Three sharp fluted steel spikes with ornate gold socket collars.
    for (const [x, high, a] of [[-0.024, 0.062, 0.1], [0.022, 0.082, 0.45], [0.062, 0.068, 0.95]] as const) {
      k.group({ x: s * x, y: 0.034 - Math.max(0, x) * 0.42, rz: -s * a }, () => {
        k.add(lathe([[0.022, -0.004], [0.023, 0.003], [0.019, 0.008]], 14, { ends: ["open", "open"] }), GOLD, { shine: 0.85 });
        k.add(sweep([{ at: [0, 0, 0], w: 0.0175 }, { at: [0, high * 0.45, 0], w: 0.0105 }, { at: [0, high, 0], w: 0.001 }], { sides: 12 }), 0xb9c1cb, { facet: true, shine: 0.94 });
      });
    }
  });
}

function buildCloak(k: Kit, m: Measures, banner: number): void {
  const y = m.shoulder.y + 0.03;
  const end = y - (m.shoulder.y - 0.055);
  const top = 0.125;
  const hem = 0.215;
  const z = m.chest.h * 1.15;
  const back = m.chest.h + 0.1 - z;
  const long = y - end;
  const folds = 11;
  const cols = folds * 4;
  const torn = 0.034;
  const ease = (v: number): number => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };
  const at = (a: number, t: number, fold: number, lift = 0): V3 => {
    const w = top * (0.94 + 0.06 * Math.min(1, t * 8)) + (hem - top) * t ** 1.3;
    const behind = z + back * t ** 1.6 + 0.011 * Math.sin(Math.PI * Math.min(1, t * 2.2));
    return [a * w, y - t * long - Math.abs(a) ** 3 * 0.014 * (1 - t) + a * a * t ** 4 * 0.022 + lift, -behind + a * a * (0.05 + 0.02 * t) + fold];
  };
  const deep = (a: number, t: number): number => -Math.cos(a * Math.PI * folds) * 0.018 * ease((t - 0.08) / 0.55);
  const across = (i: number): number => (i / cols) * 2 - 1;
  const down = [0, 0.05, 0.12, 0.2, 0.29, 0.39, 0.5, 0.61, 0.72, 0.82, 0.9, 0.955, 1];
  const rows = down.map((t) => Array.from({ length: cols + 1 }, (_, i) => at(across(i), t, deep(across(i), t), t === 1 && i % 4 === 0 ? torn : t === 1 && i % 2 ? torn * 0.5 : 0)));

  k.part("tail", [0, y, -z], () => k.soft((_x, py) => (y - py) / long, () => {
    k.add(sheet(rows, 0), byCell(cols, (j, i) => (j >= down.length - 2 || i === 0 || i === cols - 1 ? GOLD : j === down.length - 3 ? shade(banner, 0.78) : banner)));
    k.add(sheet([0.95, 0.72, 0.5, 0.24, 0].map((t) => Array.from({ length: 8 }, (_, i) => at(i / 3.5 - 1, t, 0.018 * ease((t - 0.08) / 0.55) + 0.007))), 0), RED);

    // Bevelled gold sword crest on the cloak back with recessed dark fuller.
    const down0 = 0.44;
    const size = 0.068;
    const reach = (size * 1.15) / long;
    const [p, q] = [down0 - reach, down0 + reach].map((t) => at(0, t, deep(0, t))) as [V3, V3];
    k.group({ x: p[0], y: (p[1] + q[1]) / 2, z: (p[2] + q[2]) / 2 - 0.007, ry: Math.PI }, () =>
      k.group({ rx: Math.atan2(p[2] - q[2], p[1] - q[1]) * -1, s: size }, () => {
        for (const o of CREST.sword) k.add(plate(o, 0.14, 0.03), GOLD, { shine: 0.75 });
        k.add(plate([[-0.06, -0.8], [0.06, -0.8], [0.05, 0.25], [-0.05, 0.25]], 0.18), shade(GOLD, 0.72), { shine: 0.5 });
      }));
  }));
}

function buildChestGear(k: Kit, f: Fit): void {
  const { m, banner } = f;
  const { waist: w, chest: c, shoulder: s } = m;
  both((e) => pauldron(k, f, e));
  k.group({ ry: f.trunk }, () => {
    // High flanged steel gorget/collar with slim gold rim on upper edge and rivets.
    k.add(sheet([0, 0.4, 0.8, 1].map((t) => Array.from({ length: 28 }, (_, i): V3 => {
      const a = 0.46 + ((Math.PI * 2 - 0.92) * i) / 27;
      return [Math.sin(a) * (0.084 + t * 0.028), s.y + 0.024 + t * (0.052 - Math.cos(a) * 0.024), Math.cos(a) * (0.076 + t * 0.032) + 0.004];
    })), 0.008), (_x, py) => (py > s.y + 0.071 ? GOLD : DEEP), { shine: 0.9, crisp: true });
    for (let i = -4; i <= 4; i++) {
      const a = i * 0.38 + Math.PI;
      rivet(k, [Math.sin(a) * 0.096, s.y + 0.044, Math.cos(a) * 0.089 + 0.004], 0.004, GOLD);
    }

    // Gold chest lines & centre brooch with ruby.
    both((e) => {
      const line = (up: number): V3[] => [[0, c.y - 0.042 + up, c.h * 1.13 + 0.006], [e * 0.05, c.y - 0.012 + up, c.h * 1.11 + 0.005], [e * 0.105, c.y + 0.03 + up, c.h * 0.87 + 0.01]];
      k.add(sheet(e > 0 ? [line(0), line(0.014)] : [line(0.014), line(0)], 0.005), GOLD, { shine: 0.85 });
    });
    k.add(dome(oval(0.022, 0.028, 12), 0.012, 0.006, 2), GOLD, { y: c.y - 0.026, z: c.h * 1.14, shine: 0.85 });
    k.add(shape.gem(0.008), RED, { y: c.y - 0.026, z: c.h * 1.24, shine: 0.55 });

    // Multi-lame hip tassets with gold trim, rivets & leather straps.
    both((e) => {
      for (const [i, y] of [[2, -0.082], [1, -0.048], [0, -0.015]] as const) {
        k.group({ x: e * 0.076, y: w.y + y, z: 0.012, rz: e * 0.24, ry: e * 0.75 }, () => {
          k.add(dome(mirrored([[-0.05, 0.02], [-0.054, -0.034], [0, -0.048], [0.054, -0.034], [0.05, 0.02]], e).reverse().map(([x, yy]) => [x, yy - 0.002] as [number, number]), 0.03, 0.01, 2), i === 1 ? DEEP : PLATE, { z: 0.052, shine: 0.9 });
          if (i === 2) k.add(sweep(mirrored([[-0.052, -0.034], [0, -0.048], [0.052, -0.034]], e).map(([x, yy]) => ({ at: [x, yy, 0.054] as V3, w: 0.005 })), { sides: 6, ends: [0.002, 0.002], side: [0, 0, 1] }), GOLD, { shine: 0.85 });
          rivet(k, [e * 0.032, 0.006, 0.068], 0.004, GOLD);
          rivet(k, [-e * 0.032, 0.006, 0.068], 0.004, GOLD);
        });
      }
      strapWithBuckle(k, [e * 0.078, w.y + 0.008, 0.076], [e * 0.09, w.y - 0.034, 0.082], 0.0075, 0.45);
    });

    // Folded crimson & gold front/back tabard between the tassets.
    for (const e of [1, -1]) {
      k.add(sheet([0, 0.25, 0.5, 0.75, 0.92, 1].map((t): V3[] => [-1, -0.5, 0, 0.5, 1].map((a) => [
        e * a * (0.042 + t * 0.012),
        w.y - 0.012 - t * (0.165 + (a === 0 ? 0.026 : 0)),
        e * (w.h * 1.14 + t * 0.045 + (Math.abs(a) < 0.6 ? 0.008 - Math.abs(a) * 0.006 : 0)),
      ])), 0.006), (_x, y) => (y < w.y - 0.165 ? GOLD : RED), { crisp: true });
    }

    // Ornate open-frame waist belt buckle + ruby.
    const bz = w.h * 1.14;
    for (const [bw, bh, bx, by] of [[0.042, 0.007, 0, 0.017], [0.042, 0.007, 0, -0.017], [0.007, 0.036, 0.018, 0], [0.007, 0.036, -0.018, 0], [0.02, 0.005, 0.007, 0]] as const) {
      k.add(shape.box(bw, bh, 0.0085), GOLD, { x: bx, y: w.y - 0.004 + by, z: bz, shine: 0.85 });
    }
    k.add(shape.gem(0.0065), RED, { y: w.y - 0.004, z: bz + 0.006, shine: 0.5 });
  });

  buildCloak(k, m, banner);

  // Ornate gold cloak brooches on collarbones.
  both((e) => {
    k.add(dome(oval(0.023, 0.023, 12), 0.012, 0.006, 2), GOLD, { x: e * 0.088, y: s.y + 0.034, z: 0.058, shine: 0.85 });
    k.add(shape.gem(0.0075), RED, { x: e * 0.088, y: s.y + 0.034, z: 0.071, shine: 0.5 });
  });
}

function buildArm(k: Kit, m: Measures, side: 1 | -1, target: V3, hint: V3, hold: () => void): void {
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
        k.add(sweep(smooth([up(-0.12, 0.031), up(0.5, 0.033), down(0.25, 0.031), down(0.84, 0.025)], 7), { sides: 10, ends: ["open", "open"] }), mailLinks(MAIL), { shine: 0.4 });
      });

      // Fluted rerebrace (upper arm plate) with subtle gold rim along bone axis.
      k.add(sweep(smooth([up(0.2, 0.037), up(0.52, 0.038), up(0.82, 0.033)], 6), { sides: 18, ends: ["open", "open"] }), (x, y, z) => (alongT(shoulder, mid, x, y, z) > 0.74 ? GOLD : DEEP), { shine: 0.9, crisp: true });

      // Sculpted couter (elbow cop) with side fan wing & rivets.
      k.add(new SphereGeometry(0.037 * m.arm, 16, 10), PLATE, { x: mid[0], y: mid[1], z: mid[2], shine: 0.92 });
      k.add(dome(oval(0.026 * m.arm, 0.03 * m.arm, 14), 0.014 * m.arm, 0.005, 2), DEEP, { x: mid[0] + side * 0.032 * m.arm, y: mid[1], z: mid[2], ry: side * HALF, shine: 0.9 });
      rivet(k, [mid[0] + side * 0.044 * m.arm, mid[1], mid[2]], 0.004, GOLD);

      // Vambrace (forearm cannon) with gold border near elbow and sleek plates.
      k.add(sweep(smooth([down(0.18, 0.036), down(0.5, 0.032), down(0.84, 0.027)], 6), { sides: 18, ends: ["open", "open"] }), (x, y, z) => (alongT(mid, end, x, y, z) < 0.25 ? GOLD : DEEP), { shine: 0.9, crisp: true });

      // Gauntlet cuff, sculpted metacarpal lames & sleek fingers tightly gripping the hilt.
      const on = along(end, mid);
      k.add(sweep([{ at: on(0.82), w: 0.055 }, { at: on(0.72), w: 0.053 }, { at: on(0.24), w: 0.036 }], { sides: 18, ends: [0, "open"] }), PLATE, { shine: 0.92 });
      k.add(sweep([{ at: on(0.85), w: 0.054 }, { at: on(0.78), w: 0.059 }], { sides: 18, ends: [0, 0] }), GOLD, { shine: 0.85 });

      const wrist = Math.atan2(mid[2] - end[2], mid[0] - end[0]);
      k.group({ x: end[0], y: end[1], z: end[2], s: 0.033 * m.unit }, () => {
        k.add(new SphereGeometry(0.88, 12, 8), DEEP, { x: Math.cos(wrist) * 0.24, z: Math.sin(wrist) * 0.24, shine: 0.88 });
        k.add(new SphereGeometry(0.45, 8, 6), PLATE, { x: Math.cos(wrist + 1.1) * 0.55, y: 0, z: Math.sin(wrist + 1.1) * 0.55, s: [0.8, 1.8, 0.8], shine: 0.9 });
        const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void =>
          void k.add(sweep([0, 0.35, 0.7, 1].map((t, idx): Ring => {
            const e = wrist + a + (b - a) * t;
            return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.22) * (idx === 1 || idx === 2 ? 1.15 : 0.92) };
          }), { sides: 8, ends: ["open", w * 0.42], side: [0, 1, 0] }), (px, py, pz) => (Math.hypot(px, py, pz) > 0.74 ? PLATE : DEEP), { shine: 0.88 });
        [-0.62, -0.21, 0.21, 0.62].forEach((y, i) => finger(y, 0.75, 3.85 - Math.abs(i - 1.5) * 0.14, 0.82, 0.21));
        finger(0.54, -0.45, -1.95, 0.86, 0.21, 0.12);
      });

      hold();
    });
  });
}

function buildLeg(k: Kit, m: Measures, side: 1 | -1, foot: { x: number; z: number; knee: V3 }): void {
  const hip: V3 = [side * m.hip.x, m.hip.y, 0];
  const { mid, end } = elbow(hip, [foot.x, 0.04 * m.unit, foot.z], m.thigh, m.shin, foot.knee);
  const thighDir = lerp(hip, mid, 1);
  k.part(side > 0 ? "legL" : "legR", hip, () => {
    k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
    k.add(sweep(smooth([
      { at: lerp(hip, mid, -0.05), w: 0.044 * m.leg },
      { at: lerp(hip, mid, 0.35), w: 0.046 * m.leg },
      { at: lerp(hip, mid, 0.95), w: 0.036 * m.leg },
    ], 5), { sides: 10, ends: [0.01, "open"] }), DRESS.legs);
    k.add(sweep(smooth([
      { at: lerp(hip, mid, 0.08), w: 0.062 },
      { at: lerp(hip, mid, 0.5), w: 0.066 },
      { at: lerp(hip, mid, 0.9), w: 0.056 },
    ], 7), { sides: 18, ends: ["open", "open"] }), (_x, y) => (y < thighDir[1] + 0.018 ? DEEP : PLATE), { shine: 0.92, crisp: true });
    rivet(k, [mid[0] + side * 0.044, mid[1] + 0.035, mid[2] + 0.02], 0.004, GOLD);

    k.part(side > 0 ? "shinL" : "shinR", mid, () => {
      const at = (t: number, back = 0): V3 => [end[0] + (mid[0] - end[0]) * t, end[1] + (mid[1] - end[1]) * t, end[2] + (mid[2] - end[2]) * t - back];
      const w = 0.027 * m.leg * 1.15;
      k.add(sweep(smooth([
        { at: at(-0.14), w: w * 0.95 },
        { at: at(0.14), w: w * 1.04 },
        { at: at(0.55, 0.006), w: w * 1.34 },
        { at: at(0.92), w: w * 1.35 },
      ], 9), { sides: 20, ends: ["open", 0] }), (_x, y) => (y > mid[1] - 0.014 ? DEEP : PLATE), { shine: 0.92, crisp: true });
      strapWithBuckle(k, at(0.35, 0.04), at(0.35, 0.045), 0.006);
      strapWithBuckle(k, at(0.7, 0.048), at(0.7, 0.052), 0.006);

      // Sculpted DEEP knee poleyn with side fan wing, rivet & sharp gold spike.
      k.add(dome(oval(0.045, 0.045, 16), 0.033, 0.01, 2), DEEP, { x: mid[0], y: mid[1] + 0.002, z: mid[2] + 0.024, shine: 0.92 });
      k.add(dome(oval(0.024, 0.028, 12), 0.012, 0.005, 2), DEEP, { x: mid[0] + side * 0.04, y: mid[1] + 0.002, z: mid[2] + 0.018, ry: side * HALF, shine: 0.92 });
      rivet(k, [mid[0] + side * 0.05, mid[1] + 0.002, mid[2] + 0.018], 0.004, GOLD);
      k.add(sweep([{ at: [0, 0, 0], w: 0.0135 }, { at: [0, 0.042, 0], w: 0.001 }], { sides: 10 }), GOLD, { x: mid[0], y: mid[1] + 0.004, z: mid[2] + 0.052, rx: HALF, shine: 0.85 });

      // Articulated steel sabaton (overlapping lames, sleek tapered toe, heel & gold spur).
      k.group({ x: end[0], y: 0, z: end[2], ry: Math.sign(end[0]) * 0.26, s: m.unit }, () => {
        for (let i = 0; i < 4; i++) {
          const z0 = 0.008 + i * 0.015;
          const ww = (0.032 - i * 0.0052) * 1.15;
          k.add(sweep([
            { at: [0, 0.026 - i * 0.0032, z0 - 0.006], w: ww, h: 0.021 - i * 0.0024 },
            { at: [0, 0.022 - i * 0.0032, z0 + 0.011], w: ww * 0.88, h: 0.017 - i * 0.0024 },
          ], { sides: 14, ends: ["open", i === 3 ? 0.008 : 0.004], square: 2.2 }), i % 2 ? DEEP : PLATE, { shine: 0.92 });
        }
        k.add(sweep([
          { at: [0, 0.022, -0.034], w: 0.025, h: 0.021 },
          { at: [0, 0.028, 0.004], w: 0.032, h: 0.027 },
        ], { sides: 14, ends: [0.008, "open"], square: 2.3 }), shade(PLATE, 0.9), { shine: 0.9 });
        k.add(shape.box(0.034, 0.011, 0.088), 0x3a2e28, { y: 0.0055, z: 0.01 });
        k.add(sweep([{ at: [0, 0.02, -0.034], w: 0.005 }, { at: [0, 0.022, -0.056], w: 0.002 }], { sides: 8 }), GOLD, { shine: 0.85 });
      });
    });
  });
}

function buildWeapon(k: Kit, f: Fit): void {
  const [x, y, z] = f.twoHands ? (f.shaft.map((v) => -v) as [number, number, number]) : [0, 1, 0];
  const long = Math.hypot(x, y, z);
  k.group({ rx: Math.atan2(z, y), rz: -Math.asin(x / long) }, () => k.group({ ry: -0.35 }, () => {
    // Ribbed leather grip with gold ferrules.
    k.add(lathe(Array.from({ length: 17 }, (_, i) => [i % 2 ? 0.0145 : 0.0122, -0.15 + i * 0.0124] as const), 16, { ends: ["open", "open"] }), (_x, py) => (Math.round((py + 0.15) / 0.0124) % 2 ? DARK_LEATHER : shade(DARK_LEATHER, 1.3)));
    for (let i = 0; i < 4; i++) {
      k.add(lathe([[0.0168, -0.006], [0.0175, 0], [0.0168, 0.006]], 16, { ends: ["open", "open"] }), GOLD, { y: -0.115 + i * 0.047 - (i > 2 ? 0.004 : 0), shine: 0.82 });
    }
    // Fluted gold pommel with steel peen cap.
    k.add(lathe([[0.012, -0.184], [0.025, -0.17], [0.023, -0.154], [0.012, -0.146]], 16, { ends: [0.006, 0] }), GOLD, { shine: 0.88 });
    rivet(k, [0, -0.19, 0], 0.0055, EDGE_STEEL, 0.9);

    // Swept sculpted crossguard with flared ends and ruby gem.
    both((s) => k.add(sweep(smooth([
      { at: [0, 0.052, 0], w: 0.019, h: 0.018 },
      { at: [s * 0.056, 0.056, 0], w: 0.015, h: 0.014 },
      { at: [s * 0.108, 0.086, 0], w: 0.004, h: 0.005 },
    ], 10), { sides: 14, side: [0, 1, 0], ends: ["open", 0.002] }), GOLD, { shine: 0.88 }));
    k.add(plate([[0, -0.022], [0.022, 0], [0, 0.022], [-0.022, 0]], 0.036, 0.005), GOLD, { y: 0.054, shine: 0.85 });
    k.add(shape.gem(0.015), RED, { y: 0.054, z: 0.018, s: [0.85, 1.1, 0.6], shine: 0.55 });
    k.add(shape.gem(0.015), RED, { y: 0.054, z: -0.018, s: [0.85, 1.1, 0.6], shine: 0.55 });

    // Diamond-section double-edged greatsword blade with bright bevelled edges, recessed dark fuller & parrying lugs.
    const profile: readonly [number, number][] = [[0.026, 0.066], [0.03, 0.1], [0.056, 0.132], [0.034, 0.142], [0.0385, 0.3], [0.041, 0.5], [0.034, 0.56], [0, 0.625]];
    const outline = [...profile, ...profile.slice(0, -1).reverse().map(([px, py]) => [-px, py] as [number, number])];
    k.add(plate(outline, 0.016, 0.0068), (px) => (Math.abs(px) > 0.029 ? EDGE_STEEL : BLADE_MID), { shine: 0.97, facet: true });
    k.add(plate([[-0.009, 0.08], [0.009, 0.08], [0.007, 0.44], [0, 0.475], [-0.007, 0.44]], 0.019, 0.0015), FULLER, { shine: 0.82 });
    k.add(sweep([{ at: [0, 0.065, 0], w: 0.027, h: 0.0095 }, { at: [0, 0.102, 0], w: 0.029, h: 0.0095 }], { sides: 10, ends: ["open", "open"] }), DARK_LEATHER);
  }));
}

function buildShadowfang(k: Kit, banner: number): void {
  const { m } = BODY;
  const reach = m.upper + m.fore;
  const twist = SET.stance.twist ?? 0;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, SET.stance.handR), L: target(1, SET.stance.handL) };
  const hintL = turned(SET.stance.elbowL, -twist);
  const hintR = turned(SET.stance.elbowR, -twist);
  const seen = (from: V3, to: V3): V3 => turned([(to[0] - from[0]) / m.unit, (to[1] - from[1]) / m.unit, (to[2] - from[2]) / m.unit], twist);

  let twoHands = false;
  if (SET.stance.onShaft) {
    const [sx, sy, sz] = SET.stance.onShaft;
    const shaft = (right: V3, near: number, tip = 0): V3 => {
      const [dx, dy, dz] = turned([sx, sy, sz + tip], -twist);
      return [right[0] + dx * reach * near, right[1] + dy * reach * near, right[2] + dz * reach * near];
    };
    const within = (at: V3): boolean => Math.hypot(at[0] - m.shoulder.x, at[1] - m.shoulder.y, at[2] - (m.shoulder.z ?? 0)) < reach * 0.99;
    const clear = (a: V3, b: V3): boolean => {
      const past = (y: number, w: number, h: number, middle: number, turn: number): boolean => {
        const t = (y - a[1]) / (b[1] - a[1]);
        const [x, , z] = turned([a[0] + (b[0] - a[0]) * t, 0, a[2] + (b[2] - a[2]) * t], turn);
        return Math.hypot(x / w, (z - middle) / h) > 1;
      };
      const lean = m.lean ?? 0;
      const room = 0.022 * m.unit;
      return past(m.chest.y, m.chest.w * 1.14 + room, m.chest.h * 1.2 + room, lean, twist * 0.3) && past(m.waist.y, m.waist.w * 1.17 + room, m.waist.h * 1.2 + room, lean * 0.5, twist * 0.3) && past(m.head.y, m.head.r * 1.15 + room, m.head.r * 1.3 + room, m.head.z, twist);
    };
    twoHands = within(shaft(hands.R, 1));
    if (twoHands) hands.L = shaft(hands.R, 1);
    else {
      const [x, , z] = SET.stance.handR;
      const long = Math.max(0.95, x * x + SET.stance.handR[1] * SET.stance.handR[1] + z * z);
      let least = Infinity;
      for (let inward = 0; inward < 0.95; inward += 0.05) {
        for (let forward = 0; forward < 0.36; forward += 0.05) {
          const [ax, az] = [x + inward, z + forward];
          const down = long - ax * ax - az * az;
          if (down < 0.01) continue;
          const right = target(-1, [ax, -Math.sqrt(down), az]);
          for (let tip = 0; tip < 0.26; tip += 0.05) {
            for (let near = 1; near > 0.45; near -= 0.05) {
              const at = shaft(right, near, tip);
              const cost = inward + forward + (1 - near) + tip;
              if (cost >= least || !within(at) || !clear(right, at)) continue;
              [least, twoHands, hands.R, hands.L] = [cost, true, right, at];
            }
          }
        }
      }
      for (let out = 0; out < 0.6 && !twoHands; out += 0.05) {
        const right = target(-1, [x - out, -Math.sqrt(Math.max(0.01, long - (x - out) ** 2 - z * z)), z]);
        const over = 0.35 * reach;
        if (![-over, 0, over].every((swing) => clear(right, [right[0], right[1] + reach, right[2] + swing]))) continue;
        hands.R = right;
        break;
      }
    }
  }

  const left = elbow([m.shoulder.x, m.shoulder.y, 0], hands.L, m.upper, m.fore, hintL);
  const fit: Fit = { m, banner, handR: hands.R, handL: hands.L, dress: DRESS, skin: SKIN, foreL: seen(left.end, left.mid), shaft: seen(hands.R, hands.L), trunk: -twist * 0.3, twoHands };
  const held = (hand: V3): { x: number; y: number; z: number; ry: number; s: number } => ({ x: hand[0], y: hand[1], z: hand[2], ry: -twist, s: m.unit });

  buildLeg(k, m, -1, { x: -0.12, z: -0.055, knee: [-0.7, 0, 1] });
  buildLeg(k, m, 1, { x: 0.115, z: 0.075, knee: [0.4, 0, 1] });

  k.part("chest", [0, m.waist.y, 0], () => {
    k.soft((_x, y) => (y - m.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, m)));
    k.group({ ry: twist }, () => {
      buildChestGear(k, fit);
      k.group({ ry: -twist }, () => k.part("head", [0, m.head.y - m.head.r * 1.1, m.head.z * 0.5], () => buildHead(k, m)));
      buildArm(k, m, -1, hands.R, hintR, () => k.part("weapon", hands.R, () => k.group(held(hands.R), () => buildWeapon(k, fit))));
      buildArm(k, m, 1, hands.L, hintL, () => { if (twoHands) k.grip(hands.L); });
    });
  });
}

export const shadowfang: Finished = {
  gait: SET.gait,
  build: (k, banner) => buildShadowfang(k, banner),
};
