// High-detail engineers equipment set (docs/art/high-detail.md): panelled leather cap with ear flaps, stitched peak
// and knurled brass goggles; contoured leather apron with chest pocket, dividers and strapped shoulders; split apron skirt;
// buckled backpack with blanket roll, blueprint scroll and bevelled pickaxe; hip tool pouches with pliers; and forged
// heavy hammer with langets and chamfered head.
import { SphereGeometry } from "three";
import { Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { HUMAN } from "../figures/human";
import { highMenFine } from "../figures/human-fine";
import { onHead } from "../figures/sets";
import { ENGINEERS } from "../figures/sets-arms";
import { both, CREAM, DARK_LEATHER, DARK_STEEL, type EquipmentSet, type Fit, GOLD, LEATHER, shade, soldier, STEEL, withLeg, WOOD } from "../figures/soldier";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";

const TAU = Math.PI * 2;
const HIDE = 0x96683f;
const APRON = 0xa87447;
const PACK = 0x9c7048;
const LENS = 0x6ec9e8;
const BRASS = shade(GOLD, 0.92);

export const limit = 12000;

/** Contoured split apron skirt, moving with the leg on its side. */
function richApron(k: Kit, { m }: Fit, side: 1 | -1, out = 1): void {
  const { waist, unit } = m;
  const long = 0.106 * unit;
  const apronPaint: Paint = (x, y) => {
    const t = Math.max(0, Math.min(1, (waist.y - 0.004 - y) / long));
    if (t > 0.88) return shade(APRON, 0.78);
    const edge = Math.abs(x) / (waist.w * 0.92);
    if (edge > 0.78) return shade(APRON, 0.88);
    return shade(APRON, 1 + Math.sin(t * 9 + x * 45) * 0.03);
  };
  k.soft(withLeg(m, 1.5), () => {
    const ts = [1, 0.82, 0.62, 0.4, 0.2, 0];
    const as = [-0.04, 0.2, 0.45, 0.7, 0.88];
    const row = (t: number): V3[] => as.map((a) => {
      const flare = 1.02 + t * 0.3 * out;
      const crease = Math.sin(a * 6.5) * 0.0028 * t * unit;
      const zCurve = Math.sqrt(Math.max(0.08, 1 - Math.abs(a) ** 2.4 * 0.8));
      return [
        side * waist.w * a * flare,
        waist.y - 0.004 - t * long,
        waist.h * zCurve * (1.16 + Math.min(1, t * 3) * 0.08 + t * 0.42 * out) + 0.022 * unit + crease,
      ];
    });
    const rows = ts.map(row);
    k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0.0038 * unit), apronPaint, { crisp: true });
    // Brass corner rivets near the waist hem.
    for (const idx of [1, 3]) {
      const p = row(0.1)[idx]!;
      k.add(new SphereGeometry(0.0034 * unit, 5, 4), BRASS, { x: p[0], y: p[1], z: p[2] + 0.002 * unit, shine: 0.75 });
    }
  });
}

export const set: EquipmentSet = {
  gait: ENGINEERS.gait,
  stance: ENGINEERS.stance,
  dress: ENGINEERS.dress,
  covers: "hair",

  head(k, f) {
    // Panelled leather cap with stitched ear flaps, leather peak, buckled hatband and brass goggles.
    onHead(k, f, () => {
      // Dark interior cap lining so no gap shows under the brow or over an open-top fine head.
      k.add(sweep(smooth([
        { at: [0, -0.04, -0.014], w: 0.071, h: 0.052 },
        { at: [0, 0.028, -0.008], w: 0.073, h: 0.068 },
        { at: [0, 0.072, -0.008], w: 0.056, h: 0.058 },
      ], 6), { sides: 16, ends: ["open", 0.008] }), DARK_LEATHER);

      // Main leather cap body and neck/ear-flap skirt.
      const capRings = smooth([
        { at: [0, -0.09, -0.024], w: 0.054, h: 0.036 },
        { at: [0, -0.052, -0.022], w: 0.068, h: 0.048 },
        { at: [0, -0.014, -0.018], w: 0.075, h: 0.056 },
        { at: [0, 0.028, -0.006], w: 0.079, h: 0.076 },
        { at: [0, 0.056, -0.006], w: 0.071, h: 0.071 },
        { at: [0, 0.078, -0.006], w: 0.054, h: 0.056 },
        { at: [0, 0.094, -0.006], w: 0.026, h: 0.028 },
      ], 14);
      const capPaint: Paint = (x, y, z) => {
        // Panel seam creases every 60 degrees on the crown.
        const a = Math.atan2(z + 0.006, x);
        if (y > 0.034 && Math.abs(Math.sin(a * 3)) < 0.08) return shade(HIDE, 0.78);
        if (y < -0.065) return shade(HIDE, 0.86);
        return HIDE;
      };
      k.add(sweep(capRings, { sides: 22, ends: [0.004, 0.006] }), capPaint);

      // Crown top button/rivet and raised panel seam ribs.
      k.add(lathe([[0.011, 0], [0.012, 0.004], [0.006, 0.007]], 10), BRASS, { y: 0.096, z: -0.006, shine: 0.75 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        k.add(sweep([
          { at: [Math.cos(a) * 0.076, 0.044, Math.sin(a) * 0.074 - 0.006], w: 0.0022 },
          { at: [Math.cos(a) * 0.056, 0.078, Math.sin(a) * 0.056 - 0.006], w: 0.0022 },
          { at: [Math.cos(a) * 0.014, 0.097, Math.sin(a) * 0.014 - 0.006], w: 0.0018 },
        ], { sides: 4, ends: ["open", "open"] }), DARK_LEATHER);
      }

      // Contoured side ear flaps hugging the jawline with stitched trim and brass rivets.
      both((s) => {
        k.add(sweep(smooth([
          { at: [s * 0.072, 0.028, -0.002], w: 0.006, h: 0.022 },
          { at: [s * 0.071, -0.01, 0.002], w: 0.0055, h: 0.022 },
          { at: [s * 0.064, -0.044, 0.004], w: 0.005, h: 0.016 },
          { at: [s * 0.054, -0.068, 0.006], w: 0.004, h: 0.009 },
        ], 7), { sides: 8, ends: ["open", 0.003], side: [1, 0, 0] }), (_x, y) => (y < -0.052 ? DARK_LEATHER : shade(HIDE, 0.88)));
        k.add(new SphereGeometry(0.0034, 5, 4), BRASS, { x: s * 0.062, y: -0.052, z: 0.006, shine: 0.75 });
      });

      // Contoured leather peak / visor with rounded dark binding rim.
      const peakCols = [-0.064, -0.036, 0, 0.036, 0.064];
      k.add(sheet([
        peakCols.map((x): V3 => [x, 0.028, 0.052 + (1 - Math.abs(x) / 0.064) * 0.025]),
        peakCols.map((x): V3 => [x * 1.04, 0.021, 0.062 + (1 - Math.abs(x) / 0.064) * 0.041]),
        peakCols.map((x): V3 => [x * 1.06, 0.013, 0.069 + (1 - Math.abs(x) / 0.064) * 0.054]),
      ].reverse(), 0.007), (_x, _y, z) => (z > 0.104 ? DARK_LEATHER : shade(HIDE, 0.74)));
      k.add(sweep(smooth(peakCols.map((x): Ring => ({
        at: [x * 1.06, 0.012, 0.069 + (1 - Math.abs(x) / 0.064) * 0.054] as V3,
        w: 0.004,
      })), 9), { sides: 6, ends: [0.002, 0.002], side: [0, 1, 0] }), DARK_LEATHER);

      // Thick dark leather hatband / goggle strap with side brass buckle.
      k.add(lathe([[0.077, 0.03], [0.0825, 0.033], [0.0825, 0.047], [0.077, 0.05]], 22, { ends: ["open", "open"] }), DARK_LEATHER, { z: -0.006 });
      k.group({ x: 0.081, y: 0.04, z: -0.006, ry: Math.PI / 2 }, () => {
        for (const [w, h, x, y] of [[0.018, 0.0035, 0, 0.007], [0.018, 0.0035, 0, -0.007], [0.0035, 0.014, 0.007, 0], [0.0035, 0.014, -0.007, 0]] as const) {
          k.add(shape.box(w, h, 0.004), BRASS, { x, y, shine: 0.8 });
        }
      });

      // Detailed brass goggles pushed up onto the cap brow, with dark inner bezel so lenses pop cleanly.
      k.add(shape.box(0.022, 0.007, 0.007), DARK_LEATHER, { y: 0.049, z: 0.068, rx: -0.35 });
      both((s) => {
        k.group({ x: s * 0.028, y: 0.051, z: 0.067, rx: Math.PI / 2 - 0.36, ry: -s * 0.18 }, () => {
          // Knurled/stepped brass lens housing and rear leather cushion pad.
          k.add(lathe([
            [0.024, -0.01], [0.027, -0.006], [0.0255, 0.004], [0.0275, 0.008],
            [0.0265, 0.015], [0.0225, 0.016], [0.021, 0.012],
          ], 18, { ends: ["open", "open"] }), (_x, y) => (y < -0.005 ? DARK_LEATHER : BRASS), { shine: 0.85, crisp: true });
          k.add(lathe([[0.0215, 0.01], [0.0215, 0.015]], 16, { ends: ["open", "open"] }), DARK_STEEL, { shine: 0.6 });
          // Domed tinted cyan glass lens.
          k.add(lathe([[0.021, 0.01], [0.017, 0.015], [0.008, 0.0175]], 16, { ends: ["open", 0.002] }), (x, y, z) => (x > 0.004 && z > 0.004 && y > 0.013 ? shade(LENS, 1.25) : LENS), { shine: 0.96 });
          // Side brass hinge pin.
          k.add(new SphereGeometry(0.0036, 6, 4), BRASS, { x: s * 0.027, y: 0.003, z: 0, shine: 0.8 });
        });
      });
    });
  },

  chest(k, f) {
    const { m } = f;
    const { chest, waist, shoulder, unit, lean = 0 } = m;
    const at = (x: number, y: number, k_: number): V3 => {
      const t = Math.min(1, Math.max(0, (y - waist.y) / (chest.y - waist.y)));
      const [w, h] = [waist.w + (chest.w - waist.w) * t, waist.h + (chest.h - waist.h) * t];
      return [x * w, y, (1 - Math.abs(x) ** 2.3) ** (1 / 2.3) * h * 1.04 + k_ + lean * (t - 1)];
    };
    const top = chest.y + 0.022 * unit;

    // Trunk-aligned apron bib, waist tie strap, chest tool pocket with calipers, and leather shoulder straps.
    k.group({ ry: f.trunk }, () => {
      const across = [-0.62, -0.32, 0, 0.32, 0.62];
      const yRows = [
        [waist.y - 0.016 * unit, 1.04, 0.02 * unit],
        [waist.y + (top - waist.y) * 0.35, 0.98, 0.016 * unit],
        [waist.y + (top - waist.y) * 0.72, 0.92, 0.014 * unit],
        [top - 0.016 * unit, 0.89, 0.013 * unit],
        [top, 0.84, 0.012 * unit],
      ] as const;
      k.add(sheet(yRows.map(([y, w, off]) => across.map((x) => at(x * w, y, off))), 0.0045 * unit), (x, y) => {
        if (y > top - 0.015 * unit) return shade(APRON, 0.78);
        if (Math.abs(x) > chest.w * 0.44) return shade(APRON, 0.88);
        return APRON;
      }, { crisp: true });

      // Apron waist tie strap wrapping cleanly across the front over the bib/skirt junction.
      k.add(sweep(across.map((x): Ring => ({ at: at(x * 1.05, waist.y, 0.024 * unit), w: 0.004 * unit, h: 0.0075 * unit })), { sides: 6, ends: [0.002 * unit, 0.002 * unit], side: [0, 0, 1] }), DARK_LEATHER);
      const waistBuckle = at(0, waist.y, 0.027 * unit);
      k.group({ x: waistBuckle[0], y: waistBuckle[1], z: waistBuckle[2], s: unit }, () => {
        for (const [w, h, x, y] of [[0.024, 0.004, 0, 0.009], [0.024, 0.004, 0, -0.009], [0.004, 0.018, 0.01, 0], [0.004, 0.018, -0.01, 0]] as const) {
          k.add(shape.box(w, h, 0.005), BRASS, { x, y, shine: 0.8 });
        }
      });

      // Flush chest pocket on the apron bib holding brass dividers/calipers and a wooden rule.
      const pock = at(0.14, chest.y - 0.014 * unit, 0.017 * unit);
      k.group({ x: pock[0], y: pock[1], z: pock[2], ry: 0.1, s: unit }, () => {
        k.add(plate([[-0.02, -0.02], [0.02, -0.02], [0.02, 0.016], [-0.02, 0.016]], 0.004, 0.001), shade(APRON, 0.82));
        k.add(shape.box(0.009, 0.032, 0.0035), WOOD, { x: -0.007, y: 0.014, z: -0.001, rz: 0.1 });
        k.add(shape.box(0.0045, 0.03, 0.0035), BRASS, { x: 0.007, y: 0.013, z: -0.001, rz: -0.14, shine: 0.8 });
        k.add(new SphereGeometry(0.0032, 5, 4), BRASS, { x: 0.007, y: 0.028, z: -0.001, shine: 0.85 });
      });

      // Thick 3D dark leather shoulder straps passing cleanly over shoulders and down the back, with brass rivets.
      both((s) => {
        const strapPts = smooth(([
          [s * chest.w * 0.46, top - 0.005 * unit, chest.h * 0.98 + 0.015 * unit],
          [s * chest.w * 0.5, shoulder.y + 0.014 * unit, chest.h * 0.64],
          [s * chest.w * 0.5, shoulder.y + 0.032 * unit, 0],
          [s * chest.w * 0.46, chest.y + 0.006 * unit, -chest.h * 1.1],
          [s * waist.w * 0.42, waist.y + 0.006 * unit, -waist.h * 1.12],
        ] as V3[]).map((p) => ({ at: p, w: 0.012 * unit, h: 0.0032 * unit })), 12);
        k.add(sweep(strapPts, { sides: 6, ends: [0.002 * unit, 0.002 * unit], side: [1, 0, 0] }), DARK_LEATHER);
        k.add(new SphereGeometry(0.0038 * unit, 5, 4), BRASS, { x: s * chest.w * 0.46, y: top - 0.005 * unit, z: chest.h * 0.98 + 0.019 * unit, shine: 0.8 });
      });
    });

    // High-detail leather backpack on the back: contoured pack, buckled lid flap, blueprint scroll, blanket roll & pickaxe.
    k.group({ y: chest.y - 0.004, z: -chest.h * 1.02 - 0.042 * unit, s: unit }, () => {
      // Main pack body with stitched seams and lower metal corner studs.
      k.add(sweep(smooth([
        { at: [0, -0.072, 0], w: 0.056, h: 0.036 },
        { at: [0, -0.02, 0], w: 0.064, h: 0.042 },
        { at: [0, 0.036, 0], w: 0.062, h: 0.042 },
      ], 7), { sides: 8, ends: [0.004, 0.008], turn: Math.PI / 8, square: 4.5 }), (_x, y) => (y < -0.058 ? DARK_LEATHER : PACK), { crisp: true });
      // Overhanging buckled top flap lid.
      k.add(sweep([
        { at: [0, -0.006, -0.004], w: 0.065, h: 0.046 },
        { at: [0, 0.038, -0.002], w: 0.066, h: 0.046 },
        { at: [0, 0.048, 0.006], w: 0.056, h: 0.038 },
      ], { sides: 8, ends: ["open", 0.005], turn: Math.PI / 8, square: 4.5 }), shade(PACK, 0.84));
      // Two vertical dark leather buckle straps and brass buckles on the back of the pack.
      both((s) => {
        k.add(sweep([
          { at: [s * 0.03, -0.064, -0.042], w: 0.008, h: 0.003 },
          { at: [s * 0.03, -0.006, -0.048], w: 0.008, h: 0.003 },
          { at: [s * 0.03, 0.042, -0.046], w: 0.008, h: 0.003 },
        ], { sides: 4, ends: [0.001, 0.001], side: [1, 0, 0] }), DARK_LEATHER);
        k.add(shape.box(0.017, 0.015, 0.005), BRASS, { x: s * 0.03, y: -0.014, z: -0.05, shine: 0.8 });
      });

      // Rolled cream blanket on top of the pack with spiral folds and cinch straps.
      const rollGeo = sweep(Array.from({ length: 13 }, (_, i) => {
        const t = -1 + (i / 12) * 2;
        const pinch = Math.abs(Math.abs(t) - 0.52) < 0.14 ? 0.88 : 1;
        return { at: [t * 0.076, 0.072, 0.002] as V3, w: 0.026 * pinch, h: 0.026 * pinch };
      }), { sides: 14, ends: [0.003, 0.003], side: [0, 1, 0] });
      k.add(rollGeo, (x, y, z) => (Math.sin(x * 75 + Math.atan2(z, y - 0.072) * 2) > 0.65 ? shade(CREAM, 0.86) : CREAM));
      both((s) => {
        k.add(lathe([[0.026, -0.005], [0.026, 0.005]], 12, { ends: ["open", "open"] }), DARK_LEATHER, { x: s * 0.04, y: 0.072, z: 0.002, rz: Math.PI / 2 });
        k.add(shape.box(0.008, 0.011, 0.006), BRASS, { x: s * 0.04, y: 0.072, z: -0.024, shine: 0.8 });
      });

      // Side blueprint scroll / map cylinder tucked on the left side of the pack.
      k.group({ x: 0.068, y: -0.01, z: -0.012, rx: 0.15 }, () => {
        k.add(lathe([[0.012, -0.048], [0.013, 0.048]], 10, { ends: [0.001, 0.001] }), CREAM);
        k.add(lathe([[0.014, -0.006], [0.014, 0.006]], 10, { ends: ["open", "open"] }), DARK_LEATHER);
      });

      // Detailed steel & hickory pickaxe strapped diagonally across the pack.
      k.group({ x: 0.03, y: 0.02, z: -0.052, rz: 0.5 }, () => {
        k.add(sweep([
          { at: [0, -0.115, 0], w: 0.0095 },
          { at: [0, 0, 0], w: 0.0085 },
          { at: [0, 0.125, 0], w: 0.0105 },
        ], { sides: 8, ends: [0.002, 0.003] }), WOOD);
        // Leather retaining straps clamping the pickaxe handle to the pack.
        for (const ly of [-0.055, 0.025]) {
          k.add(lathe([[0.012, ly - 0.006], [0.012, ly + 0.006]], 10, { ends: ["open", "open"] }), DARK_LEATHER);
          k.add(new SphereGeometry(0.003, 5, 4), BRASS, { y: ly, z: -0.012, shine: 0.8 });
        }
        k.add(lathe([[0.013, 0.095], [0.015, 0.118]], 8, { ends: ["open", 0.002] }), DARK_STEEL, { shine: 0.65 });
        // Forged curved pick blade: pointed spike on one end, flat mattock chisel on the other.
        k.add(sweep(smooth([
          { at: [-0.078, 0.082, 0], w: 0.002, h: 0.002 },
          { at: [-0.038, 0.106, 0], w: 0.007, h: 0.008 },
          { at: [0, 0.114, 0], w: 0.014, h: 0.012 },
          { at: [0.042, 0.105, 0], w: 0.009, h: 0.011 },
          { at: [0.076, 0.082, 0], w: 0.003, h: 0.014 },
        ], 9), { sides: 6, ends: [0.001, 0.001], side: [0, 1, 0] }), (x) => (Math.abs(x) > 0.056 ? STEEL : DARK_STEEL), { facet: true, shine: 0.85 });
      });
    });

    // Sculpted side-hip tool pouches with steel pliers and wrench, clear of the body's front pouch and apron skirt.
    both((s) => {
      k.group({ x: s * waist.w * 1.06, y: waist.y - 0.022 * unit, z: waist.h * 0.36, ry: s * 1.25, s: unit }, () => {
        const pouchC = s > 0 ? LEATHER : PACK;
        k.add(sweep([
          { at: [0, -0.022, 0], w: 0.018, h: 0.012 },
          { at: [0, 0.004, 0], w: 0.02, h: 0.014 },
          { at: [0, 0.02, 0], w: 0.017, h: 0.011 },
        ], { sides: 10, square: 3.2, ends: [0.002, 0.002] }), pouchC);
        k.add(plate([[-0.018, 0.018], [-0.015, -0.003], [0, -0.012], [0.015, -0.003], [0.018, 0.018]], 0.005, 0.001), shade(pouchC, 0.78), { z: 0.014 });
        k.add(new SphereGeometry(0.0035, 5, 4), BRASS, { y: -0.007, z: 0.019, shine: 0.8 });
        // Forged steel pliers tucked into the left pouch loop; small chisel/wrench on the right.
        if (s > 0) {
          k.group({ x: -0.02, y: 0.008, z: 0.008, rz: 0.14 }, () => {
            k.add(shape.box(0.0045, 0.048, 0.004), STEEL, { x: -0.004, rz: -0.09, shine: 0.85 });
            k.add(shape.box(0.0045, 0.048, 0.004), STEEL, { x: 0.004, rz: 0.09, shine: 0.85 });
            k.add(new SphereGeometry(0.004, 6, 4), BRASS, { y: 0.008, shine: 0.8 });
          });
        } else {
          k.group({ x: 0.02, y: 0.008, z: 0.008, rz: -0.14 }, () => {
            k.add(shape.box(0.006, 0.044, 0.0045), STEEL, { shine: 0.85 });
            k.add(shape.box(0.014, 0.008, 0.005), DARK_STEEL, { y: 0.022, shine: 0.75 });
          });
        }
      });
    });
  },

  leg: (k, f, side) => richApron(k, f, side),

  weapon(k) {
    // Heavy forged engineer's war-hammer: contoured haft, ribbed leather grip, steel langets, bevelled poll & central socket collar.
    k.group({ rx: 0.28, rz: 0.14 }, () => {
      // Hickory haft with slight swell near butt and top cap.
      k.add(sweep([
        { at: [0, -0.106, 0], w: 0.016 },
        { at: [0, -0.085, 0], w: 0.0135 },
        { at: [0, 0.05, 0], w: 0.013 },
        { at: [0, 0.19, 0], w: 0.014 },
        { at: [0, 0.258, 0], w: 0.0145 },
      ], { sides: 10, ends: [0.003, 0.003] }), WOOD);
      // Cord-ribbed dark leather grip + brass butt ferrule.
      k.add(lathe(Array.from({ length: 11 }, (_, i) => [0.0155 + (i % 2 ? 0.0018 : -0.0004), -0.04 + i * 0.008] as const), 10, { ends: ["open", "open"] }), (_x, y) => (Math.round((y + 0.04) / 0.008) % 2 ? DARK_LEATHER : LEATHER));
      k.add(lathe([[0.0175, -0.108], [0.0165, -0.092]], 10, { ends: [0.003, "open"] }), DARK_STEEL, { shine: 0.7 });
      // Steel langets running down both sides of the upper haft with rivets.
      both((s) => {
        k.add(shape.box(0.008, 0.115, 0.0045), DARK_STEEL, { y: 0.17, z: s * 0.013, shine: 0.75 });
        for (const ry of [0.128, 0.158, 0.188]) {
          k.add(new SphereGeometry(0.003, 5, 4), BRASS, { y: ry, z: s * 0.0155, shine: 0.85 });
        }
      });

      // Heavy forged hammer head (`y = 0.225, ry = 0.5`).
      k.group({ y: 0.225, ry: 0.5 }, () => {
        // Chamfered heavy octagonal-square poll ends.
        k.add(sweep([
          { at: [0, 0, -0.082], w: 0.032 },
          { at: [0, 0, -0.072], w: 0.042 },
          { at: [0, 0, -0.056], w: 0.042 },
          { at: [0, 0, -0.046], w: 0.036 },
          { at: [0, 0, 0.046], w: 0.036 },
          { at: [0, 0, 0.056], w: 0.042 },
          { at: [0, 0, 0.072], w: 0.042 },
          { at: [0, 0, 0.082], w: 0.032 },
        ], { sides: 8, turn: Math.PI / 8, square: 4.2, ends: [0, 0] }), (_x, _y, z) => (Math.abs(z) > 0.073 ? shade(STEEL, 1.12) : STEEL), { facet: true, shine: 0.9 });
        // Stepped central dark-steel socket collar with raised reinforcing ribs and top spike/finial.
        k.add(sweep([
          { at: [0, 0, -0.024], w: 0.044 },
          { at: [0, 0, -0.014], w: 0.046 },
          { at: [0, 0, 0.014], w: 0.046 },
          { at: [0, 0, 0.024], w: 0.044 },
        ], { sides: 8, turn: Math.PI / 8, square: 4.5, ends: ["open", "open"] }), DARK_STEEL, { facet: true, shine: 0.7 });
        both((s) => k.add(new SphereGeometry(0.0042, 6, 4), BRASS, { x: s * 0.045, y: 0, z: 0, shine: 0.85 }));
        k.add(lathe([[0.02, 0.036], [0.016, 0.048], [0.004, 0.068]], 8, { ends: ["open", 0.002] }), DARK_STEEL, { shine: 0.8 });
      });
    });
  },
};

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(ENGINEERS.gait);
  soldier(k, HUMAN, ENGINEERS, banner);
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(set.gait);
  soldier(k, highMenFine(2), set, banner);
  return k.build();
};
