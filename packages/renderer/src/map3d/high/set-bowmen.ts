// High-detail bowmen equipment set (docs/art/high-detail.md): folded pointed hood with piped capelet and throat
// clasp, stitched leather baldric with brass buckle and shoulder pad, tooled quiver with multi-vaned arrows, laminated
// recurve bow with horn nocks and leather riser, barbed broadhead arrow, and strapped archer's forearm bracer.
import { type BufferGeometry, SphereGeometry } from "three";
import { Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { HUMAN } from "../figures/human";
import { highMenFine } from "../figures/human-fine";
import { onHead, BOWMEN } from "../figures/sets";
import { both, CREAM, DARK_LEATHER, DARK_STEEL, type EquipmentSet, type Fit, GOLD, LEATHER, shade, soldier, STEEL, WOOD } from "../figures/soldier";
import { dome, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";

const TAU = Math.PI * 2;
const FLETCH_RED = 0xc8402f;
const HORN = 0xe8dfc8;
const STRING = 0xf4eedd;
const BRASS = shade(GOLD, 0.92);

export const limit = 12000;

/** Presses radial cloth folds into a sweep: `n` folds of `deep(y)` depth. */
function folds(g: BufferGeometry, n: number, deep: (y: number) => number): BufferGeometry {
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(z, x);
    const f = 1 + deep(y) * (Math.cos(a * n + Math.sin(a * 2) * 0.6) - 0.3);
    p.setXYZ(i, x * f, y, z * f);
  }
  g.computeVertexNormals();
  return g;
}

/** Smoothly sculpted leather baldric from right shoulder to left hip, wrapping around the back to the quiver. */
function richBaldric(k: Kit, { m, trunk }: Fit): void {
  const { chest, waist, shoulder, unit, lean = 0 } = m;
  const torsoAt = (xFrac: number, y: number, out: number): V3 => {
    const t = Math.min(1, Math.max(0, (y - waist.y) / (chest.y - waist.y)));
    const [w, h] = [waist.w + (chest.w - waist.w) * t, waist.h + (chest.h - waist.h) * t];
    const zSign = xFrac > 1 ? -1 : 1;
    const xN = xFrac > 1 ? 2 - xFrac : xFrac;
    const zBase = (1 - Math.min(1, Math.abs(xN)) ** 2.3) ** (1 / 2.3) * h * 1.12;
    return [xN * w * 1.05, y, zSign * (zBase + out) + lean * (t - 1)];
  };
  // Front strap from right shoulder (-x) across chest to left hip (+x), plus back strap up to quiver.
  const frontPts: V3[] = [
    [-chest.w * 0.72, shoulder.y + 0.02 * unit, lean * 0.2 - chest.h * 0.2],
    [-chest.w * 0.74, shoulder.y + 0.014 * unit, chest.h * 0.68],
    ...([-0.55, -0.25, 0.05, 0.35, 0.62, 0.86] as const).map((x, i): V3 => {
      const y = shoulder.y - 0.005 * unit + ((waist.y + 0.006 * unit - shoulder.y) * (i + 0.5)) / 5.5;
      return torsoAt(x, y, 0.004 * unit);
    }),
    [waist.w * 1.04, waist.y + 0.004 * unit, 0],
    [waist.w * 0.86, waist.y + 0.016 * unit, -waist.h * 1.04],
    [chest.w * 0.35, chest.y - 0.012 * unit, -chest.h * 1.08],
    [-chest.w * 0.28, chest.y + 0.015 * unit, -chest.h * 1.08],
    [-chest.w * 0.68, shoulder.y + 0.018 * unit, -chest.h * 0.72],
  ];
  const strapRings = smooth(frontPts.map((at) => ({ at, w: 0.0145 * unit, h: 0.0042 * unit })), 28);
  const strapPaint: Paint = (x, y) => {
    const edge = Math.abs(Math.sin(x * 160 + y * 140));
    return edge > 0.92 ? DARK_LEATHER : LEATHER;
  };
  k.group({ ry: trunk }, () => {
    k.add(sweep(strapRings, { sides: 8, ends: ["open", "open"], side: [0, 0, 1] }), strapPaint);
    // Reinforced stitched shoulder pad under the strap on the right shoulder.
    k.group({ x: -chest.w * 0.78, y: shoulder.y + 0.016 * unit, z: lean * 0.15, rz: 0.28 }, () => {
      k.add(sweep([
        { at: [0, -0.008 * unit, -0.036 * unit], w: 0.022 * unit, h: 0.005 * unit },
        { at: [0, 0.008 * unit, 0], w: 0.026 * unit, h: 0.006 * unit },
        { at: [0, -0.006 * unit, 0.036 * unit], w: 0.022 * unit, h: 0.005 * unit },
      ], { sides: 8, ends: [0.003 * unit, 0.003 * unit], side: [1, 0, 0] }), DARK_LEATHER);
      for (const zOff of [-0.022, 0, 0.022]) {
        k.add(new SphereGeometry(0.0036 * unit, 6, 4), BRASS, { y: 0.008 * unit, z: zOff * unit, shine: 0.75 });
      }
    });
    // Brass buckle and studs on the chest portion of the baldric.
    const buckleAt = torsoAt(0.05, (chest.y + waist.y) * 0.54, 0.007 * unit);
    k.group({ x: buckleAt[0], y: buckleAt[1], z: buckleAt[2], rz: -0.68, s: unit }, () => {
      for (const [w, h, x, y] of [[0.032, 0.005, 0, 0.014], [0.032, 0.005, 0, -0.014], [0.005, 0.028, 0.014, 0], [0.005, 0.028, -0.014, 0], [0.015, 0.0035, 0.004, 0]] as const) {
        k.add(shape.box(w, h, 0.006), BRASS, { x, y, shine: 0.8 });
      }
    });
    for (const xf of [-0.42, -0.18, 0.28, 0.52]) {
      const i = (xf + 0.55) / 0.285;
      const y = shoulder.y - 0.005 * unit + ((waist.y + 0.006 * unit - shoulder.y) * (i + 0.5)) / 5.5;
      const stud = torsoAt(xf, y, 0.0065 * unit);
      k.add(new SphereGeometry(0.0032 * unit, 5, 4), BRASS, { x: stud[0], y: stud[1], z: stud[2], shine: 0.75 });
    }
    // Left-hip brass ring joining the baldric.
    k.add(new SphereGeometry(0.008 * unit, 8, 6), BRASS, { x: waist.w * 1.07, y: waist.y + 0.004 * unit, z: 0, s: [0.6, 1, 1], shine: 0.8 });
  });
}

/** Sculpted feather-vaned arrow inside the quiver. */
function quiverArrow(k: Kit, x: number, y: number, z: number, rx: number, rz: number, vaneColour: number): void {
  k.group({ x, y, z, rx, rz }, () => {
    // Tapered wooden shaft and notched horn nock.
    k.add(sweep([{ at: [0, 0, 0], w: 0.0034 }, { at: [0, 0.072, 0], w: 0.0031 }], { sides: 8, ends: ["open", "open"] }), WOOD);
    k.add(lathe([[0.0042, 0.07], [0.0044, 0.078], [0.0028, 0.083]], 8, { ends: ["open", 0.001] }), HORN);
    // Silk whipping thread collars fore and aft of the fletching.
    k.add(lathe([[0.0041, 0.018], [0.0041, 0.024]], 8, { ends: ["open", "open"] }), DARK_LEATHER);
    k.add(lathe([[0.0041, 0.064], [0.0041, 0.069]], 8, { ends: ["open", "open"] }), DARK_LEATHER);
    // Three angled feather vanes around the shaft.
    for (let i = 0; i < 3; i++) {
      k.group({ ry: (i / 3) * TAU }, () => {
        k.add(sheet([
          [[0.0028, 0.022, 0], [0.013, 0.027, 0.002]],
          [[0.0028, 0.044, 0], [0.014, 0.048, 0.003]],
          [[0.0028, 0.064, 0], [0.009, 0.066, 0.002]],
          [[0.0028, 0.069, 0], [0.0035, 0.07, 0]],
        ], 0.002), (px) => (px > 0.01 ? shade(vaneColour, 1.12) : vaneColour));
      });
    }
  });
}

export const set: EquipmentSet = {
  gait: BOWMEN.gait,
  stance: BOWMEN.stance,
  dress: BOWMEN.dress,
  covers: "hair",

  head(k, f) {
    onHead(k, f, () => {
      const cloth = shade(f.banner, 0.84);
      const bright = shade(f.banner, 1.14);
      const darkFold = shade(f.banner, 0.68);
      // Dark interior lining so looking under the hood brow/cowl never reveals gaps.
      k.add(sweep(smooth([
        { at: [0, -0.04, -0.016], w: 0.068, h: 0.055 },
        { at: [0, 0.024, -0.01], w: 0.071, h: 0.065 },
        { at: [0, 0.064, -0.01], w: 0.052, h: 0.056 },
      ], 4), { sides: 10, ends: ["open", 0.01] }), darkFold);

      // Main pointed hood with smooth cloth folds and long drooping tail.
      const hoodProfile = smooth([
        { at: [0, -0.065, -0.022], w: 0.075, h: 0.062 },
        { at: [0, -0.018, -0.016], w: 0.078, h: 0.068 },
        { at: [0, 0.028, -0.01], w: 0.08, h: 0.075 },
        { at: [0, 0.066, -0.008], w: 0.066, h: 0.071 },
        { at: [0, 0.095, -0.02], w: 0.044, h: 0.052 },
        { at: [0, 0.11, -0.046], w: 0.024, h: 0.032 },
        { at: [0, 0.11, -0.088], w: 0.008, h: 0.01 },
      ], 16);
      const hoodGeo = folds(sweep(hoodProfile, { sides: 24, ends: ["open", 0.008] }), 8, (y) => (y < 0.04 ? 0.02 : 0.04));
      k.add(hoodGeo, (x, y, z) => (Math.abs(x) < 0.007 && y > 0.055 && z < 0.015 ? shade(cloth, 0.92) : cloth));

      // Subtle flush stitched seam piping along the back/top of the hood tail (not protruding over forehead).
      k.add(sweep(smooth([
        { at: [0, 0.078, 0.014], w: 0.0028, h: 0.0026 },
        { at: [0, 0.099, -0.018], w: 0.003, h: 0.0028 },
        { at: [0, 0.111, -0.046], w: 0.0028, h: 0.0026 },
        { at: [0, 0.11, -0.086], w: 0.0022, h: 0.0022 },
      ], 10), { sides: 6, ends: [0.002, 0.002] }), bright);

      // Smoothly contoured rolled cowl rim framing the face cleanly above the brows and down along the cheeks.
      const rimAngles = Array.from({ length: 13 }, (_, i) => -2.55 + (i / 12) * 5.1);
      const rimPts: Ring[] = smooth(rimAngles.map((a) => {
        const c = Math.cos(a);
        const s = Math.sin(a);
        return {
          at: [s * 0.067, 0.008 + c * 0.066, 0.05 - s * s * 0.02 + c * 0.014] as V3,
          w: 0.0095,
          h: 0.0088,
        };
      }), 22);
      k.add(sweep(rimPts, { sides: 10, ends: [0.004, 0.004], side: [0, 0, 1] }), (_x, y, z) => (z > 0.05 && y > 0.02 ? bright : shade(bright, 0.94)));

      // Draped shoulder capelet with pleated folds and stitched piped hem matching the owner's colour.
      const capeProfile = smooth([
        { at: [0, -0.122, -0.008], w: 0.104, h: 0.084 },
        { at: [0, -0.112, -0.011], w: 0.095, h: 0.077 },
        { at: [0, -0.09, -0.016], w: 0.078, h: 0.066 },
        { at: [0, -0.056, -0.02], w: 0.073, h: 0.06 },
        { at: [0, -0.018, -0.02], w: 0.072, h: 0.058 },
      ], 11);
      const capeGeo = folds(sweep(capeProfile, { sides: 26, ends: ["open", "open"], square: 2.2 }), 9, (y) => 0.06 * Math.min(1, Math.max(0, (-0.03 - y) / 0.09)));
      k.add(capeGeo, (_x, y) => (y < -0.118 ? GOLD : y < -0.102 ? bright : cloth), { crisp: true, shine: 0.1 });

      // Throat leather tie and brass brooch clasp securing the hood cowl beneath the chin.
      k.group({ y: -0.086, z: 0.044 }, () => {
        k.add(lathe([[0.011, -0.003], [0.013, 0], [0.011, 0.003]], 12), BRASS, { rx: Math.PI / 2, shine: 0.8 });
        k.add(shape.gem(0.0045), shade(f.banner, 1.3), { z: 0.003, shine: 0.8 });
        both((s) => k.add(sweep([
          { at: [s * 0.006, 0, 0.001], w: 0.0024 },
          { at: [s * 0.012, -0.018, 0.006], w: 0.0022 },
          { at: [s * 0.015, -0.034, 0.01], w: 0.0018 },
        ], { sides: 5, ends: ["open", 0.001] }), DARK_LEATHER));
      });
    });
  },

  chest(k, f) {
    const { m } = f;
    richBaldric(k, f);

    // Tooled leather quiver on the back, anchored to the chest with a lower cross-strap.
    k.group({ x: -m.chest.w * 0.3, y: m.chest.y + 0.01, z: -m.chest.h - 0.03, rz: 0.42, rx: -0.08, s: m.unit }, () => {
      const quiverBody = smooth([
        { at: [0, -0.104, 0], w: 0.022, h: 0.019 },
        { at: [0, -0.072, 0], w: 0.029, h: 0.025 },
        { at: [0, -0.02, 0], w: 0.034, h: 0.029 },
        { at: [0, 0.04, 0], w: 0.037, h: 0.032 },
        { at: [0, 0.074, 0], w: 0.039, h: 0.034 },
      ], 10);
      k.add(sweep(quiverBody, { sides: 18, ends: [0.004, "open"] }), (_x, y, z) => {
        if (y < -0.086) return DARK_STEEL;
        if (Math.abs(y + 0.035) < 0.008 || Math.abs(y - 0.025) < 0.008) return DARK_LEATHER;
        return z < -0.022 ? shade(LEATHER, 0.88) : LEATHER;
      }, { crisp: true });
      // Inner shadow of quiver mouth.
      k.add(lathe([[0.031, 0.068], [0.031, 0.073]], 14, { ends: ["open", 0] }), 0x261a12);
      // Rolled reinforced leather mouth cuff with brass studs and hanging side tassel/lacing.
      k.add(lathe([[0.037, 0.055], [0.044, 0.062], [0.044, 0.075], [0.035, 0.078]], 18, { ends: ["open", "open"] }), DARK_LEATHER);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        k.add(new SphereGeometry(0.0032, 5, 4), BRASS, { x: Math.cos(a) * 0.044, y: 0.068, z: Math.sin(a) * 0.039, shine: 0.8 });
      }
      // Leather strap loops clamping the quiver to the baldric, plus brass chape tip.
      for (const yBand of [-0.035, 0.025]) {
        k.add(lathe([[0.034, yBand - 0.006], [0.038, yBand], [0.034, yBand + 0.006]], 16, { ends: ["open", "open"] }), DARK_LEATHER);
        k.add(new SphereGeometry(0.0042, 6, 4), BRASS, { x: 0, y: yBand, z: -0.035, shine: 0.8 });
      }
      k.add(lathe([[0.024, -0.088], [0.018, -0.105], [0.005, -0.114]], 12, { ends: ["open", 0.002] }), DARK_STEEL, { shine: 0.7 });

      // 7 multi-vaned arrows bristling from the quiver.
      const arrows: readonly [x: number, z: number, h: number, rx: number, rz: number, c: number][] = [
        [-0.018, 0.008, 0.074, 0.06, 0.08, FLETCH_RED],
        [0.015, 0.011, 0.068, -0.05, -0.07, CREAM],
        [0.003, -0.015, 0.082, -0.08, 0.02, FLETCH_RED],
        [-0.008, -0.005, 0.078, 0.02, 0.04, CREAM],
        [0.018, -0.006, 0.064, -0.03, -0.09, FLETCH_RED],
        [-0.012, 0.018, 0.062, 0.09, 0.05, CREAM],
        [0.006, 0.016, 0.072, 0.07, -0.03, shade(f.banner, 1.25)],
      ];
      for (const [ax, az, ay, rx, rz, vc] of arrows) quiverArrow(k, ax, ay, az, rx, rz, vc);
    });
  },

  left(k, f) {
    // 1) Strapped archer's leather bracer (armguard) along the left forearm (`f.foreL`).
    const [fx, fy, fz] = f.foreL;
    const thick = (0.03 * f.m.arm) / f.m.unit;
    const ry = Math.atan2(-fz, fx);
    const along = Math.hypot(fx, fz) || 1;
    const atFore = (t: number, off: number): { x: number; y: number; z: number; ry: number } => ({
      x: fx * t + Math.sin(ry) * off,
      y: fy * t,
      z: fz * t + Math.cos(ry) * off,
      ry,
    });
    const guardPitch = Math.atan2(fy, along);
    // Two buckled leather straps wrapping around the forearm.
    for (const t of [0.24, 0.62]) {
      k.group(atFore(t, 0), () => {
        k.add(sweep(Array.from({ length: 13 }, (_, i) => {
          const a = (i / 12) * TAU;
          return { at: [0, Math.sin(a) * thick * 1.15, Math.cos(a) * thick * 1.15] as V3, w: 0.0075, h: 0.0028 };
        }), { sides: 4, ends: ["open", "open"], side: [1, 0, 0] }), DARK_LEATHER, { rz: guardPitch });
        k.add(shape.box(0.01, 0.012, 0.005), BRASS, { y: thick * 1.18, z: 0.004, rz: guardPitch, shine: 0.75 });
      });
    }
    // Curved stitched leather armguard shield on the bowstring-facing side of the forearm.
    k.group({ ...atFore(0.43, thick * 0.92), ry: ry - 0.1 }, () => {
      const outline: [number, number][] = [
        [0, -0.044], [0.024, -0.034], [0.028, 0], [0.024, 0.034], [0, 0.044],
        [-0.024, 0.034], [-0.028, 0], [-0.024, -0.034],
      ];
      k.add(dome(outline, 0.012, 0.005, 2), (x, y) => (Math.abs(x) > 0.018 || Math.abs(y) > 0.032 ? DARK_LEATHER : LEATHER), { rx: guardPitch * 0.4, crisp: true });
      for (const [rx, r_y] of [[-0.016, -0.022], [0.016, -0.022], [-0.016, 0.022], [0.016, 0.022]] as const) {
        k.add(new SphereGeometry(0.0028, 5, 4), BRASS, { x: rx, y: r_y, z: 0.011, shine: 0.8 });
      }
    });

    // 2) Laminated recurve bow, horn nocks, leather riser, string and barbed broadhead arrow.
    // Keep exact pivots `[0, 0, nock]` (`nock = -0.118`) and `tip = 0.215` to match BOWMEN joints!
    const [tip, back, nock] = [0.215, -0.075, -0.118];
    k.group({ rz: 0.14 }, () => {
      const limbAt = (t: number): V3 => {
        // Smooth C-curve with gentle tip sweep meeting `back` cleanly at `|t| = 1` without a sharp kink.
        const a = Math.abs(t);
        const z = 0.012 - 0.102 * a * a + 0.015 * a ** 4;
        return [0, t * tip, z];
      };
      const ts = Array.from({ length: 23 }, (_, i) => -1 + (i / 22) * 2);
      const bowRings: Ring[] = ts.map((t) => {
        const a = Math.abs(t);
        const swell = Math.max(0, 1 - a * 4.2) * 0.003;
        return { at: limbAt(t), w: 0.0145 - a * 0.0075 + swell, h: 0.0115 - a * 0.0055 + swell };
      });
      // Two-tone laminated wood: pale sapwood belly facing string (-z), rich heartwood back (+z).
      k.add(sweep(bowRings, { sides: 10, ends: ["open", "open"], square: 2.6 }), (_x, y, z) => {
        if (Math.abs(y) > tip * 0.91) return HORN;
        const a = Math.abs(y) / tip;
        return z < 0.004 - 0.102 * a * a + 0.015 * a ** 4 ? shade(WOOD, 1.24) : WOOD;
      });
      // Horn tip caps and string nocks at both ends.
      both((s) => {
        const pTip = limbAt(s);
        const pBase = limbAt(s * 0.9);
        k.add(sweep([
          { at: pBase, w: 0.0085, h: 0.0075 },
          { at: pTip, w: 0.0068, h: 0.006 },
          { at: [0, s * (tip + 0.014), back + 0.006], w: 0.002, h: 0.002 },
        ], { sides: 8, ends: ["open", 0.002] }), HORN, { shine: 0.25 });
        // Sinew binding rings near the horn tips and riser fades.
        for (const frac of [0.22, 0.89]) {
          const pWrap = limbAt(s * frac);
          k.add(lathe([[0.011, -0.004], [0.011, 0.004]], 8, { ends: ["open", "open"] }), DARK_LEATHER, { y: pWrap[1], z: pWrap[2] });
        }
      });
      // Contoured stitched leather riser grip with brass collars and arrow rest.
      k.add(lathe(Array.from({ length: 11 }, (_, i) => [0.0175 + (i % 2 ? 0.0018 : -0.0005), -0.036 + i * 0.0072] as const), 12), (_x, y) => (Math.round((y + 0.036) / 0.0072) % 2 ? DARK_LEATHER : shade(LEATHER, 0.9)), { z: 0.012 });
      both((s) => k.add(lathe([[0.0185, -0.003], [0.0185, 0.003]], 12, { ends: ["open", "open"] }), BRASS, { y: s * 0.038, z: 0.012, shine: 0.8 }));
      k.add(shape.box(0.01, 0.006, 0.016), HORN, { x: 0.012, y: 0.004, z: 0.012 });

      // Bowstring (soft joint) and nocked arrow.
      k.part("string", [0, 0, nock], () => {
        k.soft((_x, y) => 1 - Math.abs(y) / tip, () => {
          both((s) => {
            const pts = smooth([
              { at: [0, 0, nock], w: 0.0028 },
              { at: [0, s * tip * 0.35, nock + (back - nock) * 0.35], w: 0.0025 },
              { at: [0, s * tip, back], w: 0.0024 },
            ], 6);
            k.add(sweep(pts, { sides: 5, ends: ["open", "open"] }), (_x, y) => (Math.abs(y) < 0.025 ? DARK_LEATHER : STRING));
          });
        });
        k.part("arrow", [0, 0, nock], () => {
          // Shaft, nock, socketed steel broadhead, and 3-vane feather fletching.
          k.add(sweep([{ at: [0, 0, nock], w: 0.0055 }, { at: [0, 0.004, 0.095], w: 0.0055 }], { sides: 8, ends: ["open", "open"] }), CREAM);
          k.add(lathe([[0.007, 0], [0.007, 0.012]], 8, { ends: [0.002, "open"] }), HORN, { z: nock - 0.004, rx: Math.PI / 2 });
          // Broadhead socket + bevelled steel leaf blade with rear barbs.
          k.add(lathe([[0.0078, 0.088], [0.0065, 0.105]], 8, { ends: ["open", "open"] }), STEEL, { rx: Math.PI / 2, shine: 0.85 });
          k.add(plate([[0, 0.048], [0.017, -0.006], [0.006, 0.002], [0, -0.004], [-0.006, 0.002], [-0.017, -0.006]], 0.0055, 0.0018), STEEL, { y: 0.004, z: 0.104, rx: Math.PI / 2, ry: Math.PI / 2, shine: 0.92 });
          // Three angled fletching vanes + thread collar.
          k.add(lathe([[0.0068, 0], [0.0068, 0.008]], 8, { ends: ["open", "open"] }), DARK_LEATHER, { z: nock + 0.014, rx: Math.PI / 2 });
          k.add(lathe([[0.0068, 0], [0.0068, 0.008]], 8, { ends: ["open", "open"] }), DARK_LEATHER, { z: nock + 0.056, rx: Math.PI / 2 });
          for (let i = 0; i < 3; i++) {
            k.group({ y: 0.0015, z: nock + 0.036, rz: (i / 3) * TAU }, () => {
              k.add(sheet([
                [[0.0045, 0, -0.018], [0.017, 0.002, -0.014]],
                [[0.0045, 0, 0.004], [0.019, 0.003, 0.006]],
                [[0.0045, 0, 0.02], [0.008, 0.001, 0.022]],
              ], 0.0024), (x) => (x > 0.014 ? shade(FLETCH_RED, 1.18) : FLETCH_RED));
            });
          }
        });
      });
    });
  },
};

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(BOWMEN.gait);
  soldier(k, HUMAN, BOWMEN, banner);
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(set.gait);
  soldier(k, highMenFine(2), set, banner);
  return k.build();
};
