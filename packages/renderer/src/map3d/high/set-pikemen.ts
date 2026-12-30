// High-detail Pikemen equipment set (docs/art/high-detail.md): tall-combed morion with roped crescent brim, riveted
// brow and mail aventail; Gothic medial-ridged breastplate with 3-lame pauldrons, besagews and a folded owner-colour
// sash knotted at the hip; and long-shafted pike with riveted iron langets, cord grips, winged blade and billowing pennon.
import { BufferAttribute, SphereGeometry } from "three";
import { Kit, type ModelGeometry, shape } from "../kit";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { HUMAN } from "../figures/human";
import { highMenFine } from "../figures/human-fine";
import { onHead } from "../figures/sets";
import { onShaft, PIKEMEN } from "../figures/sets-arms";
import { both, DARK_LEATHER, DARK_STEEL, type EquipmentSet, type Fit, GOLD, MAIL, shade, soldier, STEEL, WOOD } from "../figures/soldier";

const TAU = Math.PI * 2;

const soft = (profile: readonly (readonly [number, number])[], n: number): (readonly [number, number])[] =>
  smooth(profile.map(([w, y]) => ({ at: [0, y, 0] as V3, w })), n).map(({ at, w }) => [w, at[1]] as const);

const links = (colour: number, cell = 0.006, round = 22) => (x: number, y: number, z: number): number =>
  shade(colour, (Math.floor(y / cell) + Math.floor((Math.atan2(z, x) / TAU + 1) * round)) % 2 ? 0.88 : 1.05);

/** High-detail morion: smooth almond bowl, high fluted brass comb with roped edge, swept crescent brim, curved-line rivets and mail aventail. */
function buildHead(k: Kit, f: Fit): void {
  onHead(k, f, () => {
    const sides = 32;
    // Smooth high-domed morion bowl.
    k.add(lathe(soft([
      [0.075, 0.01],
      [0.076, 0.032],
      [0.071, 0.054],
      [0.06, 0.073],
      [0.042, 0.089],
      [0.018, 0.098],
    ], 12), sides, { ends: ["open", 0.006] }), STEEL, { z: -0.003, shine: 0.88 });

    // Swept crescent brim rising sharply at front and back, dipping at the sides.
    const brimCols = 32;
    const brimPt = (a: number, r: number, up: number): V3 => {
      const c = Math.cos(a);
      return [Math.sin(a) * r * 0.92, 0.012 + up * (c * c * 1.7 - 0.62), c * r * (1 + up * 6) - 0.003];
    };
    const brimRows = [0, 0.35, 0.7, 1].map((t) => {
      const r = 0.074 + t * (0.105 - 0.074);
      const up = t * 0.023;
      return Array.from({ length: brimCols + 1 }, (_, i) => brimPt((i / brimCols) * TAU, r, up));
    });
    k.add(sheet(brimRows, 0.0035), (_x, _y, _z, n) => (n.y < 0 ? DARK_STEEL : shade(STEEL, 0.95)), { shine: 0.86 });

    // Rolled outer steel bead around the crescent brim.
    const rimPts = Array.from({ length: brimCols + 1 }, (_, i): Ring => ({
      at: brimPt((i / brimCols) * TAU, 0.105, 0.023),
      w: 0.0034,
    }));
    k.add(sweep(rimPts, { sides: 6, ends: ["open", "open"], side: [0, 1, 0] }), shade(STEEL, 0.84), { shine: 0.85 });

    // Brass rivets following the curved brim-bowl junction all the way around, plus side rosette studs.
    for (let i = 0; i < 18; i++) {
      const a = ((i + 0.5) / 18) * TAU;
      const [rx, ry, rz] = brimPt(a, 0.08, 0.0045);
      k.add(new SphereGeometry(0.0034, 5, 3), shade(GOLD, 1.15), { x: rx, y: ry + 0.0025, z: rz, shine: 0.85 });
    }
    both((s) => k.add(lathe([[0.011, 0], [0.009, 0.003], [0.002, 0.006]], 8, { ends: ["open", 0.001] }), GOLD, { x: s * 0.073, y: 0.024, z: -0.003, rz: -s * Math.PI / 2, shine: 0.85 }));

    // Tall sculpted 3D morion comb in bright gold tucking cleanly into the swept brim, with subtle fluted ribs and roped crest.
    const combAngles = Array.from({ length: 23 }, (_, i) => 0.14 + (i / 22) * (Math.PI - 0.28));
    const combRow = (r: number, x: number, ripple = 0): V3[] =>
      combAngles.map((a, idx) => {
        const flute = ripple ? Math.sin(idx * 1.4) * ripple : 0;
        return [x + flute, 0.03 + Math.sin(a) * r, -0.003 + Math.cos(a) * r * 1.02];
      });
    k.add(
      sheet([combRow(0.062, 0.0125), combRow(0.086, 0.0065, 0.0015), combRow(0.106, 0), combRow(0.086, -0.0065, -0.0015), combRow(0.062, -0.0125)], 0),
      (_x, y) => (y > 0.11 ? shade(GOLD, 1.15) : GOLD),
      { shine: 0.84 },
    );
    k.add(sweep(combAngles.map((a): Ring => ({
      at: [0, 0.03 + Math.sin(a) * 0.106, -0.003 + Math.cos(a) * 0.108],
      w: 0.0044,
    })), { sides: 8, ends: [0.002, 0.002], side: [1, 0, 0] }), shade(GOLD, 1.18), { shine: 0.88 });

    // Mail aventail with undulating lower edge and alternating link rows.
    const mailRings = smooth([
      { at: [0, -0.102, -0.012], w: 0.076, h: 0.064 },
      { at: [0, -0.052, -0.022], w: 0.066, h: 0.052 },
      { at: [0, 0.01, -0.012], w: 0.073, h: 0.063 },
    ], 14).map((g, i) => (i === 0 || i === 13 ? g : { ...g, w: g.w * (1 + (i % 2 ? 0.022 : -0.022)), h: g.h! * (1 + (i % 2 ? 0.022 : -0.022)) }));
    const mail = sweep(mailRings, { sides: 28, ends: ["open", "open"] });
    const mp = mail.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < 28; i++) mp.setY(i, mp.getY(i) + Math.cos((i / 28) * TAU * 8) * 0.006);
    mail.computeVertexNormals();
    k.add(mail, links(MAIL), { shine: 0.4, crisp: true });
  });
}

/** Gothic breastplate with 3-lame pauldrons, besagews, fauld lames and a folded owner-colour sash knotted at the left hip. */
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
    // Cuirass with crisp medial front & back ridges.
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
        cp.setZ(i, z + ridge * 0.012 * unit);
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

    // Two articulated waist fauld lames with brass rivets.
    for (let i = 0; i < 2; i++) {
      const y0 = low + (1 - i) * 0.014 * unit;
      const y1 = y0 + 0.018 * unit;
      const lame = sweep([over(y0, 1.17 + i * 0.025, 0.004), over(y1, 1.1 + i * 0.02, 0.003)], { sides: 24, ends: ["open", "open"], square: 2.3 });
      k.add(lame, (_x, y) => (i === 1 && y < y0 + 0.004 * unit ? DARK_STEEL : shade(STEEL, 0.92 - i * 0.04)), { shine: 0.88, crisp: true });
    }
    for (let i = 0; i < 10; i++) {
      const a = ((i + 0.5) / 10) * TAU;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      const f_ = (Math.abs(c) ** 2.3 + Math.abs(d) ** 2.3) ** (-1 / 2.3);
      k.add(shape.gem(0.0032 * unit), GOLD, { x: c * f_ * waist.w * 1.24, y: low + 0.007 * unit, z: d * f_ * waist.h * 1.28, shine: 0.8 });
    }

    // Besagew rondels and leather side straps under the arms.
    both((s) => {
      k.add(lathe([[0.018 * unit, 0], [0.016 * unit, 0.004 * unit], [0.003 * unit, 0.01 * unit]], 12, { ends: ["open", 0.002 * unit] }), (_x, y) => (y < 0.004 * unit ? DARK_STEEL : STEEL), { x: s * chest.w * 0.86, y: shoulder.y - 0.01 * unit, z: chest.h * 0.98, rx: Math.PI / 2 - 0.2, ry: s * 0.35, shine: 0.9, crisp: true });
      k.add(shape.box(0.014 * unit, 0.034 * unit, 0.026 * unit), DARK_LEATHER, { x: s * chest.w * 1.04, y: (chest.y + waist.y) * 0.52, rz: s * 0.08 });
      k.add(shape.gem(0.004 * unit), GOLD, { x: s * chest.w * 1.08, y: (chest.y + waist.y) * 0.52, shine: 0.75 });
    });

    // Folded cloth sash in the owner's colour wrapping seamlessly from the front hip over the right shoulder to the back hip.
    const sashPt = (xFrac: number, y: number, front: 1 | 0 | -1, fold: number): V3 => {
      const t = Math.min(1, Math.max(0, (y - waist.y) / (chest.y - waist.y)));
      const [w, h] = [waist.w + (chest.w - waist.w) * t, waist.h + (chest.h - waist.h) * t];
      const ridge = front > 0 ? Math.max(0, 1 - Math.abs(xFrac) / 0.55) * 0.012 * unit : front < 0 ? Math.max(0, 1 - Math.abs(xFrac) / 0.45) * 0.008 * unit : 0;
      const zCurve = front === 0 ? 0 : (1 - Math.abs(xFrac) ** 2.3) ** (1 / 2.3) * h * 1.19 + ridge + 0.007 * unit + fold;
      return [xFrac * w * 1.14, y, front * zCurve + lean * (t - 1)];
    };
    const pathPts: readonly [number, number, 1 | 0 | -1][] = [
      [0.86, waist.y + 0.008 * unit, 1],
      [0.45, waist.y + 0.025 * unit, 1],
      [0.05, (chest.y + waist.y) * 0.52, 1],
      [-0.3, chest.y + 0.005 * unit, 1],
      [-0.62, shoulder.y - 0.004 * unit, 1],
      [-0.76, shoulder.y + 0.02 * unit, 1],
      [-0.74, shoulder.y + 0.032 * unit, 0],
      [-0.76, shoulder.y + 0.02 * unit, -1],
      [-0.56, shoulder.y - 0.004 * unit, -1],
      [-0.22, chest.y + 0.005 * unit, -1],
      [0.14, (chest.y + waist.y) * 0.52, -1],
      [0.54, waist.y + 0.025 * unit, -1],
      [0.86, waist.y + 0.008 * unit, -1],
    ];
    const sashRows = [-1, -0.5, 0, 0.5, 1].map((v) =>
      pathPts.map(([xFrac, y, front]) => {
        const fold = Math.cos(v * Math.PI) * 0.003 * unit;
        return front === 0
          ? sashPt(xFrac + v * 0.08, y + 0.004 * unit, 0, 0)
          : sashPt(xFrac, y + v * 0.021 * unit, front, fold);
      }),
    );
    k.add(
      sheet(sashRows, 0.003 * unit),
      (_x, y) => shade(f.banner, 1.1 + Math.sin(y * 190) * 0.1),
      { thin: 0.35 },
    );

    // Ornate gold sash brooch/clasp on the upper chest.
    const brooch = sashPt(-0.3, chest.y + 0.005 * unit, 1, 0.006 * unit);
    k.add(lathe([[0.013 * unit, 0], [0.012 * unit, 0.004 * unit], [0.004 * unit, 0.007 * unit]], 10, { ends: ["open", 0.001 * unit] }), GOLD, { x: brooch[0], y: brooch[1], z: brooch[2], rx: Math.PI / 2, ry: -0.3, shine: 0.88 });

    // Sash knot and twin gold-fringed hanging tails at the left hip.
    const knot: V3 = [waist.w * 1.04, waist.y + 0.008 * unit, -0.014 * unit];
    k.add(new SphereGeometry(0.016 * unit, 8, 6), shade(f.banner, 1.14), { x: knot[0], y: knot[1], z: knot[2], s: [0.9, 1.1, 1.1] });
    for (const [dz, tilt] of [[-0.013, -0.45], [0.011, -0.18]] as const) {
      k.add(sheet([
        [[knot[0], knot[1], knot[2] + dz * unit], [knot[0] + 0.018 * unit, knot[1], knot[2] + (dz - 0.015) * unit]],
        [[knot[0] + 0.009 * unit, knot[1] - 0.048 * unit, knot[2] + (dz + tilt * 0.045) * unit], [knot[0] + 0.028 * unit, knot[1] - 0.045 * unit, knot[2] + (dz - 0.018 + tilt * 0.045) * unit]],
        [[knot[0] + 0.011 * unit, knot[1] - 0.095 * unit, knot[2] + (dz + tilt * 0.095) * unit], [knot[0] + 0.03 * unit, knot[1] - 0.092 * unit, knot[2] + (dz - 0.02 + tilt * 0.095) * unit]],
      ], 0), (_x, y) => (y < knot[1] - 0.078 * unit ? GOLD : shade(f.banner, 1.18)), { crisp: true, thin: 0.45 });
    }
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

/** Very long pike: steel butt-shoe, grained ash shaft with double leather grips, riveted iron langets, winged blade and large pennon. */
function buildWeapon(k: Kit, f: Fit): void {
  onShaft(k, f, (foot) => {
    const buttTop = foot + 0.036;
    // Steel butt-shoe and brass ferrule at the foot of the pike.
    k.add(sweep([
      { at: [0, foot, 0], w: 0.006 },
      { at: [0, foot + 0.024, 0], w: 0.0135 },
      { at: [0, buttTop, 0], w: 0.0145 },
    ], { sides: 10, ends: [0.001, "open"] }), DARK_STEEL, { facet: true, shine: 0.8 });
    k.add(lathe([[0.0155, buttTop - 0.004], [0.0165, buttTop + 0.003]], 10, { ends: ["open", "open"] }), GOLD, { shine: 0.75 });

    // Very long ash shaft with wood grain and cord-bound leather grips at both hand positions.
    k.add(sweep([
      { at: [0, buttTop, 0], w: 0.0135 },
      { at: [0, 0.36, 0], w: 0.0118 },
      { at: [0, 0.94, 0], w: 0.0095 },
    ], { sides: 16 }), (x, y, z) => (Math.sin(Math.atan2(z, x) * 4 + y * 10) > 0.35 ? shade(WOOD, 0.88) : WOOD));
    const grips = f.twoHands ? [0, Math.hypot(...f.shaft)] : [0];
    for (const gy of grips) {
      k.add(lathe(Array.from({ length: 9 }, (_, i) => [i % 2 ? 0.0148 : 0.013, gy - 0.036 + i * 0.009] as const), 12, { ends: ["open", "open"] }), (_x, y) => (Math.round((y - gy + 0.036) / 0.009) % 2 ? DARK_LEATHER : shade(DARK_LEATHER, 1.25)), { crisp: true });
    }

    // Iron langet sleeve and straps protecting the upper shaft below the pike head.
    k.add(lathe([[0.0145, 0.8], [0.0145, 0.812], [0.0135, 0.94]], 14, { ends: ["open", "open"] }), DARK_STEEL, { shine: 0.72 });
    k.add(lathe([[0.0145, 0.654], [0.016, 0.66], [0.0145, 0.666]], 12, { ends: ["open", "open"] }), GOLD, { shine: 0.78 });
    both((s) => {
      k.add(shape.box(0.0035, 0.16, 0.01), DARK_STEEL, { x: s * 0.012, y: 0.74, shine: 0.72 });
      for (const ry of [0.68, 0.74, 0.79]) k.add(shape.gem(0.0028), GOLD, { x: s * 0.014, y: ry, shine: 0.8 });
    });

    // Ridged socketed pike blade with brass collar and winged side lugs.
    k.group({ y: 0.93, s: 1.08 }, () => {
      k.add(lathe([[0.0155, -0.008], [0.0175, 0.006], [0.014, 0.028]], 12, { ends: ["open", "open"] }), DARK_STEEL, { shine: 0.75 });
      k.add(lathe([[0.017, 0.002], [0.0185, 0.008], [0.017, 0.014]], 10, { ends: ["open", "open"] }), GOLD, { shine: 0.8 });
      both((s) => k.add(plate([[0.011, 0], [0.03, -0.002], [0.032, 0.008], [0.013, 0.015]], 0.007), STEEL, { ry: s > 0 ? 0 : Math.PI, y: 0.01, shine: 0.85 }));
      k.add(sweep(smooth([
        { at: [0, 0.026, 0], w: 0.012, h: 0.009 },
        { at: [0, 0.056, 0], w: 0.035, h: 0.011 },
        { at: [0, 0.098, 0], w: 0.022, h: 0.008 },
        { at: [0, 0.16, 0], w: 0.0025, h: 0.0025 },
      ], 9), { sides: 8, ends: ["open", 0.002] }), (x) => (Math.abs(x) < 0.009 ? shade(STEEL, 0.9) : shade(STEEL, 1.12)), { facet: true, shine: 0.94 });
    });

    // Large billowing forked pennon in bright owner colour with gold binding rings.
    const y0 = 0.912;
    for (const py of [y0, y0 - 0.062, y0 - 0.124]) {
      k.add(lathe([[0.0135, py - 0.004], [0.0148, py], [0.0135, py + 0.004]], 10, { ends: ["open", "open"] }), GOLD, { shine: 0.78 });
    }
    const cols = 12;
    const rows = 5;
    const at = (t: number, v: number): V3 => {
      const wave = Math.sin(t * 7.2) * 0.022 * Math.min(1, t * 2.5);
      const flutter = Math.cos(t * 11 + v * 2) * 0.005 * t;
      return [0.275 * t * 0.72 + wave * 0.7 + flutter, y0 - 0.132 * v - 0.275 * t * 0.1, -0.008 - 0.275 * t * 0.68 + wave];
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
  });
}

export const limit = 12_000;

export const set: EquipmentSet = {
  ...PIKEMEN,
  head: buildHead,
  chest: buildChest,
  weapon: buildWeapon,
};

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(PIKEMEN.gait);
  soldier(k, HUMAN, PIKEMEN, banner);
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(set.gait);
  soldier(k, highMenFine(2), set, banner);
  return k.build();
};
