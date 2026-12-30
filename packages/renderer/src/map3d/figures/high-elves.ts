// High elves (docs/art/models-3d.md, A): the tallest of the slim ones, golden hair, ears that point up, bright silver and green.
import { shape } from "../kit";
import { lathe, sweep } from "../shapes";
import { boot, brow, eye, hair, inHead, neck, point, rosy, skull, tallHelm, tunic } from "./body";
import { both, fist, type Race, shade, STEEL } from "./soldier";

const SKIN = 0xf3d3b2;
const HAIR = 0xe9c868;
const SILVER = 0xb9c7d5;

export const HIGH_ELVES: Race = {
  m: {
    unit: 1.05,
    hip: { x: 0.042, y: 0.25 },
    thigh: 0.108,
    shin: 0.103,
    shoulder: { x: 0.09, y: 0.43 },
    upper: 0.095,
    fore: 0.095,
    head: { y: 0.538, z: 0.01, r: 0.064 },
    chest: { y: 0.386, w: 0.082, h: 0.057 },
    waist: { y: 0.302, w: 0.06, h: 0.047 },
    arm: 0.86,
    leg: 0.9,
  },
  skin: SKIN,
  cloth: { legs: 0xe6e2d2, boots: 0x6f9a58, belt: 0x4f8a50 },
  gear: { steel: SILVER, darkSteel: 0xa9b8c8, mail: 0xb4c1ce, blade: 0xe4edf6, gold: 0xefd88e, leather: 0x5f9150, darkLeather: 0x567a48, wood: 0xc9a872, hair: HAIR, shine: 1 },

  head(k, m, covered) {
    inHead(k, m, () => {
      skull(k, rosy(SKIN), covered === "helmet" ? 8 : 10, 0.85);
      if (covered !== "helmet") neck(k, SKIN, 0.028);
      k.add(shape.cone(0.011, 0.036, 4), shade(SKIN, 0.96), { y: -0.014, z: 0.067, rx: -0.3 });
      both((s) => {
        eye(k, s, [0.026, 0.001, 0.0585], 0x24553a);
        if (covered !== "helmet") brow(k, s, shade(HAIR, 0.8), 0.24);
        k.add(point([s * 0.058, -0.014, -0.002], [s * 0.1, 0.014, -0.02], [s * 0.148, 0.066, -0.046], 0.018, { flat: 0.4, full: 0.85 }), SKIN);
      });
      // A cap or hood that hides the hair wraps it up; from a helmet it falls over the mail.
      if (covered === "hair") return;
      const under = covered === "helmet";
      const top = under ? [{ at: [0, 0.008, -0.018] as const, w: 0.077, h: 0.056 }] : [{ at: [0, 0.034, -0.012] as const, w: 0.073, h: 0.068 }, { at: [0, 0.066, -0.002] as const, w: 0.06, h: 0.062 }, { at: [0, 0.086, -0.004] as const, w: 0.026, h: 0.03 }];
      hair(k, [{ at: [0, -0.21, -0.05], w: 0.022, h: 0.012 }, { at: [0, -0.12, -0.05], w: under ? 0.076 : 0.054, h: under ? 0.04 : 0.024 }, { at: [0, -0.03, under ? -0.034 : -0.028], w: under ? 0.078 : 0.068, h: under ? 0.052 : 0.047 }, ...top], HAIR, under ? 6 : 10, [0.012, under ? "open" : 0.004]);
    });
  },
  trunk: (k, m, dress, mounted) => tunic(k, m, dress, mounted, { drop: 0.13, flare: 1.62, trim: 0xe9e4cf, buckle: SILVER }),
  hand: (k, m, at) => fist(k, SKIN, 0.027 * m.unit, at),
  foot: (k, m, ankle, knee, dress, mounted) => boot(k, m, ankle, knee, dress.boots, mounted, shade(dress.boots, 1.18)),

  own: {
    // A silver circlet with a leaf over the brow.
    spearmen: {
      covers: "none",
      head(k, f) {
        inHead(k, f.m, () => {
          k.add(lathe([[0.074, 0.024], [0.075, 0.042]], 10, { ends: ["open", "open"] }), STEEL, { z: -0.005, s: [1.09, 1, 1.12], shine: 0.9 });
          k.add(point([0, 0.014, 0.074], [0, 0.036, 0.08], [0, 0.064, 0.074], 0.012, { flat: 0.4, side: [1, 0, 0], full: 1.3 }), STEEL, { shine: 0.9 });
        });
      },
    },
    swordsmen: { head: (k, f) => tallHelm(k, f, { high: 0.205, back: 0.03 }) },
  },
};
