// Very-high-detail Paladins: heavy barded charger with high-density pleated dagged trapper,
// bevelled gold crosses with banner gems, riveted lapped neck crinet plates, sculpted steel chamfron
// with brow lozenge and flowing fluted plume, and crusader paladin in white-and-gold Gothic plate
// with keeled sugar-loaf great helm, fleur-de-lis coronet, fluted crest, 3-lame riveted pauldrons,
// articulated gauntlets, fine mail vambrace arms, spiralled tournament lance with streaming forked pennon,
// embossed heater shield, and richly pleated cloak.
import { BufferAttribute } from "three";
import { type Kit, shape } from "../../kit";
import { dome, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { hair, mix } from "../body";
import type { Finished } from "../finished";
import { HUMAN } from "../human";
import { SADDLE } from "../horse";
import { paladins as ordinary } from "../paladins";
import { CAVALRY, onHead, strapped } from "../sets";
import { both, DARK_LEATHER, type EquipmentSet, GOLD, LEATHER, type Race, shade, soldier, spike, STEEL } from "../soldier";
import { onNeck, saddle } from "../special-riding";

const WHITE = 0xf4f1e6;
const LINEN = 0xf3eedf;
const TAU = Math.PI * 2;

/** Interpolate a 2D closed polygon outline by inserting `sub` intermediate points per edge. */
function subdivideOutline(pts: readonly [number, number][], sub: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i]!;
    const [x1, y1] = pts[(i + 1) % pts.length]!;
    for (let s = 0; s < sub; s++) {
      const t = s / sub;
      out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
    }
  }
  return out;
}

/** Articulated white-and-gold plate gauntlet gripping the lance or shield. */
function gauntlet(k: Kit, at: V3, from: V3, s: number): void {
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s }, () => {
    const [c, sn] = [Math.cos(wrist), Math.sin(wrist)];
    // Articulated gauntlet cuff, dorsal knuckle guard & wrist lames.
    k.add(shape.ball(0.86, 22), WHITE, { x: c * 0.28, z: sn * 0.28, s: [1, 1.06, 1], shine: 0.85 });
    k.add(lathe([[0.64, -0.34], [0.72, -0.1], [0.78, 0.28], [0.74, 0.34]], 24, { ends: ["open", "open"] }), GOLD, { x: c * 0.48, z: sn * 0.48, rz: Math.PI / 2, ry: -wrist, shine: 0.78 });
    const finger = (y: number, a0: number, a1: number, r: number, w: number, rise = 0): void => {
      const pts = [0, 0.16, 0.33, 0.5, 0.67, 0.84, 1].map((t): Ring => {
        const e = wrist + a0 + (a1 - a0) * t;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.14) * (t > 0.2 && t < 0.8 ? 1.1 : 1) };
      });
      k.add(sweep(pts, { sides: 16, ends: ["open", w * 0.45], side: [0, 1, 0] }), WHITE, { shine: 0.82 });
    };
    [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.7, 3.9 - Math.abs(i - 1.6) * 0.15, 0.88, 0.25));
    finger(0.55, -0.4, -2.05, 0.92, 0.25, 0.15);
  });
}

const KNIGHT: Race = {
  ...HUMAN,
  cloth: { legs: 0xe6e2d6, boots: 0xe0dccf, belt: 0xc99a3a },
  gear: { steel: WHITE, darkSteel: 0xb9b4a6, mail: 0xc9c6bb, gold: 0xf0b93c, shine: 0.75 },
  fine: {
    sides: 48,
    rings: 64,
    relief: 0.032,
    sleeve: (c) => (x, y, z) => shade(c, (Math.floor(y / 0.004) + Math.floor((Math.atan2(z, x) / TAU + 1) * 38)) % 2 ? 0.88 : 1.06),
  },
  head(k, m) {
    // Minimal dark visor backing inside great helm.
    k.group({ y: m.head.y, z: m.head.z, s: m.head.r / 0.07 }, () => {
      k.add(shape.box(0.088, 0.022, 0.016), 0x221e1a, { y: 0.008, z: 0.065 });
    });
  },
  trunk(k, m, dress, mounted) {
    const { waist } = m;
    const hem = mounted ? waist.y - 0.045 : waist.y - 0.1;
    // Exposed lower faulds/skirt with sculpted lames and bevelled belt.
    const rings = smooth([
      { at: [0, hem, 0], w: waist.w * 1.24, h: waist.h * 1.24 },
      { at: [0, waist.y - 0.02, 0], w: waist.w * 1.1, h: waist.h * 1.1 },
      { at: [0, waist.y + 0.02, 0], w: waist.w * 1.02, h: waist.h * 1.02 },
    ], 16);
    k.add(sweep(rings, { sides: 48, ends: ["open", "open"], square: 2.3 }), (_x, y) => (y < hem + 0.013 ? GOLD : dress.tunic), { crisp: true });
    k.add(lathe([[1.03, -0.013], [1.08, -0.005], [1.08, 0.005], [1.03, 0.013]], 48, { square: 2.3, ends: ["open", "open"] }), dress.belt, { y: waist.y, s: [waist.w * 1.05, 1, waist.h * 1.05] });
    // Sculpted gold belt buckle at front.
    k.add(plate([[-0.016, -0.013], [0.016, -0.013], [0.016, 0.013], [-0.016, 0.013]], 0.006, 0.002), GOLD, { y: waist.y, z: waist.h * 1.12, shine: 0.82 });
  },
  hand(k, m, at, from) {
    gauntlet(k, at, from, 0.031 * m.unit);
  },
  foot(k, m, ankle, knee, dress, mounted) {
    const [x, y, z] = ankle;
    const top: V3 = [knee[0], knee[1] - 0.004, knee[2]];
    k.add(sweep(smooth([
      { at: [x, y - 0.012, z], w: 0.027 * m.leg },
      ...(mounted ? [] : [{ at: mix(ankle, top, 0.5), w: 0.033 * m.leg }]),
      { at: top, w: 0.039 * m.leg },
    ], 8), { sides: 34, ends: ["open", 0] }), dress.boots, { shine: 0.72 });
    // Sculpted winged knee poleyn plate with gold boss & side fan.
    k.add(shape.ball(0.036 * m.leg, 24), WHITE, { x: knee[0], y: knee[1], z: knee[2] + 0.02, s: [1, 1.1, 0.72], shine: 0.8 });
    k.add(shape.ball(0.014 * m.leg, 16), GOLD, { x: knee[0] + Math.sign(x) * 0.028, y: knee[1], z: knee[2] + 0.012, s: [0.85, 1, 0.85], shine: 0.75 });
    // Gothic sabaton foot with articulated instep lames + rowel gold spur.
    k.group({ x, y: y - 0.04, z, ry: Math.sign(x) * 0.22 }, () => {
      k.add(sweep(smooth([
        { at: [0, 0.022, -0.03], w: 0.022, h: 0.02 },
        { at: [0, 0.025, 0.004], w: 0.028, h: 0.025 },
        { at: [0, 0.016, 0.056], w: 0.019, h: 0.015 },
        { at: [0, 0.014, 0.072], w: 0.004, h: 0.004 },
      ], 9), { sides: 30, ends: [0.008, 0.004], square: 2.5 }), shade(dress.boots, 0.9), { shine: 0.75 });
      k.add(shape.cone(0.007, 0.024, 14), GOLD, { y: 0.022, z: -0.043, rx: -Math.PI / 2, shine: 0.75 });
      k.add(lathe([[0.007, -0.0015], [0.008, 0], [0.007, 0.0015]], 16, { ends: ["open", "open"] }), GOLD, { y: 0.022, z: -0.054, ry: Math.PI / 2, shine: 0.82 });
    });
  },
};

/** Bevelled upright cross of two chamfered bars with flared terminals and central gem. */
function cross(k: Kit, long: number, wide: number, w: number, gemColour?: number): void {
  k.add(sweep([
    { at: [0, -long * 0.5, 0], w: w * 0.65, h: 0.0045 },
    { at: [0, -long * 0.44, 0], w: w * 0.5, h: 0.004 },
    { at: [0, 0, 0], w: w * 0.5, h: 0.004 },
    { at: [0, long * 0.44, 0], w: w * 0.5, h: 0.004 },
    { at: [0, long * 0.5, 0], w: w * 0.65, h: 0.0045 },
  ], { sides: 8, ends: [0.002, 0.002], square: 2.8 }), GOLD, { shine: 0.68 });
  k.add(sweep([
    { at: [-wide * 0.5, long * 0.13, 0.0008], w: w * 0.65, h: 0.0045 },
    { at: [-wide * 0.44, long * 0.13, 0.0008], w: w * 0.5, h: 0.004 },
    { at: [0, long * 0.13, 0.0008], w: w * 0.5, h: 0.004 },
    { at: [wide * 0.44, long * 0.13, 0.0008], w: w * 0.5, h: 0.004 },
    { at: [wide * 0.5, long * 0.13, 0.0008], w: w * 0.65, h: 0.0045 },
  ], { sides: 8, ends: [0.002, 0.002], square: 2.8, side: [0, 1, 0] }), GOLD, { shine: 0.68 });
  k.add(shape.box(w * 1.45, w * 0.55, 0.008), GOLD, { y: long * 0.48, shine: 0.68 });
  k.add(shape.box(w * 1.45, w * 0.55, 0.008), GOLD, { y: -long * 0.48, shine: 0.68 });
  both((s) => k.add(shape.box(w * 0.55, w * 1.45, 0.008), GOLD, { x: s * wide * 0.48, y: long * 0.13, z: 0.0008, shine: 0.68 }));
  if (gemColour !== undefined) {
    k.add(lathe([[w * 0.72, 0], [w * 0.68, 0.004]], 18, { ends: ["open", "open"] }), shade(GOLD, 1.1), { y: long * 0.13, z: 0.003, rx: Math.PI / 2, shine: 0.8 });
    k.add(shape.ball(w * 0.62, 16), gemColour, { y: long * 0.13, z: 0.006, s: [1, 1, 0.55], shine: 0.9 });
  }
}

const SET: EquipmentSet = {
  ...CAVALRY,
  stance: { ...CAVALRY.stance, handR: [-0.52, -0.56, 0.34], handL: [0.12, -0.6, 0.66], elbowL: [1, -0.4, 0.1] },
  dress: () => ({ tunic: LINEN, sleeve: 0xc9c6bb, cuff: STEEL }),
  head(k, f) {
    onHead(k, f, () => {
      // Sculpted crusader sugar-loaf great helm: keeled visor, domed crown, gold lower rim, coronet, bevelled cross & crest.
      const n = 84;
      const helm = sweep(smooth([
        { at: [0, -0.108, 0.004], w: 0.066, h: 0.072 },
        { at: [0, -0.03, 0.006], w: 0.079, h: 0.084 },
        { at: [0, 0.048, 0], w: 0.077, h: 0.079 },
        { at: [0, 0.084, -0.002], w: 0.056, h: 0.058 },
        { at: [0, 0.1, -0.004], w: 0.024, h: 0.026 },
      ], 36), { sides: n, ends: ["open", 0.006] });
      const hp = helm.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < hp.count; i++) {
        const [x, y, z] = [hp.getX(i), hp.getY(i), hp.getZ(i)];
        if (z > 0.03 && Math.abs(x) < 0.038) {
          hp.setZ(i, z + (0.038 - Math.abs(x)) * 0.3);
        }
        if (y < -0.08) hp.setZ(i, z - 0.002);
      }
      helm.computeVertexNormals();
      k.add(helm, (_x, y) => (y < -0.095 ? GOLD : STEEL), { shine: 0.86, crisp: true });

      // Recessed dark visor sight slit + brass-rimmed ventilation breather holes on lower cheeks.
      k.add(shape.box(0.098, 0.017, 0.022), 0x26221e, { y: 0.008, z: 0.079 });
      both((s) => {
        for (const [vx, vy, vz] of [
          [0.03, -0.03, 0.079], [0.044, -0.032, 0.071], [0.057, -0.036, 0.06],
          [0.032, -0.047, 0.076], [0.046, -0.049, 0.068], [0.059, -0.053, 0.057],
          [0.034, -0.064, 0.072], [0.048, -0.066, 0.064],
        ] as const) {
          k.add(shape.ball(0.0042, 10), 0x2a2622, { x: s * vx, y: vy, z: vz });
        }
      });

      // Sculpted bevelled gold face cross hugging the keeled visor + rivets.
      k.add(sweep(smooth([
        { at: [0, -0.086, 0.086], w: 0.011, h: 0.005 },
        { at: [0, -0.015, 0.094], w: 0.009, h: 0.005 },
        { at: [0, 0.048, 0.089], w: 0.011, h: 0.005 },
      ], 10), { sides: 18, ends: [0.002, 0.002] }), GOLD, { shine: 0.82 });
      k.add(sweep(smooth([
        { at: [-0.056, 0.027, 0.074], w: 0.006, h: 0.009 },
        { at: [0, 0.027, 0.094], w: 0.006, h: 0.0075 },
        { at: [0.056, 0.027, 0.074], w: 0.006, h: 0.009 },
      ], 10), { sides: 18, ends: [0.002, 0.002], side: [0, 1, 0] }), GOLD, { shine: 0.82 });
      both((s) => k.add(shape.ball(0.0055, 12), shade(GOLD, 1.18), { x: s * 0.044, y: 0.027, z: 0.09, shine: 0.85 }));
      for (const ry of [-0.072, -0.044, 0.04]) {
        k.add(shape.ball(0.0042, 10), shade(GOLD, 1.18), { y: ry, z: ry < 0 ? 0.094 : 0.092, shine: 0.85 });
      }

      // Gold coronet crown band around the helm top with 16 sculpted fleur-de-lis points.
      k.add(lathe([[0.06, 0.072], [0.068, 0.08], [0.058, 0.09]], 64, { ends: ["open", "open"] }), GOLD, { z: -0.002, shine: 0.82 });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU;
        const [cx, cz] = [Math.cos(a) * 0.064, Math.sin(a) * 0.064 - 0.002];
        k.add(shape.cone(0.0065, 0.018, 12), shade(GOLD, 1.15), { x: cx, y: 0.09, z: cz, shine: 0.82 });
        k.add(shape.ball(0.0036, 10), shade(GOLD, 1.22), { x: cx, y: 0.099, z: cz, shine: 0.85 });
      }

      // Multi-strand fluted horsehair crest in owner's colour rising from a gold crest mount.
      k.add(lathe([[0.016, 0.088], [0.018, 0.098], [0.014, 0.105]], 32, { ends: ["open", "open"] }), GOLD, { z: 0.024, shine: 0.8 });
      const crest = sweep(smooth([
        { at: [0, 0.094, 0.028], w: 0.013, h: 0.019 },
        { at: [0, 0.148, 0.022], w: 0.023, h: 0.029 },
        { at: [0, 0.172, -0.036], w: 0.027, h: 0.035 },
        { at: [0, 0.128, -0.104], w: 0.025, h: 0.029 },
        { at: [0, 0.038, -0.14], w: 0.018, h: 0.019 },
        { at: [0, -0.034, -0.142], w: 0.003, h: 0.003 },
      ], 48), { sides: 52, ends: ["open", "open"] });
      const cp = crest.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < cp.count; i++) {
        const [x, y, z] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
        const a = Math.atan2(x, y - 0.1);
        const fl = 1 + Math.sin(a * 14) * 0.085;
        cp.setXYZ(i, x * fl, y, z);
      }
      crest.computeVertexNormals();
      k.add(crest, (x, y, z) => shade(f.banner, Math.sin(Math.atan2(x, y - 0.1) * 14 + z * 16) > 0 ? 1.12 : 0.88));
    });
  },
  chest(k, f) {
    const { m, trunk } = f;
    // Sculpted white-steel Gothic breastplate with gold lower flange & gorget collar.
    k.group({ ry: trunk }, () => {
      const low = m.waist.y + 0.012 * m.unit;
      const over = (y: number, by: number, front = 0): Ring => {
        const t = Math.min(1, (y - m.waist.y) / (m.chest.y - m.waist.y));
        return { at: [0, y, front], w: (m.waist.w + (m.chest.w - m.waist.w) * t) * by, h: (m.waist.h + (m.chest.h - m.waist.h) * t) * (by + 0.05) };
      };
      k.add(sweep(smooth([
        over(low, 1.15),
        over(low + (m.chest.y - low) * 0.38, 1.09, 0.003),
        over(m.chest.y + 0.004, 1.1, 0.006),
        { at: [0, m.shoulder.y + 0.012 * m.unit, 0.003], w: m.chest.w * 1.02, h: m.chest.h * 0.99 },
        { at: [0, m.shoulder.y + 0.034 * m.unit, 0], w: 0.062 * m.unit, h: 0.058 * m.unit },
      ], 18), { sides: 60, ends: ["open", "open"], square: 2.3 }), (_x, y) => (y > m.shoulder.y + 0.014 * m.unit ? GOLD : y < low + (m.chest.y - low) * 0.25 ? shade(STEEL, 0.88) : STEEL), { shine: 0.88, crisp: true });
    });

    // Layered 3-lame white-and-gold pauldrons with rivets and gold finials.
    both((s) => k.group({ x: s * m.shoulder.x * 1.1, y: m.shoulder.y + 0.01, rz: -s * 0.4 }, () => {
      for (const [y, r, h, rim] of [[-0.025, 0.059, 0.018, true], [-0.01, 0.055, 0.018, false]] as const) {
        k.add(sweep(smooth([{ at: [0, y, 0], w: r * 1.04 }, { at: [0, y + 0.004, 0], w: r * 1.06 }, { at: [0, y + h, 0], w: r * 0.94 }], 6), { sides: 44, ends: ["open", "open"] }), (_x, py) => (rim && py < y + 0.003 ? GOLD : STEEL), { shine: 0.86, crisp: true });
      }
      k.add(sweep(smooth([{ at: [0, 0.004, 0], w: 0.052 }, { at: [0, 0.019, 0], w: 0.044 }, { at: [0, 0.038, 0], w: 0.026 }], 8), { sides: 44, ends: ["open", 0.006] }), STEEL, { shine: 0.88 });
      k.add(shape.ball(0.008, 16), GOLD, { y: 0.046, shine: 0.82 });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU;
        k.add(shape.ball(0.0034, 10), GOLD, { x: Math.cos(a) * 0.057, y: -0.014, z: Math.sin(a) * 0.057, shine: 0.8 });
      }
    }));

    // Prominent gold chest cross with central banner jewel + shoulder clasps & draped gold chain.
    k.group({ y: m.chest.y + 0.004, z: m.chest.h * 1.22, rx: -0.12 }, () => cross(k, 0.088, 0.062, 0.017, f.banner));
    both((s) => k.add(shape.ball(0.0115, 16), GOLD, { x: s * 0.074, y: m.shoulder.y + 0.024, z: 0.022, shine: 0.82 }));
    for (let i = 0; i < 15; i++) {
      const t = i / 14;
      const x = (t - 0.5) * 0.118;
      const sag = (1 - (t * 2 - 1) ** 2) * 0.018;
      k.add(lathe([[0.0042, -0.0022], [0.0058, 0], [0.0042, 0.0022]], 18, { ends: ["open", "open"] }), GOLD, { x, y: m.shoulder.y + 0.02 - sag, z: 0.052 + (1 - Math.abs(t - 0.5) * 2) * 0.014, ry: i % 2 ? 0.5 : -0.5, shine: 0.8 });
    }

    // Very-high-detail pleated Paladin cloak (41 columns × 20 rows) in owner's colour with gold border.
    const top = m.shoulder.y + 0.022;
    const nCols = 41;
    const nRows = 20;
    const cloakRows = Array.from({ length: nRows }, (_, r) => {
      const t = r / (nRows - 1);
      return Array.from({ length: nCols }, (_, i): V3 => {
        const a = (i / (nCols - 1)) * 2 - 1;
        const w = m.chest.w * 1.12 + (0.165 - m.chest.w * 1.12) * t ** 0.8;
        const deep = (m.chest.h * 1.02 + 0.012) * (1 - 0.75 * a * a * (1 - t * 0.7));
        const pleat = Math.cos(a * Math.PI * 6) * 0.011 * t;
        const hemCut = t === 1 ? Math.max(0, Math.cos(a * Math.PI * 6)) * 0.014 : 0;
        return [a * w, top - 0.215 * t - Math.abs(a) * 0.012 * (1 - t) - hemCut, -deep - 0.135 * t ** 1.4 + pleat];
      });
    });
    k.group({ ry: f.trunk * 2.2 }, () => {
      k.soft((_x, y) => 1 - (top - y) / 0.3, () => {
        k.add(sheet(cloakRows, 0.004), (x, y) => {
          if (y < top - 0.215 * 0.91) return GOLD;
          const fold = Math.sin(x * 75) * 0.08;
          return shade(f.banner, 1 + fold);
        }, { crisp: true });
      });
    });
  },
  weapon(k: Kit, f) {
    // Spirally wound white-and-gold tournament lance with fluted vamplate, lugged spearhead & streaming forked pennon.
    k.group({ rx: 0.1, rz: 0.05 }, () => {
      const shaft = sweep(smooth([
        { at: [0, -0.2, 0], w: 0.018 },
        { at: [0, 0.02, 0], w: 0.017 },
        { at: [0, 0.06, 0], w: 0.0265 },
        { at: [0, 0.2, 0], w: 0.022 },
        { at: [0, 0.34, 0], w: 0.017 },
        { at: [0, 0.48, 0], w: 0.013 },
      ], 44), { sides: 44, ends: [0.008, "open"] });
      k.add(shaft, (x, y, z) => {
        if (y < 0.025) return DARK_LEATHER;
        const a = Math.atan2(z, x);
        const spiral = Math.sin(a * 3 + y * 28);
        return spiral > 0 ? GOLD : WHITE;
      }, { crisp: true, shine: 0.45 });

      // Fluted conical steel vamplate with gold rim & 16 rivets.
      k.add(lathe([[0.052, 0.024], [0.048, 0.032], [0.034, 0.05], [0.022, 0.082]], 48, { ends: [0, "open"] }), (_x, y) => (y < 0.032 ? GOLD : STEEL), { shine: 0.85, crisp: true });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU;
        k.add(shape.ball(0.0036, 10), GOLD, { x: Math.cos(a) * 0.048, y: 0.031, z: Math.sin(a) * 0.048, shine: 0.85 });
      }
      // Faceted steel spearhead + gold cross-lug collar.
      k.add(lathe([[0.018, 0.466], [0.02, 0.482], [0.016, 0.488]], 32, { ends: ["open", "open"] }), GOLD, { shine: 0.8 });
      k.add(shape.box(0.055, 0.009, 0.01), GOLD, { y: 0.474, shine: 0.78 });
      k.add(sweep(smooth([{ at: [0, 0.47, 0], w: 0.017 }, { at: [0, 0.51, 0], w: 0.0225 }, { at: [0, 0.618, 0], w: 0.002 }], 6), { sides: 4, ends: ["open", 0.002] }), 0xd6dde4, { facet: true, shine: 0.95 });

      // Streaming forked pennon angled across (+x and -z).
      const at = (t: number, v: number): V3 => {
        const long = 0.24;
        const high = 0.135;
        const wave = Math.sin(t * 5.6) * 0.016;
        return [long * t * 0.72 + wave * 0.7, 0.464 - high * v - long * t * 0.1, -0.008 - long * t * 0.68 + wave];
      };
      const ts = Array.from({ length: 21 }, (_, i) => i / 20);
      const pRow = (end: number, v0: number, v1: number): V3[] =>
        ts.map((t) => at(t * end, v0 + (v1 - v0) * t));
      k.add(sheet([
        pRow(1, 0, 0.13),
        pRow(0.85, 0.25, 0.31),
        pRow(0.7, 0.5, 0.5),
        pRow(0.85, 0.75, 0.69),
        pRow(1, 1, 0.87),
      ], 0.003), (_x, y, z) => (y > 0.448 || z < -0.16 ? GOLD : shade(f.banner, 1.28)));
    });
  },
  left(k, f) {
    const baseOutline: [number, number][] = [[0, -0.15], [0.032, -0.122], [0.058, -0.09], [0.086, -0.02], [0.092, 0.1], [0.045, 0.11], [0, 0.114], [-0.045, 0.11], [-0.092, 0.1], [-0.086, -0.02], [-0.058, -0.09], [-0.032, -0.122]];
    const outline = subdivideOutline(baseOutline, 3);
    strapped(k, f, 0.42, 0, () => {
      k.add(dome(outline.map(([x, y]) => [x * 1.1, y * 1.09]), 0.03, 0.013, 10), GOLD, { shine: 0.7, z: -0.004 });
      k.add(dome(outline.map(([x, y]) => [x * 0.93, y * 0.93]), 0.03, 0.008, 10), f.banner, { z: 0.006 });
      const lie = (x: number, y: number): V3 => [x, y, 0.044 - (x * x + y * y) * 1.55];
      const vPts = [0.1, 0.075, 0.05, 0.025, 0, -0.025, -0.05, -0.085, -0.12];
      const hPts = [-0.082, -0.06, -0.04, -0.02, 0, 0.02, 0.04, 0.06, 0.082];
      k.add(sheet([[-0.014, 0.1], [0, 0.1], [0.014, 0.1]].map(([x]) => vPts.map((v) => lie(x!, v))).reverse(), 0.0035), WHITE, { shine: 0.78 });
      k.add(sheet([0.011, 0.025, 0.039].map((y) => hPts.map((x) => lie(x, y))), 0.0035), WHITE, { shine: 0.78 });
      k.add(lathe([[0.02, 0], [0.017, 0.005], [0.014, 0.01], [0.004, 0.014]], 32, { ends: ["open", 0.002] }), GOLD, { y: 0.025, z: 0.043, rx: Math.PI / 2, shine: 0.85 });
      k.add(shape.ball(0.007, 14), f.banner, { y: 0.025, z: 0.055, s: [1, 1, 0.6], shine: 0.9 });
    });
  },
};

/** High-detail horse leg keeping exact joint pivots while trimming upper thigh thickness inside trapper. */
function horseLeg(k: Kit, side: 1 | -1, z: number, front: boolean, step: number): void {
  const coat = 0x9c6038;
  const socks = 0xe9dfd0;
  const top: V3 = [side * (front ? 0.054 : 0.058), front ? 0.35 : 0.36, z];
  const knee: V3 = [side * 0.066, 0.17, z + (front ? 0.012 : -0.034) + step * 0.5];
  const fetlock: V3 = [side * 0.068, 0.045, z + (front ? 0 : -0.012) + step];
  const names = front ? ([side > 0 ? "legL" : "legR", side > 0 ? "shinL" : "shinR"] as const) : ([side > 0 ? "legBL" : "legBR", side > 0 ? "shinBL" : "shinBR"] as const);

  k.part(names[0], top, () => {
    k.add(sweep(smooth([
      { at: top, w: 0.031, h: front ? 0.039 : 0.056 },
      { at: [knee[0], 0.25, (z * 1.4 + knee[2] * 0.6) / 2], w: 0.032, h: front ? 0.034 : 0.045 },
      { at: knee, w: 0.024, h: 0.025 },
    ], 16), { sides: 34, ends: ["open", 0.01] }), coat);
    k.part(names[1], knee, () => {
      k.add(sweep(smooth([
        { at: knee, w: 0.024, h: 0.025 },
        { at: [fetlock[0], 0.105, (knee[2] + fetlock[2]) / 2], w: 0.0185, h: 0.02 },
        { at: [fetlock[0], 0.062, fetlock[2] - 0.002], w: 0.022, h: 0.024 },
        { at: fetlock, w: 0.026, h: 0.029 },
      ], 22), { sides: 38, ends: ["open", "open"] }), socks);
      k.add(shape.cone(0.014, 0.032, 16), LINEN, { x: fetlock[0], y: fetlock[1] - 0.008, z: fetlock[2] - 0.018, rx: Math.PI + 0.35 });
      k.add(lathe([[0.033, 0], [0.034, 0.008], [0.029, 0.022], [0.024, 0.046]], 36, { ends: [0, "open"] }), (_x, y) => (y < 0.009 ? 0x606670 : 0x3b302a), { x: fetlock[0], z: fetlock[2] + 0.008, shine: 0.4, crisp: true });
    });
  });
}

/** High-detail pleated, dagged white-and-gold horse trapper with outward pleats and bevelled gold crosses. */
function trapper(k: Kit, banner: number): void {
  const cols = 192;
  const hem = 0.135;
  const keyRings: readonly [y: number, w: number, h: number, z: number, rag: number][] = [
    [hem, 0.148, 0.308, -0.004, 0.038],
    [hem + 0.025, 0.144, 0.302, -0.004, 0.019],
    [hem + 0.052, 0.14, 0.296, -0.006, 0],
    [0.24, 0.134, 0.285, -0.008, 0],
    [0.33, 0.128, 0.272, -0.01, 0],
    [0.42, 0.123, 0.266, -0.022, 0],
    [0.466, 0.09, 0.236, -0.035, 0],
    [0.486, 0.045, 0.19, -0.045, 0],
  ];
  // Interpolate intermediate rings between keyRings for smooth vertical drapery.
  const rings: [y: number, w: number, h: number, z: number, rag: number][] = [];
  for (let kIdx = 0; kIdx < keyRings.length - 1; kIdx++) {
    const a = keyRings[kIdx]!;
    const b = keyRings[kIdx + 1]!;
    const steps = 4;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      rings.push([
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
        a[3] + (b[3] - a[3]) * t,
        a[4] + (b[4] - a[4]) * t,
      ]);
    }
  }
  rings.push([...keyRings[keyRings.length - 1]!]);

  const sweepRings = rings.map(([y, w, h, z]) => ({ at: [0, y, z] as V3, w, h }));
  const g = sweep(sweepRings, { sides: cols, ends: ["open", 0.001], square: 2.7, turn: Math.PI / cols });
  const gp = g.getAttribute("position") as BufferAttribute;
  for (let j = 0; j < rings.length; j++) {
    const [y, , , z, rag] = rings[j]!;
    const dropFactor = Math.max(0, (0.44 - y) / (0.44 - hem));
    for (let i = 0; i < cols; i++) {
      const idx = j * cols + i;
      const a = ((i + 0.5) / cols) * TAU;
      const pleat = 1 + (Math.cos(a * 16) + 1) * 0.018 * dropFactor;
      const px = gp.getX(idx) * pleat;
      const pz = z + (gp.getZ(idx) - z) * pleat;
      const tongue = rag > 0 ? Math.max(0, Math.cos(a * 10)) * rag : 0;
      gp.setXYZ(idx, px, y + tongue, pz);
    }
  }
  g.computeVertexNormals();
  k.add(g, (x, y, z) => {
    const a = Math.atan2(x, z + 0.006);
    const fold = Math.cos(a * 16) * 0.055;
    if (y < hem + 0.052) return GOLD;
    return shade(LINEN, 1 + fold);
  }, { crisp: true });

  // Crupper caparison over the quarters.
  k.add(sweep(smooth([
    { at: [0, 0.374, -0.255], w: 0.06, h: 0.062 },
    { at: [0, 0.374, -0.2], w: 0.112, h: 0.108 },
    { at: [0, 0.37, -0.07], w: 0.112, h: 0.106 },
  ], 24), { sides: 44, ends: [0.012, "open"] }), LINEN);

  // Raised bevelled gold crosses with banner gems on flanks and chest.
  both((s) => k.group({ x: s * 0.132, y: 0.315, z: -0.135, ry: s * Math.PI * 0.5 }, () => cross(k, 0.142, 0.102, 0.026, banner)));
  k.group({ y: 0.33, z: 0.285, rx: -0.07 }, () => cross(k, 0.11, 0.08, 0.022, banner));
}

function buildHorse(k: Kit, banner: number): void {
  const coat = 0x9c6038;
  // Compact inner horse belly/core hidden under trapper.
  k.add(sweep([
    { at: [0, 0.34, -0.2], w: 0.048, h: 0.048 },
    { at: [0, 0.34, 0], w: 0.082, h: 0.076 },
    { at: [0, 0.35, 0.16], w: 0.068, h: 0.072 },
  ], { sides: 10, ends: [0.015, 0.02] }), shade(coat, 0.86));

  horseLeg(k, 1, 0.135, true, 0.028);
  horseLeg(k, -1, 0.135, true, -0.02);
  horseLeg(k, 1, -0.165, false, -0.03);
  horseLeg(k, -1, -0.165, false, 0.016);

  k.part("neck", [0, 0.4, 0.16], () => {
    k.soft((_x, y) => (y - 0.36) / 0.12, () => {
      k.add(sweep(smooth([
        { at: [0, 0.385, 0.145], w: 0.072, h: 0.095 },
        { at: [0, 0.48, 0.205], w: 0.052, h: 0.074 },
        { at: [0, 0.57, 0.25], w: 0.042, h: 0.056 },
        { at: [0, 0.635, 0.285], w: 0.039, h: 0.047 },
      ], 24), { sides: 36, ends: ["open", "open"] }), coat);
    });
    k.part("head", [0, 0.655, 0.285], () => {
      k.group({ y: 0.655, z: 0.29, rx: 0.72 }, () => {
        k.add(sweep(smooth([
          { at: [0, 0.018, -0.035], w: 0.034, h: 0.04 },
          { at: [0, 0.008, 0.02], w: 0.045, h: 0.052 },
          { at: [0, 0.008, 0.085], w: 0.032, h: 0.036 },
          { at: [0, 0.002, 0.142], w: 0.03, h: 0.032 },
        ], 28), { sides: 44, ends: ["open", 0.016] }), (_x, _y, z) => (z > 0.13 ? shade(coat, 0.62) : coat));
        k.add(lathe([[1, -0.007], [1, 0.007]], 40, { ends: ["open", "open"] }), DARK_LEATHER, { z: 0.09, y: 0.007, rx: Math.PI / 2, s: [0.0345, 1, 0.0385] });
        both((s) => {
          k.add(shape.ball(0.013, 20), 0x1c1412, { x: s * 0.041, y: 0.024, z: 0.028, s: [0.55, 1, 1.2] });
          k.add(shape.ball(0.005, 12), 0xffffff, { x: s * 0.044, y: 0.028, z: 0.032 });
          k.add(spike(0.018, 0.056, 20), coat, { x: s * 0.024, y: 0.076, z: -0.026, rx: -0.55, rz: -s * 0.22, s: [1, 1, 0.6] });
          k.add(lathe([[0.008, -0.002], [0.011, 0], [0.008, 0.002]], 28, { ends: ["open", "open"] }), GOLD, { x: s * 0.034, y: -0.002, z: 0.118, ry: Math.PI / 2, shine: 0.8 });
        });
        // Gleaming white-steel chamfron with thin gold rim, brow lozenge & dense mesh.
        const row = (z: number, w: number, y: number): V3[] =>
          [-1.1, -0.85, -0.6, -0.3, 0, 0.3, 0.6, 0.85, 1.1].map((a): V3 => {
            const ay = Math.abs(a) > 0.6 ? -0.006 - (Math.abs(a) - 0.6) * 0.078 : Math.abs(a) === 0 ? 0.003 : -0.006 * (Math.abs(a) / 0.6);
            return [a * w, y + ay, z];
          });
        const chamZ: [number, number, number][] = [
          [-0.03, 0.036, 0.068], [-0.004, 0.043, 0.07], [0.022, 0.05, 0.072],
          [0.042, 0.046, 0.068], [0.062, 0.042, 0.063], [0.081, 0.038, 0.058],
          [0.1, 0.034, 0.054], [0.122, 0.03, 0.048], [0.145, 0.026, 0.042],
        ];
        k.add(sheet(chamZ.map(([z, w, y]) => row(z, w, y)).reverse(), 0.004), (x, y, z) => (z > 0.135 || Math.abs(x) > 0.046 || y < 0.015 ? GOLD : WHITE), { shine: 0.8, facet: true });
        k.add(plate([[0, -0.036], [0.014, 0], [0, 0.036], [-0.014, 0]], 0.012, 0.002), GOLD, { y: 0.074, z: 0.03, rx: -1.45, shine: 0.78 });
        k.add(shape.ball(0.008, 16), banner, { y: 0.079, z: 0.03, s: [0.8, 0.5, 1.1], shine: 0.9 });

        // Flowing fluted owner-colour plume in gold socket.
        k.add(lathe([[0.013, 0], [0.016, 0.012], [0.012, 0.022]], 32, { ends: ["open", "open"] }), GOLD, { y: 0.068, z: -0.022, rx: -0.25, shine: 0.82 });
        k.add(sweep(smooth([
          { at: [0, 0.076, -0.022], w: 0.01, h: 0.01 },
          { at: [0, 0.125, -0.034], w: 0.022, h: 0.024 },
          { at: [0, 0.168, -0.072], w: 0.021, h: 0.024 },
          { at: [0, 0.16, -0.124], w: 0.003, h: 0.003 },
        ], 32), { sides: 32, ends: ["open", 0.002] }), (x, y) => shade(banner, Math.sin(x * 110 + y * 60) > 0 ? 1.12 : 0.88));

        // 5 lapped riveted neck crinet plates with gold border trim.
        onNeck(k, () => {
          for (const [i, [y, z, w, h]] of ([[0.424, 0.172, 0.08, 0.108], [0.474, 0.201, 0.069, 0.094], [0.522, 0.228, 0.06, 0.082], [0.568, 0.252, 0.054, 0.072], [0.608, 0.27, 0.048, 0.062]] as const).entries()) {
            k.add(sweep(smooth([
              { at: [0, y - 0.028, z - 0.016], w, h },
              { at: [0, y + 0.028, z + 0.016], w: w * 0.86, h: h * 0.86 },
            ], 4), { sides: 48, ends: ["open", "open"] }), (_x, py) => (py < y - 0.018 ? GOLD : i % 2 ? shade(WHITE, 0.94) : WHITE), { shine: 0.76, crisp: true });
            k.add(shape.ball(0.0055, 12), GOLD, { y: y + 0.01, z: z + h * 0.92, shine: 0.8 });
            both((s) => k.add(shape.ball(0.0042, 10), GOLD, { x: s * w * 0.88, y, z, shine: 0.8 }));
          }
        });
      });
    });
  });

  // Rich combed flowing horsehair tail with gold dock band.
  k.part("tail", [0, 0.42, -0.24], () =>
    k.soft((_x, y) => (0.44 - y) / 0.1, () => {
      k.add(lathe([[0.022, 0.405], [0.024, 0.425]], 32, { ends: ["open", "open"] }), GOLD, { z: -0.24, rx: 0.4, shine: 0.8 });
      hair(k, smooth([
        { at: [0, 0.43, -0.222], w: 0.016 },
        { at: [0, 0.41, -0.276], w: 0.032 },
        { at: [0, 0.31, -0.312], w: 0.045, h: 0.038 },
        { at: [0, 0.2, -0.305], w: 0.032, h: 0.028 },
        { at: [0, 0.125, -0.302], w: 0.004 },
      ], 16), LINEN, 44, ["open", 0.04], 0.18);
    }),
  );

  trapper(k, banner);
  saddle(k, 0.482, -0.01, DARK_LEATHER, 1.05);
  k.add(shape.box(0.112, 0.052, 0.017), GOLD, { y: 0.507, z: -0.1, rx: -0.15, shine: 0.65 });
  both((s) => {
    k.add(shape.box(0.012, 0.15, 0.006), LEATHER, { x: s * 0.115, y: 0.41, z: -0.01, rz: s * 0.16 });
    k.add(lathe([[0.018, -0.003], [0.018, 0.003]], 32, { ends: ["open", "open"] }), GOLD, { x: s * 0.132, y: 0.33, z: -0.01, ry: Math.PI / 2, shine: 0.75 });
  });
}

export const paladins: Finished = {
  gait: ordinary.gait,
  build(k, banner) {
    buildHorse(k, banner);
    soldier(k, KNIGHT, SET, banner, { ...SADDLE, y: 0.492, spread: 0.142 });
  },
};
