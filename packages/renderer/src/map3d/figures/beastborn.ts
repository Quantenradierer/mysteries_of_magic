// Beastborn (docs/art/models-3d.md, A): goat-headed, with swept horns, a brown hide, shaggy legs and hooves.
import { shape } from "../kit";
import { sweep } from "../shapes";
import { BARE_HEAD, eye, hoof, inHead, mantle, neck, point, tunic } from "./body";
import { both, fist, type Race, shade } from "./soldier";

const HIDE = 0xba8559;
const MANE = 0x7d5640;
const MUZZLE = 0xd3ad84;
const HORN = 0xf4e9cc;
const HOOF = 0x4a3a32;

export const BEASTBORN: Race = {
  m: {
    unit: 1.08,
    hip: { x: 0.056, y: 0.22 },
    thigh: 0.095,
    shin: 0.085,
    shoulder: { x: 0.118, y: 0.392, z: 0.012 },
    upper: 0.094,
    fore: 0.092,
    head: { y: 0.488, z: 0.04, r: 0.069 },
    chest: { y: 0.345, w: 0.11, h: 0.082 },
    waist: { y: 0.265, w: 0.08, h: 0.062 },
    arm: 1.28,
    leg: 1.3,
    lean: 0.012,
  },
  skin: HIDE,
  cloth: { legs: MANE, boots: MANE, belt: 0x5d3f2a },
  wears: { sleeve: HIDE, cuff: HIDE },
  gear: { steel: 0xa39a90, darkSteel: 0x75695f, gold: 0xc08a3e, leather: 0x8a5a38, shine: 0.65 },

  head(k, m, covered) {
    inHead(k, m, () => {
      const n = covered === "helmet" ? 8 : 9;
      k.add(sweep([{ at: [0, -0.066, -0.004], w: 0.036, h: 0.036 }, { at: [0, -0.03, 0], w: 0.054, h: 0.056 }, { at: [0, 0.02, 0], w: 0.061, h: 0.062 }, { at: [0, 0.056, -0.002], w: 0.047, h: 0.05 }], { sides: n, ends: [0.004, 0.012] }), HIDE);
      if (covered !== "helmet") neck(k, HIDE, 0.04);
      // A long muzzle that drops to the front.
      k.add(sweep([{ at: [0, -0.012, 0.034], w: 0.045, h: 0.042 }, { at: [0, -0.03, 0.082], w: 0.032, h: 0.03 }, { at: [0, -0.043, 0.122], w: 0.027, h: 0.025 }], { sides: 7, ends: ["open", 0.008], square: 2.4 }), (_x, y, z) => (z > 0.1 || y < -0.05 ? MUZZLE : HIDE));
      k.add(shape.box(0.034, 0.012, 0.012), 0x3a2620, { y: -0.03, z: 0.127, rx: -0.35 });
      // The beard.
      k.add(shape.cone(0.019, 0.075, 4), MANE, { y: -0.092, z: 0.094, rx: Math.PI + 0.1 });
      both((s) => {
        eye(k, s, [0.041, 0.004, 0.052], 0xf0b23a, 0.0125);
        k.add(shape.box(0.006, 0.02, 0.012), 0x1f1613, { x: s * 0.046, y: 0.003, z: 0.058, ry: s * 0.5 });
        k.add(point([s * 0.05, 0.006, -0.012], [s * 0.098, 0.002, -0.022], [s * 0.14, -0.026, -0.026], 0.021, { flat: 0.45 }), shade(HIDE, 0.9));
        // Horns: up, out and back.
        k.add(sweep([{ at: [s * 0.032, 0.04, 0.016], w: 0.028 }, { at: [s * 0.062, 0.098, 0.004], w: 0.025 }, { at: [s * 0.108, 0.146, -0.026], w: 0.019 }, { at: [s * 0.146, 0.18, -0.076], w: 0.001 }], { sides: 5, ends: ["open", "open"] }), HORN, { shine: 0.3 });
      });
    });
  },
  trunk(k, m, dress, mounted) {
    tunic(k, m, dress, mounted, { drop: 0.086, flare: 1.5, trim: 0x8a5a38, buckle: HORN, torn: 0.018 });
    mantle(k, m, MANE, { drop: 0.03, wide: 1.2, up: 0.075 });
  },
  hand: (k, m, at) => fist(k, shade(HIDE, 0.85), 0.03 * m.unit, at),
  foot: (k, m, ankle, knee) => hoof(k, m, ankle, knee, MANE, HOOF),

  own: { spearmen: BARE_HEAD, bowmen: BARE_HEAD },
};
