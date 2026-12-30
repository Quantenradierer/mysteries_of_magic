// Orcs (docs/art/models-3d.md, A): green, heavy and bent forward, a jaw with tusks before a low brow, rough dark iron.
import { shape } from "../kit";
import { lathe, sweep } from "../shapes";
import { boot, curvedBlade, eye, inHead, point, roundShield, tunic } from "./body";
import { both, DARK_STEEL, fist, type Race, shade, STEEL } from "./soldier";

const SKIN = 0x86b04c;
const TUSK = 0xf6ecd2;
const IRON = 0x86807c;

export const ORCS: Race = {
  m: {
    unit: 1.08,
    hip: { x: 0.058, y: 0.2 },
    thigh: 0.083,
    shin: 0.077,
    shoulder: { x: 0.132, y: 0.372, z: 0.022 },
    upper: 0.099,
    fore: 0.097,
    head: { y: 0.458, z: 0.062, r: 0.074 },
    chest: { y: 0.328, w: 0.12, h: 0.09 },
    waist: { y: 0.246, w: 0.09, h: 0.07 },
    arm: 1.42,
    leg: 1.3,
    lean: 0.022,
  },
  skin: SKIN,
  cloth: { legs: 0x6e604f, boots: 0x5d5048, belt: 0x5a3f2c },
  wears: { sleeve: SKIN, cuff: 0x6b5a4c },
  gear: { steel: IRON, darkSteel: 0x5f5a58, mail: 0x74706c, blade: 0xa8a39c, gold: 0x8d6a48, leather: 0x6f4c32, darkLeather: 0x54402f, wood: 0x7a5a3c, cream: 0xb99a6c, hair: 0x2c2a26, shine: 0.55 },

  head(k, m, covered) {
    inHead(k, m, () => {
      const n = covered === "helmet" ? 6 : 9;
      // The jaw is the widest part and juts out.
      k.add(sweep([{ at: [0, -0.08, 0.03], w: 0.038, h: 0.034 }, { at: [0, -0.056, 0.024], w: 0.063, h: 0.056 }, { at: [0, -0.022, 0.012], w: 0.066, h: 0.062 }, { at: [0, 0.022, 0], w: 0.063, h: 0.064 }, { at: [0, 0.054, -0.006], w: 0.046, h: 0.05 }], { sides: n, ends: [0.006, 0.012] }), SKIN);
      if (covered !== "helmet") k.add(sweep([{ at: [0, -0.12, -0.03], w: 0.058 }, { at: [0, -0.03, -0.012], w: 0.052 }], { sides: 7, ends: ["open", "open"] }), shade(SKIN, 0.86));
      k.add(shape.box(0.034, 0.024, 0.024), shade(SKIN, 0.9), { y: -0.014, z: 0.07, rx: -0.3 });
      // A heavy brow over small red eyes; the mouth.
      k.add(sweep([{ at: [-0.054, 0.016, 0.046], w: 0.009 }, { at: [0, 0.02, 0.071], w: 0.011 }, { at: [0.054, 0.016, 0.046], w: 0.009 }], { sides: 4, side: [0, 1, 0] }), shade(SKIN, 0.78));
      k.add(shape.box(0.07, 0.008, 0.01), 0x4a3226, { y: -0.05, z: 0.078 });
      both((s) => {
        eye(k, s, [0.028, 0.0, 0.066], 0xd8341c, 0.0115, covered === "helmet");
        k.add(point([s * 0.034, -0.062, 0.074], [s * 0.039, -0.036, 0.09], [s * 0.037, 0.004, 0.092], 0.012, { sides: 4, side: [1, 0, 0], full: 0.9 }), TUSK, { shine: 0.3 });
        k.add(point([s * 0.058, -0.012, 0], [s * 0.104, 0.008, -0.02], [s * 0.148, 0.03, -0.044], 0.026, { flat: 0.4, full: 0.75 }), shade(SKIN, 0.94));
      });
      // A knot of black hair.
      if (covered === "none") k.add(sweep([{ at: [0, 0.052, -0.022], w: 0.022 }, { at: [0, 0.09, -0.036], w: 0.017 }, { at: [0, 0.088, -0.08], w: 0.025 }, { at: [0, 0.01, -0.126], w: 0.002 }], { sides: 6, ends: ["open", "open"] }), 0x35302c);
    });
  },
  trunk: (k, m, dress, mounted) => tunic(k, m, dress, mounted, { drop: 0.078, flare: 1.3, trim: 0x6f4c32, buckle: IRON, torn: 0.022, neck: 0.056 }),
  hand: (k, m, at) => fist(k, SKIN, 0.033 * m.unit, at),
  foot: (k, m, ankle, knee, dress, mounted) => boot(k, m, ankle, knee, dress.boots, mounted, IRON),

  own: {
    settlers: { covers: "hair" },
    swordsmen: {
      // A riveted iron pot with a spike.
      head(k, f) {
        inHead(k, f.m, () => {
          k.add(lathe([[0.074, 0.018], [0.07, 0.05], [0.044, 0.08], [0.014, 0.092], [0.002, 0.15]], 8, { ends: ["open", 0.002] }), STEEL, { z: -0.004, facet: true, shine: 0.8 });
          k.add(lathe([[0.076, 0.014], [0.081, 0.024], [0.074, 0.036]], 8, { ends: ["open", "open"] }), DARK_STEEL, { z: -0.004, facet: true, shine: 0.7 });
          k.add(sweep([{ at: [0, -0.1, -0.034], w: 0.066, h: 0.036 }, { at: [0, 0.02, -0.018], w: 0.071, h: 0.056 }], { sides: 8, ends: ["open", "open"] }), DARK_STEEL, { shine: 0.4 });
        });
      },
      weapon: (k) => curvedBlade(k, { wide: 0.042, bend: 0.035, long: 0.31, notch: true }),
      left: (k, f) => roundShield(k, f, 0.12, { face: f.banner, rim: STEEL, boss: STEEL, spikes: 5 }),
    },
  },
};
