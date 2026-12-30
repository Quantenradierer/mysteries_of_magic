// High-detail Spearmen equipment set (docs/art/high-detail.md): ridged kettle hat with riveted brim and arming cap,
// stitched studded leather baldric with front brass buckle and hip dagger, ringed ash spear with winged socketed blade,
// butt-spike and billowing forked pennon, and riveted quartered round shield with planked back and flanged steel boss.
import { SphereGeometry } from "three";
import { Kit, type ModelGeometry, shape } from "../kit";
import { lathe, oval, plate, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { hair } from "../figures/body";
import { HUMAN } from "../figures/human";
import { highMenFine } from "../figures/human-fine";
import { onHead, SPEARMEN, strapped } from "../figures/sets";
import { both, CREAM, DARK_LEATHER, DARK_STEEL, type EquipmentSet, type Fit, GOLD, LEATHER, shade, soldier, STEEL, WOOD } from "../figures/soldier";

const TAU = Math.PI * 2;
const HAIR = 0x7d4e2b;
const soft = (profile: readonly (readonly [number, number])[], n: number): (readonly [number, number])[] =>
  smooth(profile.map(([w, y]) => ({ at: [0, y, 0] as V3, w })), n).map(({ at, w }) => [w, at[1]] as const);

/** High-detail kettle hat: ribbed steel skull with medial comb, broad riveted brim, padded arming cap and nape hair. */
function buildHead(k: Kit, f: Fit): void {
  onHead(k, f, () => {
    const sides = 28;
    // Smooth domed kettle skull with flared waist above the brim.
    const skullProfile = soft([
      [0.071, 0.015],
      [0.071, 0.032],
      [0.068, 0.05],
      [0.058, 0.068],
      [0.04, 0.082],
      [0.016, 0.09],
    ], 11);
    k.add(lathe(skullProfile, sides, { ends: ["open", 0.006] }), STEEL, { z: -0.004, shine: 0.88 });

    // Crossed steel spangen-ribs over the crown + turned apex finial, crisp from above.
    const ribArc = (ry: number, w: number, h: number): void => {
      const pts: V3[] = [
        [0, 0.03, 0.071],
        [0, 0.058, 0.06],
        [0, 0.081, 0.033],
        [0, 0.094, 0],
        [0, 0.081, -0.033],
        [0, 0.058, -0.06],
        [0, 0.03, -0.071],
      ];
      k.add(sweep(smooth(pts.map((at) => ({ at, w, h })), 15), { sides: 6, ends: [0.002, 0.002] }), shade(STEEL, 0.9), { ry, z: -0.004, shine: 0.92 });
    };
    ribArc(0, 0.0065, 0.0065);
    ribArc(Math.PI / 2, 0.0055, 0.0045);
    k.add(lathe([[0.013, 0.092], [0.015, 0.097], [0.007, 0.104], [0.002, 0.111]], 12, { ends: ["open", 0.002] }), GOLD, { z: -0.004, shine: 0.85 });

    // Broad sloped brim with a rolled steel outer rim and dark leather lining underneath.
    const brimProfile = soft([
      [0.066, 0.006],
      [0.078, 0.01],
      [0.097, 0.013],
      [0.104, 0.016],
      [0.102, 0.021],
      [0.092, 0.023],
      [0.072, 0.032],
    ], 10);
    k.add(lathe(brimProfile, sides, { ends: ["open", "open"] }), (_x, y, _z, n) => (y < 0.012 && n.y < 0 ? DARK_LEATHER : y > 0.022 ? shade(STEEL, 0.95) : shade(STEEL, 0.88)), { z: -0.002, shine: 0.78, crisp: true });

    // Rolled outer edge bead around the brim and rivets around the outer flange.
    const rimRing = Array.from({ length: sides + 1 }, (_, i): Ring => {
      const a = (i / sides) * TAU;
      return { at: [Math.cos(a) * 0.103, 0.017, Math.sin(a) * 0.103 - 0.002], w: 0.0038 };
    });
    k.add(sweep(rimRing, { sides: 6, ends: ["open", "open"], side: [0, 1, 0] }), shade(STEEL, 0.76), { shine: 0.82 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      k.add(shape.gem(0.0032), shade(STEEL, 1.15), { x: Math.cos(a) * 0.095, y: 0.021, z: Math.sin(a) * 0.095 - 0.002, shine: 0.9 });
    }

    // Riveted brass brow band around the base of the crown.
    k.add(lathe([[0.072, 0.025], [0.075, 0.028], [0.075, 0.035], [0.071, 0.038]], sides, { ends: ["open", "open"] }), GOLD, { z: -0.004, shine: 0.75 });
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) / 16) * TAU;
      k.add(new SphereGeometry(0.0038, 5, 3), shade(GOLD, 1.15), { x: Math.cos(a) * 0.075, y: 0.0315, z: Math.sin(a) * 0.075 - 0.004, shine: 0.85 });
    }

    // Padded leather arming cap collar and combed nape hair tucked cleanly under the brim.
    k.add(sweep([
      { at: [0, -0.004, -0.008], w: 0.068, h: 0.056 },
      { at: [0, 0.018, -0.008], w: 0.069, h: 0.058 },
    ], { sides: 18, ends: ["open", "open"] }), DARK_LEATHER);
    hair(k, [
      { at: [0, -0.062, -0.026], w: 0.049, h: 0.034 },
      { at: [0, -0.028, -0.022], w: 0.062, h: 0.046 },
      { at: [0, 0.008, -0.014], w: 0.069, h: 0.054 },
    ], HAIR, 18, [0.004, "open"], 0.09, 0.004);
  });
}

/** 3D stitched leather baldric wrapping over the right shoulder, across chest and back to the left hip, with brass buckle and hip dagger. */
function buildChest(k: Kit, f: Fit): void {
  const { chest, waist, shoulder, unit, lean = 0 } = f.m;
  k.group({ ry: f.trunk }, () => {
    const strap = (points: readonly V3[]): void => {
      k.add(sweep(smooth(points.map((at) => ({ at, w: 0.0155 * unit, h: 0.0055 * unit })), 12), { sides: 8, ends: [0.002, 0.002], side: [0, 0, 1] }), (_x, _y, z) => (Math.abs(z) < 0.003 ? shade(LEATHER, 0.85) : LEATHER));
    };
    const surf = (xFrac: number, y: number, front: 1 | -1): V3 => {
      const t = Math.min(1, Math.max(0, (y - waist.y) / (chest.y - waist.y)));
      const [w, h] = [waist.w + (chest.w - waist.w) * t, waist.h + (chest.h - waist.h) * t];
      const zCurve = (1 - Math.abs(xFrac) ** 2.3) ** (1 / 2.3) * h * 1.07 + 0.004 * unit;
      return [xFrac * w * 1.04, y, front * zCurve + lean * (t - 1)];
    };
    const frontPts: V3[] = [
      [-chest.w * 0.66, shoulder.y + 0.022 * unit, 0.01 * unit],
      surf(-0.56, shoulder.y - 0.01 * unit, 1),
      surf(-0.26, chest.y, 1),
      surf(0.12, (chest.y + waist.y) * 0.5, 1),
      surf(0.55, waist.y + 0.022 * unit, 1),
      [waist.w * 0.94, waist.y + 0.004 * unit, 0.01 * unit],
    ];
    const backPts: V3[] = [
      [-chest.w * 0.66, shoulder.y + 0.022 * unit, -0.01 * unit],
      surf(-0.52, shoulder.y - 0.01 * unit, -1),
      surf(-0.18, chest.y, -1),
      surf(0.2, (chest.y + waist.y) * 0.5, -1),
      surf(0.62, waist.y + 0.022 * unit, -1),
      [waist.w * 0.94, waist.y + 0.004 * unit, -0.01 * unit],
    ];
    strap(frontPts);
    strap(backPts);

    // Shoulder bridge joining front and back straps cleanly.
    const bridgePts: V3[] = [
      frontPts[0]!,
      [-chest.w * 0.68, shoulder.y + 0.03 * unit, 0],
      backPts[0]!,
    ];
    k.add(sweep(bridgePts.map((at) => ({ at, w: 0.0165 * unit, h: 0.006 * unit })), { sides: 8, ends: [0.002, 0.002], side: [1, 0, 0] }), DARK_LEATHER);

    // Brass studs along the front and back baldric, plus an open brass buckle on the chest.
    for (const pt of [frontPts[1]!, frontPts[3]!, frontPts[4]!, backPts[1]!, backPts[2]!, backPts[3]!, backPts[4]!]) {
      k.add(new SphereGeometry(0.0048 * unit, 6, 4), GOLD, { x: pt[0], y: pt[1], z: pt[2] + Math.sign(pt[2]) * 0.005 * unit, shine: 0.8 });
    }
    const mid = frontPts[2]!;
    k.group({ x: mid[0], y: mid[1], z: mid[2] + 0.005 * unit, rz: -0.68, ry: -0.25, s: unit }, () => {
      for (const [w, h, x, y] of [[0.032, 0.005, 0, 0.011], [0.032, 0.005, 0, -0.011], [0.005, 0.022, 0.013, 0], [0.005, 0.022, -0.013, 0], [0.015, 0.0035, 0.004, 0]] as const) {
        k.add(shape.box(w, h, 0.005), GOLD, { x, y, shine: 0.8 });
      }
    });

    // Brass strap ring at the left hip and a neat sheathed side-dagger angled back clear of the shield and left leg.
    const hipRing = [waist.w * 0.92, waist.y - 0.004 * unit, -0.018 * unit] as const;
    k.add(shape.ring(0.012 * unit, 0.0032 * unit), GOLD, { x: hipRing[0], y: hipRing[1], z: hipRing[2], ry: Math.PI / 2, shine: 0.8 });
    k.group({ x: waist.w * 0.84, y: waist.y - 0.01 * unit, z: -waist.h * 0.68, rx: -0.58, ry: -0.25, rz: -0.18, s: unit }, () => {
      // Leather scabbard with brass chape tip.
      k.add(sweep([
        { at: [0, -0.105, 0], w: 0.005, h: 0.004 },
        { at: [0, -0.04, 0], w: 0.011, h: 0.007 },
        { at: [0, 0.015, 0], w: 0.013, h: 0.008 },
      ], { sides: 8, ends: [0.002, 0] }), (_x, y) => (y < -0.08 ? GOLD : DARK_LEATHER), { shine: 0.25, crisp: true });
      // Dagger crossguard, grip and pommel.
      k.add(shape.box(0.036, 0.007, 0.012), GOLD, { y: 0.02, shine: 0.75 });
      k.add(lathe([[0.0075, 0.024], [0.0085, 0.064]], 6), LEATHER);
      k.add(new SphereGeometry(0.01, 6, 4), GOLD, { y: 0.072, shine: 0.8 });
    });
  });
}

/** High-detail spear: butt-spike, ringed ash shaft with leather grip, winged socketed leaf-blade and billowing forked pennon. */
function buildWeapon(k: Kit, f: Fit): void {
  const foot = -f.handR[1] / f.m.unit + 0.012;
  const buttTop = foot + 0.036;
  // Steel butt-shoe (sauroter) whose tip stays strictly at `foot` (>= y = 0).
  k.add(sweep([
    { at: [0, foot, 0], w: 0.0055, h: 0.0055 },
    { at: [0, foot + 0.024, 0], w: 0.0125, h: 0.0125 },
    { at: [0, buttTop, 0], w: 0.014, h: 0.014 },
  ], { sides: 8, ends: [0.001, "open"] }), DARK_STEEL, { facet: true, shine: 0.8 });
  k.add(lathe([[0.0155, buttTop - 0.005], [0.016, buttTop + 0.003]], 10, { ends: ["open", "open"] }), GOLD, { shine: 0.7 });

  // Ash shaft with subtle grain and cord-bound leather hand-grip near y = 0.
  k.add(sweep([
    { at: [0, buttTop, 0], w: 0.0125 },
    { at: [0, -0.055, 0], w: 0.012 },
    { at: [0, 0.06, 0], w: 0.012 },
    { at: [0, 0.54, 0], w: 0.0105 },
  ], { sides: 14 }), (x, y, z) => (Math.sin(Math.atan2(z, x) * 4 + y * 12) > 0.3 ? shade(WOOD, 0.9) : WOOD));
  k.add(lathe(Array.from({ length: 11 }, (_, i) => [i % 2 ? 0.0142 : 0.0124, -0.05 + i * 0.01] as const), 10, { ends: ["open", "open"] }), (_x, y) => (Math.round((y + 0.05) / 0.01) % 2 ? LEATHER : DARK_LEATHER), { crisp: true });
  for (const ry of [-0.054, 0.054]) k.add(lathe([[0.0135, ry - 0.004], [0.015, ry], [0.0135, ry + 0.004]], 10, { ends: ["open", "open"] }), GOLD, { shine: 0.75 });

  // Ridged socketed spearhead with winged side lugs and brass collar.
  k.group({ y: 0.53, s: 1.12 }, () => {
    k.add(lathe([[0.016, -0.01], [0.0185, 0.005], [0.0155, 0.03], [0.013, 0.036]], 14, { ends: ["open", "open"] }), DARK_STEEL, { shine: 0.75 });
    k.add(lathe([[0.018, 0.002], [0.0195, 0.008], [0.018, 0.014]], 12, { ends: ["open", "open"] }), GOLD, { shine: 0.75 });
    // Winged side lugs angled slightly up at the base of the socket.
    both((s) => k.add(plate([[0.012, 0], [0.033, -0.002], [0.036, 0.009], [0.014, 0.016]], 0.008), STEEL, { ry: s > 0 ? 0 : Math.PI, y: 0.011, shine: 0.85 }));
    // Faceted leaf blade with raised midrib (8-sided lenticular cross-section).
    k.add(sweep(smooth([
      { at: [0, 0.032, 0], w: 0.013, h: 0.009 },
      { at: [0, 0.06, 0], w: 0.038, h: 0.012 },
      { at: [0, 0.098, 0], w: 0.025, h: 0.009 },
      { at: [0, 0.16, 0], w: 0.0025, h: 0.0025 },
    ], 9), { sides: 8, ends: ["open", 0.002] }), (x) => (Math.abs(x) < 0.01 ? shade(STEEL, 0.9) : shade(STEEL, 1.12)), { facet: true, shine: 0.92 });
  });

  // Rich billowing forked pennon in bright owner colour with gold binding rings and light transmission.
  const y0 = 0.528;
  for (const py of [y0, y0 - 0.052, y0 - 0.104]) {
    k.add(lathe([[0.0145, py - 0.004], [0.0155, py], [0.0145, py + 0.004]], 10, { ends: ["open", "open"] }), GOLD, { shine: 0.75 });
  }
  const cols = 12;
  const rows = 5;
  const at = (t: number, v: number): V3 => {
    const wave = Math.sin(t * 7.2) * 0.018 * Math.min(1, t * 2.5);
    const flutter = Math.cos(t * 11 + v * 2) * 0.004 * t;
    return [0.225 * t * 0.72 + wave * 0.7 + flutter, y0 - 0.11 * v - 0.225 * t * 0.11, -0.008 - 0.225 * t * 0.68 + wave];
  };
  const grid: V3[][] = Array.from({ length: rows }, (_, r) => {
    const v0 = r / (rows - 1);
    const end = 1 - Math.sin(v0 * Math.PI) * 0.34;
    const v1 = 0.13 + v0 * 0.74;
    return Array.from({ length: cols }, (_, c) => {
      const t = c / (cols - 1);
      return at(t * end, v0 + (v1 - v0) * t);
    });
  });
  k.add(sheet(grid, 0), shade(f.banner, 1.3), { thin: 0.65 });
}

/** High-detail quartered round shield: 36-sided dome, planked wood back, flanged steel boss, gold border and rivets. */
function buildLeft(k: Kit, f: Fit): void {
  const n = 36;
  const r = 0.106;
  const outline = oval(r, r, n);
  const bulge = (x: number, y: number): number => 0.033 * (1 - (x * x + y * y) / (r * r));
  const shells = (scales: readonly number[], off: number): V3[][] => scales.map((s) => [...outline, outline[0]!].map(([x, y]): V3 => [x * s, y * s, bulge(x * s, y * s) + off]));

  strapped(k, f, 0.42, -0.15, () => {
    // Front face quartered in owner's colour and cream, with subtle plank grain.
    k.add(sheet(shells([0.96, 0.84, 0.68, 0.48, 0.25, 0.02], 0.005), 0), (x, y) => {
      const grain = Math.floor(x / 0.028 + 6) % 2 ? 0.97 : 1.03;
      const base = x * y < 0 && Math.hypot(x, y) > 0.014 ? CREAM : f.banner;
      return shade(base, grain);
    }, { crisp: true });

    // Wooden planked back with iron bracing bar and leather grip.
    k.add(sheet(shells([0.02, 0.35, 0.68, 0.97], -0.003), 0), (x) => (Math.floor(x / 0.028 + 6) % 2 ? shade(WOOD, 0.88) : WOOD), { crisp: true });
    k.add(shape.box(0.014, r * 1.45, 0.006), DARK_STEEL, { x: -0.042, z: 0.014, shine: 0.55 });
    k.add(sweep([
      { at: [0, -0.036, 0.012], w: 0.006, h: 0.004 },
      { at: [0, 0, -0.004], w: 0.006, h: 0.004 },
      { at: [0, 0.036, 0.012], w: 0.006, h: 0.004 },
    ], { sides: 6, ends: ["open", "open"] }), DARK_LEATHER);

    // Raised gold quartering ribs on the shield face.
    for (const [a, b] of [[[0, r * 0.93], [0, -r * 0.93]], [[-r * 0.93, 0], [r * 0.93, 0]]] as const) {
      const upright = a[0] === b[0];
      k.add(sweep([0, 0.25, 0.5, 0.75, 1].map((t) => {
        const [x, y] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        return { at: [x, y, bulge(x, y) + 0.005] as V3, w: 0.0045, h: 0.003 };
      }), { sides: 4, side: upright ? [1, 0, 0] : [0, 1, 0], ends: ["open", "open"] }), GOLD, { shine: 0.75 });
    }

    // Rounded gold rim and 20 brass dome rivets around the border.
    k.add(sweep([...outline, outline[0]!].map(([x, y]) => ({ at: [x * 0.975, y * 0.975, 0.002] as V3, w: 0.0075, h: 0.0085 })), { sides: 8, ends: ["open", "open"], side: [0, 0, 1] }), GOLD, { shine: 0.75 });
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU;
      const [rx, ry] = [Math.cos(a) * r * 0.975, Math.sin(a) * r * 0.975];
      k.add(new SphereGeometry(0.0045, 5, 3), shade(GOLD, 1.18), { x: rx, y: ry, z: 0.01, shine: 0.85 });
    }

    // Bold flanged steel umbo (central boss) with dome rivets.
    k.add(lathe(soft([
      [0.039, 0],
      [0.037, 0.004],
      [0.03, 0.008],
      [0.029, 0.018],
      [0.021, 0.028],
      [0.008, 0.034],
    ], 10), 20, { ends: ["open", 0.003] }), (_x, y) => (y < 0.008 ? GOLD : STEEL), { z: 0.03, rx: Math.PI / 2, shine: 0.92, crisp: true });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      k.add(shape.gem(0.0038), GOLD, { x: Math.cos(a) * 0.034, y: Math.sin(a) * 0.034, z: 0.033, shine: 0.85 });
    }
  });
}

export const limit = 12_000;

export const set: EquipmentSet = {
  ...SPEARMEN,
  head: buildHead,
  chest: buildChest,
  weapon: buildWeapon,
  left: buildLeft,
};

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(SPEARMEN.gait);
  soldier(k, HUMAN, SPEARMEN, banner);
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(set.gait);
  soldier(k, highMenFine(2), set, banner);
  return k.build();
};
