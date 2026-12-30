// Trolls (docs/art/models-3d.md, A): a head taller than a human and stooped, arms to the knees, a long nose, a tuft of hair.
import { shape } from "../kit";
import { lathe, sweep } from "../shapes";
import { bareFoot, inHead, NONE, point, eye, tunic } from "./body";
import { both, DARK_STEEL, fist, type Race, shade, STEEL } from "./soldier";

const SKIN = 0x6fae9f;
const NOSE = 0xa3b89a;
const HAIR = 0xc8562e;
const HIDE = 0x9a7850;
const TUSK = 0xf0e6c8;

export const TROLLS: Race = {
  m: {
    unit: 1.28,
    hip: { x: 0.068, y: 0.268 },
    thigh: 0.116,
    shin: 0.104,
    shoulder: { x: 0.15, y: 0.505, z: 0.04 },
    upper: 0.148,
    fore: 0.15,
    head: { y: 0.572, z: 0.112, r: 0.073 },
    chest: { y: 0.445, w: 0.136, h: 0.104 },
    waist: { y: 0.328, w: 0.096, h: 0.078 },
    arm: 1.5,
    leg: 1.42,
    lean: 0.04,
  },
  skin: SKIN,
  cloth: { legs: SKIN, boots: SKIN, belt: 0x6a4a30 },
  wears: { sleeve: SKIN, cuff: SKIN },
  gear: { steel: 0x8f8a80, darkSteel: 0x67625c, mail: 0x7a756c, blade: 0xaaa59a, gold: 0x9c7440, leather: 0x8a6440, wood: 0x82603e, cream: 0xcdb98c, shine: 0.5 },

  head(k, m, covered) {
    inHead(k, m, () => {
      const n = covered === "helmet" ? 8 : 9;
      k.add(sweep([{ at: [0, -0.088, 0.03], w: 0.034, h: 0.028 }, { at: [0, -0.06, 0.02], w: 0.056, h: 0.05 }, { at: [0, -0.02, 0.006], w: 0.062, h: 0.062 }, { at: [0, 0.024, 0], w: 0.057, h: 0.06 }, { at: [0, 0.058, -0.008], w: 0.038, h: 0.044 }], { sides: n, ends: [0.006, 0.012] }), SKIN);
      k.group({ rx: 0.55 }, () => k.add(sweep([{ at: [0, -0.16, -0.012], w: 0.062 }, { at: [0, -0.03, -0.014], w: 0.046 }], { sides: 7, ends: ["open", "open"] }), shade(SKIN, 0.9)));
      // The nose hangs over the mouth.
      k.add(sweep([{ at: [0, 0.018, 0.05], w: 0.013, h: 0.013 }, { at: [0, -0.008, 0.09], w: 0.02, h: 0.021 }, { at: [0, -0.03, 0.115], w: 0.031, h: 0.026 }, { at: [0, -0.048, 0.112], w: 0.021, h: 0.018 }], { sides: 6, ends: ["open", 0.006] }), NOSE);
      both((s) => {
        eye(k, s, [0.027, 0.004, 0.06], 0xffd84a, 0.0125);
        k.add(shape.box(0.036, 0.011, 0.018), shade(SKIN, 0.78), { x: s * 0.029, y: 0.022, z: 0.06, rz: s * 0.22, ry: s * 0.4 });
        k.add(point([s * 0.03, -0.074, 0.062], [s * 0.036, -0.05, 0.078], [s * 0.04, -0.014, 0.078], 0.01, { side: [1, 0, 0], full: 0.9 }), TUSK);
        k.add(point([s * 0.054, -0.004, -0.004], [s * 0.112, 0.026, -0.024], [s * 0.162, 0.012, -0.05], 0.024, { flat: 0.4, full: 0.95 }), shade(SKIN, 0.94));
      });
      if (covered !== "helmet") for (const [x, y, z, h, t] of [[0, 0.092, 0.014, 0.085, 0.2], [-0.024, 0.092, -0.016, 0.1, -0.3], [0.024, 0.09, -0.022, 0.095, -0.35], [0, 0.07, -0.05, 0.1, -0.95]] as const) k.add(shape.cone(0.021, h, 4), HAIR, { x, y, z, rx: t, rz: -x * 9 });
    });
  },
  trunk(k, m, dress, mounted) {
    tunic(k, m, dress, mounted, { drop: 0.066, flare: 1.34, trim: HIDE, buckle: TUSK, torn: 0.026, neck: 0.052 });
    // The hair runs on down the bent back.
    const { shoulder, chest, lean = 0 } = m;
    for (const [y, z, h, t] of [[shoulder.y + 0.052, lean * 0.7, 0.17, -1.0], [shoulder.y + 0.024, lean - chest.h * 0.72, 0.17, -1.4], [chest.y + 0.026, lean * 0.8 - chest.h * 0.96, 0.14, -1.85]] as const) k.add(shape.cone(0.036, h, 5), HAIR, { y, z, rx: t, s: [1.3, 1, 0.7] });
  },
  hand: (k, m, at) => fist(k, shade(SKIN, 0.92), 0.033 * m.unit, at),
  foot: (k, m, ankle, knee) => bareFoot(k, m, ankle, knee, SKIN, { claw: TUSK, wide: 1.25, long: 1.15 }),

  own: {
    settlers: { covers: "helmet" },
    spearmen: { covers: "none", head: NONE },
    swordsmen: {
      // An iron cap too small for him.
      head(k, f) {
        inHead(k, f.m, () => {
          k.add(lathe([[0.066, 0.034], [0.06, 0.064], [0.034, 0.09]], 8, { ends: ["open", 0.012] }), STEEL, { z: -0.006, facet: true, shine: 0.8 });
          k.add(lathe([[0.066, 0.028], [0.072, 0.036], [0.066, 0.048]], 8, { ends: ["open", "open"] }), DARK_STEEL, { z: -0.006, facet: true, shine: 0.7 });
          k.add(shape.cone(0.016, 0.055, 4), DARK_STEEL, { y: 0.122, z: -0.006, shine: 0.7 });
        });
      },
    },
  },
};
