// Gnashers (docs/art/models-3d.md, A): hyena people, bent forward, the head low before the shoulders, round ears and a mane down
// the back, spotted fur.
import { shape } from "../kit";
import { sweep } from "../shapes";
import { BARE_HEAD, bareFoot, eye, inHead, neck, ridge, tail, tunic } from "./body";
import { both, fist, type Race, shade, spike } from "./soldier";

const FUR = 0xe0b878;
const DARK = 0x5c4330;
const PALE = 0xe9d3a4;

/** Dark spots on the coat; they run out softly between the corners of a limb. */
const spotted = (x: number, y: number, z: number): number => (Math.sin(x * 95 + 1) * Math.sin(y * 80) * Math.sin(z * 90 + 2) > 0.12 ? shade(FUR, 0.5) : FUR);

export const GNASHERS: Race = {
  m: {
    unit: 1.05,
    hip: { x: 0.05, y: 0.206 },
    thigh: 0.09,
    shin: 0.08,
    shoulder: { x: 0.112, y: 0.37, z: 0.03 },
    upper: 0.098,
    fore: 0.098,
    head: { y: 0.446, z: 0.085, r: 0.068 },
    chest: { y: 0.33, w: 0.104, h: 0.084 },
    waist: { y: 0.248, w: 0.068, h: 0.056 },
    arm: 1.08,
    leg: 1.05,
    lean: 0.03,
  },
  skin: FUR,
  coat: spotted,
  cloth: { legs: FUR, boots: DARK, belt: 0x6a4428 },
  wears: { sleeve: FUR, cuff: FUR },
  gear: { steel: 0xb8a690, darkSteel: 0x75604e, mail: 0xa3907a, blade: 0xb3aba2, gold: 0xa8743a, cream: PALE, shine: 0.55 },

  head(k, m, covered) {
    inHead(k, m, () => {
      k.add(sweep([{ at: [0, -0.064, -0.006], w: 0.038, h: 0.04 }, { at: [0, -0.024, 0], w: 0.06, h: 0.058 }, { at: [0, 0.02, 0], w: 0.063, h: 0.062 }, { at: [0, 0.054, -0.004], w: 0.048, h: 0.05 }], { sides: 8, ends: [0.004, 0.012] }), FUR);
      if (covered !== "helmet") k.group({ rx: 0.4 }, () => neck(k, FUR, 0.046));
      // A heavy dark muzzle.
      k.add(sweep([{ at: [0, -0.018, 0.034], w: 0.046, h: 0.042 }, { at: [0, -0.03, 0.084], w: 0.034, h: 0.032 }, { at: [0, -0.033, 0.12], w: 0.029, h: 0.026 }], { sides: 7, ends: ["open", 0.008], square: 2.4 }), DARK);
      k.add(shape.rock(0.015), 0x241a16, { y: -0.014, z: 0.13, s: [1.2, 0.8, 0.8] });
      both((s) => {
        eye(k, s, [0.04, 0.016, 0.049], 0xf0b030, 0.0125, covered === "helmet");
        k.add(shape.gem(0.0072), 0x1c1512, { x: s * 0.043, y: 0.016, z: 0.057, s: [0.8, 1.5, 0.6] });
        k.add(spike(0.007, 0.024, 3), 0xf7efdc, { x: s * 0.019, y: -0.062, z: 0.112, rx: Math.PI });
        // Large round ears.
        k.add(sweep([{ at: [s * 0.046, 0.03, -0.014], w: 0.024, h: 0.01 }, { at: [s * 0.074, 0.07, -0.02], w: 0.034, h: 0.01 }, { at: [s * 0.094, 0.104, -0.024], w: 0.022, h: 0.007 }], { sides: 6, ends: ["open", 0.006], side: [1, -0.6, 0] }), (_x, y, z) => (y > 0.09 ? DARK : z > -0.018 ? shade(FUR, 0.72) : FUR));
      });
      // The crest between the ears runs on as the mane; headgear presses it down.
      if (covered === "none") ridge(k, [[0.05, 0.034, 0.05, 1.5], [0.062, 0.016, 0.066, 1.75], [0.064, -0.01, 0.07, 1.9], [0.058, -0.03, 0.076, 2.15], [0.04, -0.044, 0.074, 2.4], [0.016, -0.054, 0.076, 2.7], [-0.012, -0.056, 0.06, 2.9]], 0.019, DARK);
    });
  },
  trunk(k, m, dress, mounted) {
    tunic(k, m, dress, mounted, { drop: 0.074, trim: 0x7a5232, buckle: PALE, torn: 0.02, neck: 0.05 });
    const [y, z] = [m.shoulder.y, -m.chest.h + 0.03];
    ridge(k, [[y + 0.052, 0.02, 0.06, 2.2], [y + 0.034, -0.012, 0.075, 2.3], [y + 0.01, z + 0.008, 0.085, 2.6], [m.chest.y + 0.022, z, 0.085, 2.95], [m.chest.y, z, 0.08, 3.1], [m.chest.y - 0.03, z + 0.004, 0.075, 3.3], [m.waist.y + 0.016, z + 0.012, 0.03, 3.5]], 0.024, DARK);
  },
  hand: (k, m, at) => fist(k, DARK, 0.029 * m.unit, at),
  foot: (k, m, ankle, knee) => bareFoot(k, m, ankle, knee, (x, y, z) => (y === 0 ? DARK : y < ankle[1] + 0.02 ? DARK : spotted(x, y, z)), { claw: PALE, wide: 1.05 }),
  extra(k, m) {
    tail(k, [[0, m.hip.y + 0.02, -0.05], [0, 0.17, -0.095], [0, 0.115, -0.12], [0, 0.06, -0.125]], 0.022, (_x, y) => (y < 0.13 ? DARK : FUR), 5);
  },

  own: { spearmen: BARE_HEAD, bowmen: BARE_HEAD, settlers: { covers: "hair" } },
};
