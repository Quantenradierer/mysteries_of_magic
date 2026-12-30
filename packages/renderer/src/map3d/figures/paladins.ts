// Paladins (docs/art/models-3d.md, D): heavy knights in white and gold, the horse under plate and a long white cloth.
import { type Kit, shape } from "../kit";
import { dome, lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { ragged } from "./body";
import type { Finished } from "./finished";
import { HUMAN } from "./human";
import { horse, SADDLE } from "./horse";
import { CAVALRY, onHead, strapped } from "./sets";
import { breastplate } from "./sets-arms";
import { both, cap, DARK_LEATHER, type EquipmentSet, GOLD, pennon, type Race, shade, soldier, STEEL } from "./soldier";
import { cape } from "./special-archery";
import { onNeck, saddle } from "./special-riding";

const WHITE = 0xf4f1e6;
const LINEN = 0xf3eedf;
const KNIGHT: Race = { ...HUMAN, cloth: { legs: 0xe6e2d6, boots: 0xe0dccf, belt: 0xc99a3a }, gear: { steel: WHITE, darkSteel: 0xb9b4a6, mail: 0xc9c6bb, gold: 0xf0b93c, shine: 0.75 } };

/** An upright cross of two bars in the plane z = 0. */
const cross = (k: Kit, long: number, wide: number, w: number): void => {
  k.add(shape.box(w, long, 0.006), GOLD, { shine: 0.6 }).add(shape.box(wide, w, 0.006), GOLD, { y: long * 0.13, z: 0.0008, shine: 0.6 });
};

const SET: EquipmentSet = {
  ...CAVALRY,
  stance: { ...CAVALRY.stance, handR: [-0.52, -0.56, 0.34], handL: [0.12, -0.6, 0.66], elbowL: [1, -0.4, 0.1] },
  dress: () => ({ tunic: LINEN, sleeve: STEEL, cuff: STEEL }),
  head(k, f) {
    // A great helm: flat above, a cross of gold over the sight, and a tall crest of horsehair.
    onHead(k, f, () => {
      k.add(sweep([{ at: [0, -0.108, 0.004], w: 0.066, h: 0.072 }, { at: [0, -0.03, 0.006], w: 0.079, h: 0.084 }, { at: [0, 0.05, 0], w: 0.077, h: 0.079 }, { at: [0, 0.082, -0.002], w: 0.056, h: 0.058 }], { sides: 10, ends: ["open", 0.006] }), STEEL, { shine: 0.85 });
      k.add(shape.box(0.098, 0.017, 0.02), 0x2a2622, { y: 0.008, z: 0.077 });
      k.add(shape.box(0.018, 0.13, 0.014), GOLD, { y: -0.018, z: 0.088, shine: 0.75 }).add(shape.box(0.11, 0.014, 0.022), GOLD, { y: 0.027, z: 0.08, shine: 0.75 });
      k.add(lathe([[0.06, 0.072], [0.068, 0.08], [0.058, 0.09]], 10, { ends: ["open", "open"] }), GOLD, { z: -0.002, shine: 0.75 });
      k.add(sweep([{ at: [0, 0.086, 0.034], w: 0.014, h: 0.02 }, { at: [0, 0.142, 0.03], w: 0.022, h: 0.026 }, { at: [0, 0.17, -0.03], w: 0.026, h: 0.034 }, { at: [0, 0.13, -0.1], w: 0.026, h: 0.03 }, { at: [0, 0.04, -0.138], w: 0.018, h: 0.02 }, { at: [0, -0.03, -0.14], w: 0.004, h: 0.004 }], { sides: 6, ends: ["open", "open"] }), f.banner);
    });
  },
  chest(k, f) {
    breastplate(k, f);
    const { m } = f;
    both((s) => {
      k.add(cap(0.06, 0.05, 8), STEEL, { x: s * m.shoulder.x * 1.12, y: m.shoulder.y + 0.012, rz: -s * 0.4, shine: 0.85 });
      k.add(lathe([[0.056, -0.007], [0.062, 0.001], [0.056, 0.008]], 8, { ends: ["open", "open"] }), GOLD, { x: s * m.shoulder.x * 1.16, y: m.shoulder.y + 0.001, rz: -s * 0.4, shine: 0.7 });
    });
    k.group({ y: m.chest.y + 0.004, z: m.chest.h * 1.2, rx: -0.12 }, () => cross(k, 0.085, 0.06, 0.017));
    cape(k, f, f.banner, { drop: 0.2, back: 0.13, wide: 0.15, trim: GOLD, collar: false, calm: 0.06 });
  },
  weapon(k: Kit, f) {
    // A heavy lance, wound in white and gold, with a wide guard.
    k.group({ rx: 0.1, rz: 0.05 }, () => {
      k.add(sweep([{ at: [0, -0.2, 0], w: 0.018 }, { at: [0, 0.02, 0], w: 0.017 }, { at: [0, 0.06, 0], w: 0.026 }, { at: [0, 0.2, 0], w: 0.022 }, { at: [0, 0.34, 0], w: 0.017 }, { at: [0, 0.48, 0], w: 0.013 }], { sides: 7, ends: [0.008, "open"] }), (_x, y) => (y > 0.04 && y < 0.2 ? GOLD : y > 0.34 ? GOLD : WHITE), { crisp: true });
      k.add(lathe([[0.05, 0.024], [0.046, 0.034], [0.022, 0.082]], 9, { ends: [0, "open"] }), STEEL, { shine: 0.8 });
      k.add(sweep([{ at: [0, 0.47, 0], w: 0.017 }, { at: [0, 0.51, 0], w: 0.022 }, { at: [0, 0.61, 0], w: 0.002 }], { sides: 4, ends: ["open", 0.002] }), 0xd6dde4, { facet: true, shine: 0.95 });
      pennon(k, 0.462, 0.24, 0.13, f.banner);
    });
  },
  left(k, f) {
    const outline: [number, number][] = [[0, -0.15], [0.055, -0.09], [0.086, -0.02], [0.092, 0.1], [0, 0.112], [-0.092, 0.1], [-0.086, -0.02], [-0.055, -0.09]];
    strapped(k, f, 0.42, 0, () => {
      k.add(dome(outline.map(([x, y]) => [x * 1.1, y * 1.09]), 0.03, 0.013, 1), GOLD, { shine: 0.6, z: -0.004 });
      k.add(dome(outline.map(([x, y]) => [x * 0.93, y * 0.93]), 0.03, 0.008), f.banner, { z: 0.006 });
      // A white cross; its bars lie over the bulge.
      const lie = (x: number, y: number): V3 => [x, y, 0.044 - (x * x + y * y) * 1.55];
      k.add(sheet([[-0.013, 0.1], [0.013, 0.1]].map(([x, y]) => [y!, 0.05, -0.02, -0.12].map((v) => lie(x!, v))).reverse(), 0.003), WHITE);
      k.add(sheet([0.012, 0.038].map((y) => [-0.082, -0.03, 0.03, 0.082].map((x) => lie(x, y))), 0.003), WHITE);
    });
  },
};

/** The horse's long cloth: closed round chest and quarters, the hem in broad tongues with a border of gold. */
function trapper(k: Kit): void {
  const sides = 16;
  const hem = 0.135;
  const g = sweep([{ at: [0, hem, -0.02], w: 0.142, h: 0.29 }, { at: [0, hem + 0.05, -0.02], w: 0.136, h: 0.283 }, { at: [0, 0.33, -0.015], w: 0.125, h: 0.262 }, { at: [0, 0.42, -0.026], w: 0.121, h: 0.262 }, { at: [0, 0.466, -0.035], w: 0.09, h: 0.236 }, { at: [0, 0.486, -0.045], w: 0.045, h: 0.19 }], { sides, ends: ["open", 0.001], square: 2.7, turn: Math.PI / sides });
  k.add(ragged(g, sides, 0.034), (_x, y) => (y < hem + 0.052 ? GOLD : LINEN), { crisp: true });
  // Over the quarters, which stand higher than the back.
  k.add(sweep([{ at: [0, 0.374, -0.255], w: 0.06, h: 0.062 }, { at: [0, 0.374, -0.2], w: 0.112, h: 0.108 }, { at: [0, 0.37, -0.07], w: 0.112, h: 0.106 }], { sides: 10, ends: [0.012, "open"] }), LINEN);
  both((s) => k.group({ x: s * 0.127, y: 0.315, z: -0.135, ry: s * Math.PI * 0.5, rx: 0 }, () => cross(k, 0.14, 0.1, 0.026)));
  k.group({ y: 0.33, z: 0.252, rx: -0.07 }, () => cross(k, 0.11, 0.08, 0.022));
}

export const paladins: Finished = {
  gait: SET.gait,
  build(k, banner) {
    horse(k, {
      coat: 0x9c6a44, mane: LINEN, socks: 0x8a5c3c, girth: 1.08,
      face(k) {
        const row = (z: number, w: number, y: number): V3[] => [[-w * 1.1, y - 0.045, z], [-w * 0.6, y - 0.006, z], [w * 0.6, y - 0.006, z], [w * 1.1, y - 0.045, z]];
        k.add(sheet([row(-0.03, 0.036, 0.068), row(0.022, 0.05, 0.072), row(0.1, 0.034, 0.054), row(0.145, 0.026, 0.042)].reverse(), 0.004), WHITE, { shine: 0.75, facet: true });
        k.add(plate([[0, -0.036], [0.014, 0], [0, 0.036], [-0.014, 0]], 0.012), GOLD, { y: 0.074, z: 0.03, rx: -1.45, shine: 0.7 });
        // The owner's plume between the ears.
        k.add(sweep([{ at: [0, 0.066, -0.022], w: 0.01 }, { at: [0, 0.12, -0.034], w: 0.021 }, { at: [0, 0.165, -0.07], w: 0.02 }, { at: [0, 0.16, -0.12], w: 0.004 }], { sides: 5, ends: ["open", 0.002] }), banner);
        // Plates over the neck, each lapping the next.
        onNeck(k, () => {
          for (const [i, [y, z, w, h]] of ([[0.424, 0.172, 0.08, 0.108], [0.482, 0.206, 0.066, 0.09], [0.54, 0.237, 0.056, 0.076], [0.594, 0.264, 0.05, 0.064]] as const).entries()) k.add(sweep([{ at: [0, y - 0.03, z - 0.018], w, h }, { at: [0, y + 0.03, z + 0.018], w: w * 0.86, h: h * 0.86 }], { sides: 8, ends: ["open", "open"] }), i % 2 ? shade(WHITE, 0.94) : WHITE, { shine: 0.7 });
        });
      },
      tack(k) {
        trapper(k);
        saddle(k, 0.482, -0.01, DARK_LEATHER, 1.05);
        k.add(shape.box(0.11, 0.05, 0.016), GOLD, { y: 0.507, z: -0.1, rx: -0.15, shine: 0.6 });
      },
    });
    soldier(k, KNIGHT, SET, banner, { ...SADDLE, y: 0.492, spread: 0.142 });
  },
};
