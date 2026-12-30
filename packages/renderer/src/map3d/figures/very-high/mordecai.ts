// Very-high-detail Mordecai, the Necromancer: gaunt sculpted face with hollowed cheeks, furrowed
// brow and glowing undead eyes, gold-trimmed plum skullcap with clawed emerald gem, crimson spread collar
// with gold filigree edge piping, stitched chest rib bones and skull-buckled crimson sash with hanging bone
// talisman, sculpted shoulder skulls, tattered banner cloak with 3D bas-relief skull & crossbones crest,
// high-resolution pleated robe gown with embroidered front stole, wide plum bell sleeves with gold cuff piping,
// clawed hand cradling swirling emerald fire, and gnarled vertebra-ringed skull staff with rib cage and green flame.
import { BufferAttribute, SphereGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, ragged } from "../body";
import type { Finished } from "../finished";
import { drape } from "../hero-form";
import { face, lock, measures, openHand } from "../heroes-17";
import { tone } from "../pelt";
import { mordecai as ordinary } from "../mordecai";
import { both, DARK_LEATHER, GOLD, type Measures, shade } from "../soldier";

const SKIN = 0xb9b7a6;
const PLUM = 0x7d5690;
const DARK = 0x5a4068;
const CRIMSON = 0xa03a58;
const BONE = 0xf0e6cd;
const OLD_BONE = 0xcbb994;
const GREEN = 0x7dff5a;
const CORE_GREEN = 0xd8ffb0;
const BOOT = 0x55424f;
const STAFF_WOOD = 0x6e5560;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

const M: Measures = measures({ unit: 1.18, legs: 1.24, trunk: 1.08, wide: 0.84, waist: 0.7, deep: 0.82, head: 0.98, arms: 1.16, arm: 0.72, leg: 0.8, lean: 0.03 });
const STANCE = {
  twist: -0.14,
  handR: [-0.46, -0.3, 0.6] as V3,
  handL: [0.66, 0.0, 0.52] as V3,
  elbowR: [-0.8, -0.8, -0.3] as V3,
  elbowL: [0.7, -1, 0] as V3,
  feet: { left: 0.035, right: -0.025 },
};

/** Very-high-detail anatomical skull, centered at 0, width ~0.09. */
function deathsHead(k: Kit, detailed = false): void {
  const cranium = sweep(smooth([
    { at: [0, -0.036, 0.014], w: 0.021, h: 0.021 },
    { at: [0, -0.018, 0.01], w: 0.031, h: 0.033 },
    { at: [0, 0.006, 0.002], w: 0.043, h: 0.044 },
    { at: [0, 0.029, -0.004], w: 0.041, h: 0.044 },
    { at: [0, 0.049, -0.006], w: 0.023, h: 0.027 },
  ], 40), { sides: detailed ? 56 : 38, ends: [0.002, 0.005] });
  k.add(cranium, (_x, y, z) => tone(BONE, OLD_BONE, Math.max(0, (-0.005 - y) * 16 - z * 4)));
  both((s) => {
    k.add(new SphereGeometry(0.0138, detailed ? 20 : 14, detailed ? 14 : 10), 0x2c2430, { x: s * 0.0165, y: 0.004, z: 0.0375, s: [1, 1.1, 0.6] });
    if (detailed) {
      k.add(sweep(smooth([
        { at: [s * 0.004, 0.015, 0.043], w: 0.0038 },
        { at: [s * 0.018, 0.021, 0.041], w: 0.0045 },
        { at: [s * 0.034, 0.014, 0.028], w: 0.0035 },
      ], 12), { sides: 14, ends: [0.001, 0.001], side: [0, 1, 0] }), BONE);
      k.add(sweep(smooth([
        { at: [s * 0.014, -0.01, 0.041], w: 0.0045 },
        { at: [s * 0.034, -0.008, 0.027], w: 0.004 },
        { at: [s * 0.04, -0.005, 0.006], w: 0.003 },
      ], 12), { sides: 14, ends: [0.001, 0.001], side: [0, 1, 0] }), OLD_BONE);
    }
  });
  k.add(shape.gem(0.0072), 0x2c2430, { y: -0.012, z: 0.041, s: [0.8, 1.2, 0.6] });
  if (!detailed) return;
  for (let i = -3; i <= 3; i++) {
    k.add(shape.box(0.0052, 0.0125, 0.0052), 0xfffbe8, { x: i * 0.0064, y: -0.031, z: 0.035 - Math.abs(i) * 0.0022 });
  }
}

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    face(k, { skin: SKIN, eye: GREEN, brow: 0x5b5560, tilt: 0.34, jaw: 0.72, nose: 1.28, mouth: 0x6e4b57, neck: 0.024 });
    both((s) => {
      // Glowing undead eyes set in deep dark sunken sockets.
      k.add(shape.rock(0.0094, 2), GREEN, { x: s * 0.0265, y: 0.001, z: 0.0618, s: [1, 0.86, 0.52], glow: true });
      k.add(shape.gem(0.0044), CORE_GREEN, { x: s * 0.0265, y: 0.001, z: 0.0648, s: [0.9, 0.8, 0.4], glow: true });
      k.add(new SphereGeometry(0.0195, 22, 16), shade(SKIN, 0.6), { x: s * 0.027, y: 0.001, z: 0.0495, s: [1, 0.95, 0.55] });
      // Sharp gaunt cheekbones.
      k.add(sweep(smooth([
        { at: [s * 0.018, -0.018, 0.058], w: 0.006 },
        { at: [s * 0.048, -0.012, 0.042], w: 0.007 },
        { at: [s * 0.058, -0.005, 0.016], w: 0.005 },
      ], 10), { sides: 14, ends: [0.002, 0.002], side: [0, 1, 0] }), shade(SKIN, 1.06));
      // Gaunt pointed ears with hollow inner ridge.
      k.add(sweep(smooth([
        { at: [s * 0.062, -0.014, 0], w: 0.016, h: 0.006 },
        { at: [s * 0.09, 0.012, -0.02], w: 0.013, h: 0.005 },
        { at: [s * 0.114, 0.046, -0.035], w: 0.002, h: 0.002 },
      ], 12), { sides: 20, side: [0, 1, 0] }), shade(SKIN, 0.95));
      k.add(sweep(smooth([
        { at: [s * 0.066, -0.011, 0.002], w: 0.008, h: 0.003 },
        { at: [s * 0.098, 0.026, -0.024], w: 0.003, h: 0.002 },
      ], 8), { sides: 12, side: [0, 1, 0] }), shade(SKIN, 0.78));
    });

    // Multi-strand wispy dark beard + thin goatee locks + subtle drooping moustache.
    lock(k, [[0, -0.07, 0.034], [0, -0.1, 0.05], [0, -0.15, 0.054], [0.004, -0.198, 0.045]], 0.014, 0x4a4450, { sides: 24, tip: 0.1 });
    both((s) => {
      lock(k, [[s * 0.012, -0.068, 0.032], [s * 0.014, -0.11, 0.046], [s * 0.009, -0.165, 0.048]], 0.007, 0x5c5564, { sides: 16, tip: 0.1 });
      lock(k, [[s * 0.004, -0.036, 0.058], [s * 0.016, -0.044, 0.055], [s * 0.022, -0.062, 0.048]], 0.0045, 0x4a4450, { sides: 14, tip: 0.12 });
    });

    // Dark plum velvet skullcap with widow's peak, bevelled gold band & clawed emerald brow gem.
    const capGrid = Array.from({ length: 25 }, (_, i) => (i / 24) * 2 - 1).map((a): V3[] => {
      const t = a * Math.PI;
      const [s, c] = [Math.sin(t), Math.cos(t)];
      const front = Math.max(0, c) ** 6;
      return Array.from({ length: 9 }, (__, r) => r / 8).map((u): V3 => {
        const phi = u * (Math.PI / 2);
        const rad = Math.cos(phi);
        const y = 0.035 - front * 0.005 * (1 - u) + (c < 0 ? c * 0.05 * (1 - u) : 0) + Math.sin(phi) * 0.055;
        return [s * 0.0708 * rad, y, c * 0.0712 * rad - 0.002 - u * 0.002];
      });
    });
    k.add(sheet(capGrid, 0), 0x4b3557);
    k.add(lathe([[0.0705, 0.033], [0.0745, 0.038], [0.0745, 0.042], [0.0705, 0.046]], 56, { ends: ["open", "open"] }), GOLD, { z: -0.002, shine: 0.82 });
    k.add(plate([[0, -0.012], [0.01, 0], [0, 0.014], [-0.01, 0]], 0.006, 0.0015), GOLD, { y: 0.05, z: 0.068, shine: 0.85 });
    k.add(shape.gem(0.0085), GREEN, { y: 0.05, z: 0.072, glow: true });
  });
}

function buildTrunk(k: Kit, m: Measures): void {
  const { waist: w, chest: c, shoulder: s, unit: u, lean = 0 } = m;
  k.add(sweep(smooth([
    { at: [0, w.y - 0.03, 0], w: w.w * 1.14, h: w.h * 1.14 },
    { at: [0, w.y, 0], w: w.w, h: w.h },
    { at: [0, c.y, lean * 0.7], w: c.w * 0.95, h: c.h * 1.04 },
    { at: [0, s.y + 0.002, lean], w: c.w * 0.98, h: c.h * 0.9 },
    { at: [0, s.y + 0.032 * u, lean * 1.4], w: 0.034 * u, h: 0.032 * u },
  ], 52), { sides: 72, ends: ["open", "open"], square: 2.15 }), (_x, _y, z) => shade(PLUM, z > 0 ? 1.03 : 0.94));

  // Anatomical stitched ribs & sternum bone plate sewn onto the front of the robe with crimson stitches.
  k.add(sweep(smooth([
    { at: [0, c.y - 0.04, c.h * 1.02 + lean * 0.55], w: 0.0085, h: 0.0055 },
    { at: [0, c.y + 0.038, c.h * 1.04 + lean * 0.9], w: 0.0115, h: 0.006 },
  ], 12), { sides: 20, ends: [0.002, 0.003] }), OLD_BONE);
  for (let i = 0; i < 4; i++) {
    both((sd) => {
      const yBase = c.y + 0.032 - i * 0.022;
      const zOff = lean * (0.85 - i * 0.11);
      k.add(sweep(smooth([
        { at: [sd * 0.008, yBase, c.h * 1.04 + zOff], w: 0.0055, h: 0.0045 },
        { at: [sd * 0.04, yBase + 0.005, c.h * 0.94 + zOff], w: 0.0058, h: 0.0048 },
        { at: [sd * (0.068 - i * 0.005), yBase - 0.009, c.h * 0.62 + zOff], w: 0.003, h: 0.003 },
      ], 18), { sides: 18, ends: [0.003, 0.002], side: [0, 1, 0] }), (_x, _y, z) => tone(OLD_BONE, BONE, z / (c.h * 1.04)));
      // Stitch tie over each rib.
      k.add(shape.box(0.004, 0.012, 0.004), CRIMSON, { x: sd * 0.034, y: yBase + 0.004, z: c.h * 0.96 + zOff, rz: sd * 0.25 });
    });
  }

  // Folded crimson waist sash with sculpted bone skull buckle and dangling sash tails.
  k.add(lathe([[0.99, -0.018], [1.09, -0.008], [1.1, 0], [1.09, 0.009], [0.99, 0.018]], 56, { ends: ["open", "open"] }), (_x, y) => shade(CRIMSON, Math.abs(y) > 0.01 ? 0.85 : 1.05), { y: w.y, s: [w.w * 1.06, 1, w.h * 1.08] });
  k.group({ y: w.y, z: w.h * 1.13, s: 0.62 }, () => deathsHead(k, true));
  // Hanging bone talisman on his right hip.
  k.group({ x: -w.w * 0.98, y: w.y - 0.035, z: w.h * 0.45, ry: -0.6 }, () => {
    k.add(lathe([[0.004, -0.03], [0.005, 0.03]], 14), DARK_LEATHER);
    k.group({ y: -0.034, s: 0.28 }, () => deathsHead(k, false));
  });
}

function buildChestGear(k: Kit, m: Measures, banner: number): void {
  // High spread bat-winged crimson & dark-plum collar with gold filigree edge piping.
  const fan = (t: number, off: number): V3[] => Array.from({ length: 65 }, (_, i): V3 => {
    const a = ((i / 64) * 2 - 1) * 2.05;
    const r = 0.062 + t * 0.078 + off;
    const peak = t === 1 && i % 16 === 0 ? 0.036 : t === 1 && i % 16 === 8 ? 0.012 : 0;
    return [Math.sin(a) * r * 1.1, m.shoulder.y + 0.012 + t * (0.172 - Math.abs(a) * 0.042) + peak, 0.012 - Math.cos(a) * r * 0.86];
  });
  const ts = Array.from({ length: 17 }, (_, i) => i / 16);
  k.add(sheet(ts.map((t) => fan(t, -0.003 * Math.sin(t * Math.PI))), 0), CRIMSON);
  k.add(sheet(ts.map((t) => fan(t, 0.0045).reverse()), 0), DARK);
  // Crisp gold piping along the top edge of the collar.
  k.add(sweep(fan(1, 0.002).map((at) => ({ at, w: 0.0042 })), { sides: 14, ends: [0.002, 0.002], side: [0, 1, 0] }), GOLD, { shine: 0.85 });

  // Torn shoulder mantle in bright owner's colour.
  k.add(ragged(sweep(smooth([
    { at: [0, m.shoulder.y - 0.062, 0], w: m.shoulder.x * 1.36, h: m.chest.h * 1.62 },
    { at: [0, m.shoulder.y + 0.006, 0], w: m.shoulder.x * 1.2, h: m.chest.h * 1.36 },
    { at: [0, m.shoulder.y + 0.04, 0.006], w: 0.056, h: 0.05 },
  ], 18), { sides: 76, ends: ["open", "open"], square: 2.1 }), 76, 0.028), banner);

  // Tattered flowing cloak (`x1`) in owner's colour, crimson hem, dark lining, with 3D sculpted skull & crossbones crest.
  const cloakY = m.shoulder.y + 0.022 * m.unit;
  k.part("x1", [0, cloakY, -m.chest.h * 1.12], () => {
    drape(k, {
      y: cloakY,
      top: 0.1,
      hem: 0.21,
      z: m.chest.h * 1.12,
      back: 0.14,
      wrap: [0.032, 0.062],
      colour: banner,
      trim: CRIMSON,
      edge: 0.09,
      lining: DARK,
      end: 0.03,
      depth: 0.02,
      torn: 0.07,
      folds: 18,
    });
    // 3D bas-relief skull & crossed bone femurs mounted cleanly on the back center fold of the cloak.
    k.group({ y: cloakY - (cloakY - 0.03) * 0.45, z: -(m.chest.h * 1.12 + 0.14 * (0.45 ** 1.6) + 0.032), ry: Math.PI, rx: -0.18, s: 0.85 }, () => {
      both((s) => {
        k.group({ rz: s * 0.65 }, () => {
          k.add(sweep(smooth([
            { at: [0, -0.068, -0.002], w: 0.01, h: 0.006 },
            { at: [0, -0.045, 0], w: 0.0055, h: 0.005 },
            { at: [0, 0.045, 0], w: 0.0055, h: 0.005 },
            { at: [0, 0.068, -0.002], w: 0.01, h: 0.006 },
          ], 14), { sides: 18, ends: [0.003, 0.003] }), OLD_BONE);
        });
      });
      k.group({ z: 0.014, s: 0.92 }, () => deathsHead(k, true));
    });
  });

  // Sculpted detailed shoulder skulls with leather straps & gold collar chain.
  both((s) => k.group({ x: s * 0.088, y: m.shoulder.y + 0.026, z: m.chest.h * 0.72, ry: s * 0.6, s: 0.64 }, () => deathsHead(k, true)));
  k.add(sweep(smooth([-1, -0.5, 0, 0.5, 1].map((a) => ({
    at: [a * 0.076, m.shoulder.y + 0.012 - (1 - a * a) * 0.03, m.chest.h * (1.5 - a * a * 0.62)] as V3,
    w: 0.0055,
  })), 28), { sides: 18, side: [0, 1, 0] }), GOLD, { shine: 0.85 });
}

/** Very-high-resolution pleated tattered necromancer gown half on each leg (`legR` / `legL`). */
function buildGownHalf(k: Kit, m: Measures, side: 1 | -1): void {
  const { waist } = m;
  const top = waist.y;
  const low = 0.012;
  const long = top - low;
  const turns = 81;
  const wide = 2.1;
  const deep = 2.0;
  const torn = 0.045;
  const train = 0.05;
  const point = (t: number, a: number, fold: number): V3 => {
    const g = t ** 0.7;
    const r = 1 + fold * 0.072 * t;
    const behind = Math.max(0, -Math.cos(a)) ** 1.5 * train * t ** 2.2;
    return [
      side * Math.sin(a) ** 0.94 * waist.w * (0.99 + (wide - 0.99) * g) * r,
      top - t * long,
      Math.cos(a) * waist.h * (0.99 + (deep - 0.99) * g) * r - behind,
    ];
  };
  k.soft((x, y) => Math.min(1, Math.abs(x) / (waist.w * 0.8)) * Math.min(1, Math.max(0, (top - y) / long)) * 0.85, () => {
    const rows = Array.from({ length: 28 }, (_, r) => 1 - r / 27).map((t) => Array.from({ length: turns }, (_, i): V3 => {
      const p = point(t, (i / (turns - 1)) * Math.PI, -Math.sin((i * Math.PI) / 9) * 1.25);
      return t === 1 && i % 12 === 3 ? [p[0], p[1] + torn, p[2]] : p;
    }));
    k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0), (_x, y) => {
      if (y < low + long * 0.075) return GOLD;
      if (y < low + long * 0.11) return CRIMSON;
      return PLUM;
    }, { crisp: true });
  });
  if (side < 0) return;
  k.soft(() => 0, () => {
    const stoleRows = Array.from({ length: 16 }, (_, r) => 1.005 - (r / 15) * 1.005).map((t): V3[] =>
      Array.from({ length: 9 }, (__, c) => (c / 8) * 2 - 1).map((s) => [
        s * 0.028 * m.unit * (0.8 + t * 0.4),
        top - t * long,
        point(t, 0, 0)[2] + 0.008 - Math.abs(s) * 0.004,
      ]),
    );
    k.add(sheet(stoleRows, 0.003), (x, y) => (Math.abs(x) > 0.024 || y < low + 0.022 ? GOLD : CRIMSON), { crisp: true });
    for (const t of [0.28, 0.5, 0.72]) {
      k.add(plate([[0, -0.01], [0.012, 0], [0, 0.01], [-0.012, 0]], 0.005, 0.0015), GOLD, { y: top - t * long, z: point(t, 0, 0)[2] + 0.011, shine: 0.8 });
    }
  });
}

function buildHand(k: Kit, m: Measures, at: V3, from: V3, isLeft: boolean): void {
  if (isLeft) {
    openHand(k, 0.0205 * m.unit, at, [(at[0] - from[0]) * 3, 0.8, 0.5], SKIN, { claw: 1.15, thumb: -1 });
    return;
  }
  const size = 0.026 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.78, 22, 16), SKIN, { x: c * 0.28, z: d * 0.28, s: [0.95, 1.02, 0.9] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const pts = Array.from({ length: 8 }, (_, idx): Ring => {
        const t = idx / 7;
        const e = wrist + a + (b - a) * t;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (idx === 2 || idx === 4 ? 1.18 : 0.92) * (1 - t * 0.22) };
      });
      k.add(sweep(pts, { sides: 16, ends: ["open", w * 0.42], side: [0, 1, 0] }), shade(SKIN, 0.96));
    };
    [-0.62, -0.22, 0.2, 0.62].forEach((y, i) => finger(y, 0.65, 3.85 - Math.abs(i - 1.5) * 0.14, 0.84, 0.2));
    finger(0.54, -0.4, -2.0, 0.88, 0.21, 0.14);
  });
}

function buildStaff(k: Kit, f: { handR: V3; m: Measures }): void {
  const foot = -f.handR[1] / f.m.unit + 0.012;
  // Gnarled twisted dark-wood staff shaft with wrapped leather grip, bone collar rings & gold ferrules.
  const shaftPts = smooth([
    { at: [0, foot, 0] as V3, w: 0.0095 },
    { at: [0.008, foot * 0.55, 0.004] as V3, w: 0.012 },
    { at: [0, 0, 0] as V3, w: 0.013 },
    { at: [-0.01, 0.15, 0.003] as V3, w: 0.012 },
    { at: [0.006, 0.28, -0.003] as V3, w: 0.014 },
    { at: [0, 0.37, 0] as V3, w: 0.0185 },
  ], 68);
  k.add(sweep(shaftPts, { sides: 44 }), (_x, y) => (y > -0.045 && y < 0.045 ? DARK_LEATHER : STAFF_WOOD));
  // Gold end cap cleanly above ground (`foot`), plus bone collar rings along upper staff.
  k.add(lathe([[0.011, foot], [0.0105, foot + 0.025]], 28), GOLD, { shine: 0.8 });
  for (const [sy, sx] of [[0.14, -0.01], [0.22, -0.002], [0.29, 0.005]] as const) {
    k.add(lathe([[0.014, -0.006], [0.0165, 0], [0.014, 0.006]], 28), OLD_BONE, { x: sx, y: sy });
  }
  k.add(lathe([[0.017, 0.328], [0.023, 0.34], [0.017, 0.352]], 36), GOLD, { shine: 0.85 });

  // Staff head: large sculpted skull cradled in 4 curved rib-talons with blazing emerald fire (`spark`).
  k.group({ y: 0.425, s: 1.42 }, () => {
    deathsHead(k, true);
    both((s) => {
      for (const [zOff, scale] of [[-0.01, 1], [0.012, 0.76]] as const) {
        k.add(sweep(smooth([
          { at: [s * 0.03, 0.026, zOff], w: 0.011 * scale },
          { at: [s * 0.066, 0.042, zOff - 0.006], w: 0.009 * scale },
          { at: [s * 0.078, 0.082, zOff + 0.002], w: 0.006 * scale },
          { at: [s * 0.06, 0.114, zOff + 0.012], w: 0.0015 },
        ], 24), { sides: 20, side: [0, 0, 1] }), STAFF_WOOD);
      }
      k.add(shape.rock(0.0092, 2), GREEN, { x: s * 0.0165, y: 0.004, z: 0.0445, glow: true });
    });
    k.part("spark", [0, 0.075, 0], () => {
      k.add(shape.rock(0.022, 2), CORE_GREEN, { y: 0.074, glow: true });
      for (const [x, h, z] of [[0, 0.092, 0], [0.017, 0.058, 0.006], [-0.017, 0.064, -0.004], [0.006, 0.05, -0.014]] as const) {
        k.add(sweep(smooth([
          { at: [x, 0.062, z], w: 0.012 },
          { at: [x * 1.4, 0.076, z], w: 0.0145 },
          { at: [x * 0.9, 0.076 + h * 0.55, z], w: 0.007 },
          { at: [x * 1.5, 0.076 + h, z], w: 0.001 },
        ], 22), { sides: 22, ends: [0.006, "open"] }), (_px, y) => (y > 0.11 ? 0x4fe03c : GREEN), { glow: true });
      }
    });
  });
}

function buildLeftFire(k: Kit): void {
  k.part("x2", [0, 0.044, 0], () => {
    k.add(shape.rock(0.015, 2), CORE_GREEN, { y: 0.052, glow: true });
    for (const [x, z, h, w] of [[0, 0, 0.09, 0.0185], [0.016, 0.008, 0.056, 0.011], [-0.015, -0.004, 0.062, 0.011], [0.004, -0.014, 0.048, 0.009]] as const) {
      k.add(sweep(smooth([
        { at: [x, 0.044, z], w: w * 0.6 },
        { at: [x, 0.058, z], w },
        { at: [x * 0.7 + 0.004, 0.058 + h * 0.5, z], w: w * 0.5 },
        { at: [x * 1.3 - 0.004, 0.058 + h, z], w: 0.001 },
      ], 22), { sides: 22, ends: [w * 0.5, "open"] }), (_px, y) => (y < 0.075 ? CORE_GREEN : y > 0.115 ? 0x4fe03c : GREEN), { glow: true });
    }
  });
}

function buildMordecai(k: Kit, banner: number): void {
  const reach = M.upper + M.fore;
  const twist = STANCE.twist;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0], twist);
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
      buildGownHalf(k, M, side);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => {
        const [x, y, z] = end;
        k.add(sweep(smooth([
          { at: [x, y - 0.028, z - 0.02], w: 0.02, h: 0.018 },
          { at: [x, y - 0.03, z + 0.03], w: 0.024, h: 0.017 },
          { at: [x * 1.1, y - 0.032, z + 0.092], w: 0.004, h: 0.005 },
        ], 20), { sides: 32, ends: [0.006, 0.006] }), BOOT);
        k.add(shape.box(0.014, 0.008, 0.012), GOLD, { x, y: y - 0.018, z: z + 0.02, shine: 0.8 });
      });
    });
  });

  // Upper body: chest (with cloak x1), head, armR -> foreR -> weapon (with spark), armL -> foreL (with x2).
  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, M)));
    k.group({ ry: twist }, () => {
      k.group({ z: M.lean ?? 0 }, () => buildChestGear(k, { ...M, shoulder: { ...M.shoulder, z: 0 } }, banner));
      k.group({ ry: -twist }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k, M)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: () => void): void => {
        const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0];
        const { mid, end } = elbow(shoulder, hand, M.upper, M.fore, hint);
        const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * M.arm });
        const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * M.arm });
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);
        const past = (x: number, y: number, z: number): number => ((x - mid[0]) * (end[0] - mid[0]) + (y - mid[1]) * (end[1] - mid[1]) + (z - mid[2]) * (end[2] - mid[2])) / (M.fore * M.fore);

        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              // Wide draped plum bell sleeves with fluted folds and crisp gold cuff edge only at the rim!
              const sleeve = sweep(smooth([
                up(-0.16, 0.029), up(0.2, 0.039), up(0.86, 0.031), down(0.14, 0.034), down(0.76, 0.052), down(0.88, 0.056),
              ], 48), { sides: 64, ends: [0.014 * M.arm, -0.03 * M.arm] });
              const sp = sleeve.getAttribute("position") as BufferAttribute;
              for (let i = 0; i < sp.count; i++) {
                if (i % 64 % 2 === 1 && i > sp.count * 0.5) {
                  sp.setX(i, sp.getX(i) * 0.96 + mid[0] * 0.04);
                }
              }
              sleeve.computeVertexNormals();
              k.add(sleeve, (x, y, z) => {
                const t = past(x, y, z);
                return t > 0.78 ? GOLD : t > 0.68 ? CRIMSON : PLUM;
              }, { crisp: true });
            });
            buildHand(k, M, end, mid, side > 0);
            hold();
          });
        });
      };

      buildArm(-1, hands.R, hintR, () => {
        k.part("weapon", hands.R, () => k.group({ x: hands.R[0], y: hands.R[1], z: hands.R[2], ry: -twist, s: M.unit }, () => buildStaff(k, { handR: hands.R, m: M })));
      });
      buildArm(1, hands.L, hintL, () => {
        k.group({ x: hands.L[0], y: hands.L[1], z: hands.L[2], ry: -twist, s: M.unit }, () => buildLeftFire(k));
      });
    });
  });
}

export const mordecai: Finished = {
  ...ordinary,
  build: buildMordecai,
};
