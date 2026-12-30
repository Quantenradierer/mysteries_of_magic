// Dwarves (docs/art/models-3d.md, A): short and very broad, a beard down to the belt, thick iron. Dain is one of them.
import { shape } from "../kit";
import { sweep } from "../shapes";
import { boot, brow, eye, inHead, rosy, skull, tunic } from "./body";
import { both, DARK_STEEL, fist, type Race, shade } from "./soldier";

const SKIN = 0xdd9c74;
const BEARD = 0xc4672a;

export const DWARVES: Race = {
  m: {
    unit: 1.02,
    hip: { x: 0.064, y: 0.153 },
    thigh: 0.06,
    shin: 0.054,
    shoulder: { x: 0.136, y: 0.318 },
    upper: 0.084,
    fore: 0.082,
    head: { y: 0.418, z: 0.022, r: 0.08 },
    chest: { y: 0.274, w: 0.126, h: 0.094 },
    waist: { y: 0.198, w: 0.11, h: 0.088 },
    arm: 1.42,
    leg: 1.42,
  },
  skin: SKIN,
  cloth: { legs: 0x6a6f7c, boots: 0x6a5142, belt: 0x5c3e2a },
  gear: { steel: 0x98a3ae, darkSteel: 0x69737e, mail: 0x828c97, hair: BEARD },

  head(k, m, covered) {
    inHead(k, m, () => {
      skull(k, rosy(SKIN), 8, 1.3);
      // A great round nose over a moustache; the beard is a broad wedge in locks.
      k.add(shape.rock(0.019), shade(SKIN, 0.94), { y: -0.014, z: 0.073 });
      k.add(sweep([{ at: [0, -0.196, 0.066], w: 0.012, h: 0.01 }, { at: [0, -0.142, 0.074], w: 0.05, h: 0.024 }, { at: [0, -0.082, 0.052], w: 0.069, h: 0.034 }, { at: [0, -0.03, 0.026], w: 0.071, h: 0.036 }], { sides: 8, ends: [0.008, "open"] }), (_x, y) => (y < -0.12 ? shade(BEARD, 1.15) : BEARD), { facet: true });
      both((s) => {
        eye(k, s, [0.028, 0.002, 0.059]);
        if (covered !== "helmet") brow(k, s, BEARD, -0.12, [0.03, 0.024, 0.062]);
        k.add(sweep([{ at: [s * 0.002, -0.034, 0.08], w: 0.013 }, { at: [s * 0.036, -0.046, 0.075], w: 0.014 }, { at: [s * 0.07, -0.078, 0.056], w: 0.001 }], { sides: 5, ends: ["open", "open"], side: [0, 1, 0] }), shade(BEARD, 1.25));
        if (covered === "none") k.add(shape.rock(0.017), SKIN, { x: s * 0.067, y: -0.008, s: [0.6, 1.2, 0.9] });
      });
      if (covered !== "none") return;
      k.add(sweep([{ at: [0, -0.07, -0.03], w: 0.056, h: 0.036 }, { at: [0, -0.02, -0.022], w: 0.07, h: 0.053 }, { at: [0, 0.034, -0.01], w: 0.075, h: 0.07 }, { at: [0, 0.07, -0.004], w: 0.054, h: 0.058 }], { sides: 9, ends: [0.004, 0.018] }), BEARD);
    });
  },
  trunk(k, m, dress, mounted) {
    tunic(k, m, dress, mounted, { drop: 0.076, flare: 1.18, trim: DARK_STEEL, neck: 0.06, buckle: 0xe3ae3f });
  },
  hand: (k, m, at) => fist(k, SKIN, 0.034 * m.unit, at),
  foot: (k, m, ankle, knee, dress, mounted) => boot(k, m, ankle, knee, dress.boots, mounted, DARK_STEEL),
};
