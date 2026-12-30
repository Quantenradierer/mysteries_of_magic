// High-detail Halberdiers equipment set (docs/art/high-detail.md): ridged sallet with articulated lobster-tail
// lames, riveted brow band, mail aventail and sculpted feather plume; Gothic medial-ridged breastplate with fauld lames,
// gorget, side straps and 3-lame pauldrons; and langeted halberd with faceted thrusting spike, bevelled axe head and beak.
import { BufferAttribute, SphereGeometry } from "three";
import { Kit, type ModelGeometry, shape } from "../kit";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { HUMAN } from "../figures/human";
import { highMenFine } from "../figures/human-fine";
import { onHead } from "../figures/sets";
import { HALBERDIERS, onShaft } from "../figures/sets-arms";
import { both, DARK_LEATHER, DARK_STEEL, type EquipmentSet, type Fit, GOLD, MAIL, shade, soldier, STEEL, WOOD } from "../figures/soldier";

const TAU = Math.PI * 2;
const HALF = Math.PI / 2;

const soft = (profile: readonly (readonly [number, number])[], n: number): (readonly [number, number])[] =>
  smooth(profile.map(([w, y]) => ({ at: [0, y, 0] as V3, w })), n).map(({ at, w }) => [w, at[1]] as const);

const links = (colour: number, cell = 0.006, round = 22) => (x: number, y: number, z: number): number =>
  shade(colour, (Math.floor(y / cell) + Math.floor((Math.atan2(z, x) / TAU + 1) * round)) % 2 ? 0.88 : 1.05);

/** High-detail sallet helmet: medial-ridged skull, articulated tail lames, riveted brow reinforce, mail aventail and feathered plume. */
function buildHead(k: Kit, f: Fit): void {
  onHead(k, f, () => {
    const sides = 28;
    // Smooth sallet skull bowl with swept lower brow.
    k.add(lathe(soft([
      [0.076, 0.006],
      [0.079, 0.028],
      [0.075, 0.052],
      [0.064, 0.074],
      [0.044, 0.09],
      [0.018, 0.098],
    ], 11), sides, { ends: ["open", 0.006] }), STEEL, { z: -0.003, shine: 0.88 });

    // Raised medial keel/comb running from forehead over the crown to the nape.
    const combPts: V3[] = [
      [0, 0.024, 0.077],
      [0, 0.058, 0.066],
      [0, 0.088, 0.036],
      [0, 0.104, -0.002],
      [0, 0.088, -0.04],
      [0, 0.056, -0.068],
      [0, 0.022, -0.081],
    ];
    k.add(sweep(smooth(combPts.map((at) => ({ at, w: 0.007, h: 0.0075 })), 15), { sides: 6, ends: [0.002, 0.002] }), shade(STEEL, 0.9), { z: -0.003, shine: 0.92 });

    // Articulated 3-lame lobster-tail neck guard sweeping back from the bowl.
    const lames: readonly [y0: number, y1: number, z0: number, z1: number, w0: number, w1: number][] = [
      [0.024, 0.002, -0.076, -0.094, 0.079, 0.089],
      [0.006, -0.016, -0.087, -0.106, 0.086, 0.096],
      [-0.012, -0.036, -0.098, -0.116, 0.092, 0.1],
    ];
    lames.forEach(([y0, y1, z0, z1, w0, w1], idx) => {
      const arc = (y: number, zBack: number, w: number): V3[] =>
        [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((a) => {
          const ang = a * 1.68;
          return [Math.sin(ang) * w, y + Math.abs(a) * 0.024, -0.004 + Math.cos(ang) * zBack];
        });
      k.add(sheet([arc(y1, z1, w1), arc(y0, z0, w0)], 0.0035), shade(STEEL, idx === 2 ? 0.84 : 0.9), { shine: 0.85 });
      for (const s of [-1, 1] as const) {
        const ang = s * 1.15;
        k.add(new SphereGeometry(0.0034, 5, 3), GOLD, { x: Math.sin(ang) * w1 * 0.96, y: y1 + 0.016, z: -0.004 + Math.cos(ang) * z1, shine: 0.8 });
      }
    });

    // Dark steel brow reinforce band with 16 dome rivets.
    k.add(lathe([[0.078, 0.003], [0.086, 0.011], [0.085, 0.021], [0.079, 0.025]], sides, { ends: ["open", "open"] }), DARK_STEEL, { z: -0.003, shine: 0.75 });
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) / 16) * TAU;
      k.add(new SphereGeometry(0.0034, 5, 3), shade(STEEL, 1.15), { x: Math.cos(a) * 0.086, y: 0.016, z: Math.sin(a) * 0.086 - 0.003, shine: 0.85 });
    }

    // Mail aventail with undulating lower points and alternating mail link rows.
    const mailRings = smooth([
      { at: [0, -0.102, -0.012], w: 0.076, h: 0.064 },
      { at: [0, -0.052, -0.022], w: 0.066, h: 0.052 },
      { at: [0, 0.01, -0.012], w: 0.073, h: 0.063 },
    ], 12).map((g, i) => (i === 0 || i === 11 ? g : { ...g, w: g.w * (1 + (i % 2 ? 0.022 : -0.022)), h: g.h! * (1 + (i % 2 ? 0.022 : -0.022)) }));
    const mail = sweep(mailRings, { sides: 24, ends: ["open", "open"] });
    const mp = mail.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < 24; i++) mp.setY(i, mp.getY(i) + Math.cos((i / 24) * TAU * 8) * 0.006);
    mail.computeVertexNormals();
    k.add(mail, links(MAIL), { shine: 0.4, crisp: true });

    // Brass plume socket seated neatly on the temple side of the sallet, with a full feathered plume curving cleanly out of it.
    k.add(lathe([[0.009, -0.01], [0.012, 0.006], [0.011, 0.022]], 10, { ends: [0.002, "open"] }), GOLD, { x: 0.055, y: 0.036, z: 0.052, rx: 0.45, rz: -0.25, shine: 0.85 });
    const quill: readonly (readonly [y: number, z: number, w: number, xOff: number])[] = [
      [0.044, 0.058, 0.011, 0.056],
      [0.082, 0.044, 0.027, 0.058],
      [0.114, 0.01, 0.034, 0.058],
      [0.128, -0.038, 0.032, 0.055],
      [0.118, -0.092, 0.022, 0.051],
      [0.092, -0.14, 0.004, 0.046],
    ];
    const plume = sweep(smooth(quill.map(([y, z, w, x]) => ({ at: [x, y + 0.006, z], w: 0.012, h: w })), 15), { sides: 12, ends: [0.003, 0.006] });
    const pp = plume.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < pp.count; i++) {
      const z = pp.getZ(i);
      const y = pp.getY(i);
      const barb = Math.sin(z * 160 + y * 120) * 0.0025;
      pp.setX(i, pp.getX(i) + barb * 0.5);
      pp.setY(i, y + barb);
    }
    plume.computeVertexNormals();
    k.add(plume, (_x, y, z) => (Math.sin(y * 140 + z * 110) > 0.2 ? shade(f.banner, 1.24) : shade(f.banner, 1.04)), { thin: 0.4 });
  });
}

/** Gothic medial-ridged breastplate with overlapping waist fauld, gorget, side straps, and 3-lame pauldrons. */
function buildChest(k: Kit, f: Fit): void {
  const { m } = f;
  const { chest, waist, shoulder, unit, lean = 0 } = m;
  const low = waist.y + 0.012 * unit;

  const over = (y: number, by: number, front = 0): Ring => {
    const t = Math.min(1, Math.max(0, (y - waist.y) / (chest.y - waist.y)));
    return {
      at: [0, y, lean * (t - 1) + front],
      w: (waist.w + (chest.w - waist.w) * t) * by,
      h: (waist.h + (chest.h - waist.h) * t) * (by + 0.05),
    };
  };

  k.group({ ry: f.trunk }, () => {
    // Cuirass with crisp medial front ridge and Gothic V-flutes.
    const cuirass = sweep([
      over(low + 0.014 * unit, 1.1, 0.002),
      over(low + (chest.y - low) * 0.42, 1.09, 0.005),
      over(chest.y + 0.004 * unit, 1.11, 0.006),
      { at: [0, shoulder.y + 0.012 * unit, 0.003], w: chest.w * 1.02, h: chest.h * 0.99 },
      { at: [0, shoulder.y + 0.036 * unit, lean * 0.3], w: 0.062 * unit, h: 0.058 * unit },
    ], { sides: 24, ends: ["open", "open"], square: 2.3 });
    const cp = cuirass.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < cp.count; i++) {
      const [x, y, z] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
      if (z > 0 && y < shoulder.y + 0.014 * unit) {
        const ridge = Math.max(0, 1 - Math.abs(x) / (chest.w * 0.55));
        cp.setZ(i, z + ridge * 0.013 * unit);
      }
      if (z < 0 && y < shoulder.y + 0.01 * unit && y > low + 0.016 * unit) {
        const backRidge = Math.max(0, 1 - Math.abs(x) / (chest.w * 0.45));
        cp.setZ(i, z - backRidge * 0.008 * unit);
      }
    }
    cuirass.computeVertexNormals();
    k.add(cuirass, (_x, y) => (y > shoulder.y + 0.015 * unit ? DARK_STEEL : STEEL), { shine: 0.9, crisp: true });

    // Rolled collar rim at the top of the gorget.
    k.add(lathe([[0.06, -0.005], [0.067, 0], [0.061, 0.005]], 18, { ends: ["open", "open"] }), DARK_STEEL, { y: shoulder.y + 0.032 * unit, z: lean * 0.3, s: [unit, 1, unit * 0.94], shine: 0.8 });

    // Two articulated waist fauld lames with rivets above the tunic skirt so the owner's colour below stays bright.
    for (let i = 0; i < 2; i++) {
      const y0 = low + (1 - i) * 0.014 * unit;
      const y1 = y0 + 0.018 * unit;
      const lame = sweep([over(y0, 1.17 + i * 0.025, 0.004), over(y1, 1.1 + i * 0.02, 0.003)], { sides: 24, ends: ["open", "open"], square: 2.3 });
      k.add(lame, (_x, y) => (i === 1 && y < y0 + 0.004 * unit ? DARK_STEEL : shade(STEEL, 0.92 - i * 0.04)), { shine: 0.88, crisp: true });
    }
    for (let i = 0; i < 10; i++) {
      const a = ((i + 0.5) / 10) * TAU;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      const f = (Math.abs(c) ** 2.3 + Math.abs(d) ** 2.3) ** (-1 / 2.3);
      k.add(shape.gem(0.0032 * unit), GOLD, { x: c * f * waist.w * 1.24, y: low + 0.007 * unit, z: d * f * waist.h * 1.28, shine: 0.8 });
    }

    // Besagew rondels over the front armpit seams and leather side straps under the arms.
    both((s) => {
      k.add(lathe([[0.018 * unit, 0], [0.016 * unit, 0.004 * unit], [0.003 * unit, 0.01 * unit]], 12, { ends: ["open", 0.002 * unit] }), (_x, y) => (y < 0.004 * unit ? DARK_STEEL : STEEL), { x: s * chest.w * 0.86, y: shoulder.y - 0.01 * unit, z: chest.h * 0.98, rx: Math.PI / 2 - 0.2, ry: s * 0.35, shine: 0.9, crisp: true });
      k.add(shape.box(0.014 * unit, 0.034 * unit, 0.026 * unit), DARK_LEATHER, { x: s * chest.w * 1.04, y: (chest.y + waist.y) * 0.52, rz: s * 0.08 });
      k.add(shape.gem(0.004 * unit), GOLD, { x: s * chest.w * 1.08, y: (chest.y + waist.y) * 0.52, shine: 0.75 });
    });
  });

  // Articulated 3-lame steel pauldrons with dark steel rolled trim and brass rivets.
  both((s) => k.group({ x: s * shoulder.x * 1.03, y: shoulder.y + 0.008, z: shoulder.z ?? 0, rz: -s * 0.35 }, () => {
    const r = Math.max(1, m.arm);
    const h = unit;
    const lame = (y: number, rad: number, high: number, last: boolean): void => void k.add(
      sweep([{ at: [0, y, 0], w: rad * 1.03 }, { at: [0, y + 0.004 * h, 0], w: rad * 1.06 }, { at: [0, y + high, 0], w: rad * 0.93 }], { sides: 16, ends: ["open", "open"] }),
      (_x, py) => (last && py < y + 0.003 * h ? DARK_STEEL : last ? shade(STEEL, 0.94) : STEEL),
      { shine: 0.88, crisp: true },
    );
    lame(-0.027 * h, 0.051 * r, 0.019 * h, true);
    lame(-0.012 * h, 0.0485 * r, 0.019 * h, false);
    k.add(sweep([
      { at: [0, 0.003 * h, 0], w: 0.0465 * r },
      { at: [0, 0.007 * h, 0], w: 0.0475 * r },
      { at: [0, 0.022 * h, 0], w: 0.041 * r },
      { at: [0, 0.032 * h, 0], w: 0.033 * r },
      { at: [0, 0.039 * h, 0], w: 0.023 * r },
    ], { sides: 16, ends: ["open", 0.006 * h] }), STEEL, { shine: 0.9 });
    k.add(new SphereGeometry(0.0055 * r, 6, 4), DARK_STEEL, { y: 0.046 * h, shine: 0.8 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      k.add(shape.gem(0.0032 * r), GOLD, { x: Math.cos(a) * 0.052 * r, y: -0.017 * h, z: Math.sin(a) * 0.052 * r, shine: 0.8 });
    }
  }));
}

/** High-detail halberd: butt-shoe, grained ash haft with riveted langets, faceted spear spike, bevelled axe blade and rear beak. */
function buildWeapon(k: Kit, f: Fit): void {
  onShaft(k, f, (foot) => {
    const buttTop = foot + 0.036;
    // Steel butt-shoe and brass ferrule at the foot of the shaft.
    k.add(sweep([
      { at: [0, foot, 0], w: 0.006 },
      { at: [0, foot + 0.024, 0], w: 0.0135 },
      { at: [0, buttTop, 0], w: 0.0145 },
    ], { sides: 10, ends: [0.001, "open"] }), DARK_STEEL, { facet: true, shine: 0.8 });
    k.add(lathe([[0.0155, buttTop - 0.004], [0.0165, buttTop + 0.003]], 10, { ends: ["open", "open"] }), GOLD, { shine: 0.75 });

    // Sturdy ash shaft with wood grain and cord-bound leather grips at both hand positions.
    k.add(sweep([
      { at: [0, buttTop, 0], w: 0.0135 },
      { at: [0, 0.18, 0], w: 0.0125 },
      { at: [0, 0.46, 0], w: 0.0115 },
    ], { sides: 14 }), (x, y, z) => (Math.sin(Math.atan2(z, x) * 4 + y * 10) > 0.35 ? shade(WOOD, 0.88) : WOOD));
    const grips = f.twoHands ? [0, Math.hypot(...f.shaft)] : [0];
    for (const gy of grips) {
      k.add(lathe(Array.from({ length: 9 }, (_, i) => [i % 2 ? 0.0148 : 0.013, gy - 0.036 + i * 0.009] as const), 10, { ends: ["open", "open"] }), (_x, y) => (Math.round((y - gy + 0.036) / 0.009) % 2 ? DARK_LEATHER : shade(DARK_LEATHER, 1.25)), { crisp: true });
    }

    // Iron langets (straps) running down from the head with rivets.
    both((s) => {
      k.add(shape.box(0.004, 0.24, 0.012), DARK_STEEL, { x: s * 0.0125, y: 0.32, shine: 0.7 });
      for (const ry of [0.22, 0.27, 0.32]) k.add(shape.gem(0.0028), GOLD, { x: s * 0.015, y: ry, shine: 0.8 });
    });

    // Ridged socketed thrusting spike with brass collar.
    k.group({ y: 0.445, s: 1.08 }, () => {
      k.add(lathe([[0.016, -0.006], [0.018, 0.008], [0.014, 0.028]], 12, { ends: ["open", "open"] }), DARK_STEEL, { shine: 0.75 });
      k.add(lathe([[0.018, 0.004], [0.0195, 0.009], [0.018, 0.014]], 10, { ends: ["open", "open"] }), GOLD, { shine: 0.8 });
      k.add(sweep(smooth([
        { at: [0, 0.026, 0], w: 0.013, h: 0.009 },
        { at: [0, 0.056, 0], w: 0.032, h: 0.011 },
        { at: [0, 0.102, 0], w: 0.02, h: 0.008 },
        { at: [0, 0.162, 0], w: 0.0025, h: 0.0025 },
      ], 9), { sides: 8, ends: ["open", 0.002] }), (x) => (Math.abs(x) < 0.009 ? shade(STEEL, 0.9) : shade(STEEL, 1.12)), { facet: true, shine: 0.94 });
    });

    // Axe blade forward and curved armour-piercing beak behind, joined by a collared socket.
    k.group({ y: 0.375, ry: -HALF * 0.72 }, () => {
      // Swept crescent axe blade with wide bevelled cutting edge.
      k.add(plate([
        [0.008, -0.034],
        [0.05, -0.044],
        [0.098, -0.092],
        [0.123, -0.04],
        [0.128, 0.014],
        [0.114, 0.07],
        [0.056, 0.034],
        [0.008, 0.036],
      ], 0.017, 0.0065), (x) => (x > 0.09 ? 0xe0e8ee : x < 0.04 ? shade(STEEL, 0.88) : STEEL), { shine: 0.92 });
      // Sculpted bevelled cheek-straps and rivets locking the axe neck to the socket.
      k.add(plate([
        [-0.004, -0.024],
        [0.038, -0.022],
        [0.044, 0],
        [0.038, 0.022],
        [-0.004, 0.024],
      ], 0.019, 0.003), DARK_STEEL, { shine: 0.78 });
      for (const ry of [-0.013, 0.013]) both((s) => k.add(shape.gem(0.0034), GOLD, { x: 0.03, y: ry, z: s * 0.01, shine: 0.85 }));

      // Bevelled rear armour-piercing hook (fluke).
      k.add(plate([
        [-0.008, 0.028],
        [-0.048, 0.022],
        [-0.098, -0.03],
        [-0.054, -0.014],
        [-0.008, -0.022],
      ], 0.014, 0.004), (x) => (x < -0.075 ? 0xdde4ea : STEEL), { shine: 0.9 });

      // Faceted central socket collar with upper and lower brass rings.
      k.add(lathe([[0.0185, -0.052], [0.0195, -0.044], [0.0185, 0.046], [0.0185, 0.054]], 10, { ends: [0, 0] }), DARK_STEEL, { shine: 0.7 });
      for (const ry of [-0.046, 0.046]) k.add(lathe([[0.02, ry - 0.004], [0.0215, ry], [0.02, ry + 0.004]], 10, { ends: ["open", "open"] }), GOLD, { shine: 0.8 });
    });
  });
}

export const limit = 12_000;

export const set: EquipmentSet = {
  ...HALBERDIERS,
  head: buildHead,
  chest: buildChest,
  weapon: buildWeapon,
};

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(HALBERDIERS.gait);
  soldier(k, HUMAN, HALBERDIERS, banner);
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(set.gait);
  soldier(k, highMenFine(2), set, banner);
  return k.build();
};
