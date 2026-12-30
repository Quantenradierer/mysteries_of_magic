// Halflings (docs/art/models-3d.md, A): two thirds of a human, a big curly head, large bare feet, simple cloth and felt hats.
import { shape } from "../kit";
import { lathe, sweep } from "../shapes";
import { bareFoot, brow, eye, inHead, neck, rosy, skull, tunic } from "./body";
import { WALKER } from "./settlers";
import { both, fist, LEATHER, type Race, shade } from "./soldier";

const SKIN = 0xf0bf93;
const HAIR = 0xa0622c;

export const HALFLINGS: Race = {
  m: {
    unit: 0.76,
    hip: { x: 0.041, y: 0.13 },
    thigh: 0.053,
    shin: 0.049,
    shoulder: { x: 0.08, y: 0.248 },
    upper: 0.062,
    fore: 0.06,
    head: { y: 0.342, z: 0.01, r: 0.068 },
    chest: { y: 0.216, w: 0.074, h: 0.058 },
    waist: { y: 0.164, w: 0.068, h: 0.059 },
    arm: 0.86,
    leg: 0.92,
  },
  skin: SKIN,
  cloth: { legs: 0x8a7550, boots: SKIN, belt: 0x7a4e2c },
  wears: { cuff: 0xf1e2c0 },
  gear: { steel: 0xb4b2a8, gold: 0xcf9a4a, hair: HAIR, shine: 0.75 },

  head(k, m, covered) {
    inHead(k, m, () => {
      skull(k, rosy(SKIN), covered === "helmet" ? 8 : 10, 1.3);
      if (covered !== "helmet") neck(k, SKIN, 0.03);
      k.add(shape.rock(0.0125), 0xe79a78, { y: -0.018, z: 0.07 });
      both((s) => {
        eye(k, s, [0.027, 0.0, 0.0595], 0x2a1c14, 0.013);
        if (covered !== "helmet") brow(k, s, HAIR, -0.12);
        if (covered !== "hair") k.add(shape.cone(0.017, 0.05, 4), SKIN, { x: s * 0.077, y: 0.002, z: -0.006, rz: -s * 0.85, s: [1, 1, 0.55] });
        // Curls at the temples.
        if (covered === "none") k.add(shape.rock(0.025), HAIR, { x: s * 0.066, y: 0.02, z: 0.012 });
      });
      if (covered !== "helmet") k.add(shape.box(0.034, 0.006, 0.008), 0xa85a48, { y: -0.045, z: 0.056 });
      if (covered !== "none") return;
      k.add(sweep([{ at: [0, -0.05, -0.03], w: 0.058, h: 0.036 }, { at: [0, 0.0, -0.022], w: 0.076, h: 0.056 }, { at: [0, 0.05, -0.008], w: 0.076, h: 0.07 }, { at: [0, 0.082, -0.004], w: 0.048, h: 0.05 }], { sides: 9, ends: [0.006, 0.016] }), HAIR, { facet: true });
      for (const [x, y, z, r] of [[-0.036, 0.056, 0.048, 0.03], [0.008, 0.066, 0.052, 0.032], [0.046, 0.05, 0.042, 0.028], [-0.02, 0.088, -0.006, 0.034], [0.034, 0.082, -0.024, 0.034]] as const) k.add(shape.rock(r), shade(HAIR, 1.12), { x, y, z });
    });
  },
  trunk: (k, m, dress, mounted) => tunic(k, m, dress, mounted, { drop: 0.074, flare: 1.26, trim: 0xf1e2c0, neck: 0.044 }),
  hand: (k, m, at) => fist(k, SKIN, 0.031 * m.unit, at),
  foot(k, m, ankle, knee, dress) {
    bareFoot(k, m, ankle, knee, (_x, y) => (y > ankle[1] + 0.034 ? dress.legs : SKIN), { wide: 1.5, long: 1.4 });
    // Hair on the feet.
    k.add(shape.rock(0.017), HAIR, { x: ankle[0] * 1.06, y: ankle[1] - 0.004, z: ankle[2] + 0.018, s: [1.1, 0.5, 1.2] });
  },

  own: {
    settlers: {
      covers: "hair",
      head(k, f) {
        WALKER.head!(k, f);
        // Curls below the straw.
        inHead(k, f.m, () => {
          k.add(sweep([{ at: [0, -0.062, -0.028], w: 0.06, h: 0.038 }, { at: [0, 0.03, -0.016], w: 0.078, h: 0.06 }], { sides: 8, ends: [0.006, "open"] }), HAIR, { facet: true });
          for (const [x, z] of [[-0.06, 0.03], [0.062, 0.026], [0.024, 0.058], [-0.022, 0.06]] as const) k.add(shape.rock(0.018), shade(HAIR, 1.12), { x, y: 0.018, z });
        });
      },
    },
    // A felt hat with a feather.
    spearmen: {
      head(k, f) {
        inHead(k, f.m, () => {
          k.add(lathe([[0.074, 0.022], [0.066, 0.062], [0.042, 0.098]], 9, { ends: ["open", 0.012] }), LEATHER, { z: -0.004 });
          k.add(lathe([[0.066, 0.016], [0.112, 0.012], [0.07, 0.026]], 10, { ends: ["open", "open"] }), shade(LEATHER, 1.12), { z: -0.002 });
          k.add(lathe([[0.078, 0.022], [0.073, 0.044]], 9, { ends: ["open", "open"] }), f.banner, { z: -0.004 });
          k.add(sweep([{ at: [0.068, 0.034, -0.01], w: 0.006, h: 0.004 }, { at: [0.088, 0.09, -0.036], w: 0.018, h: 0.004 }, { at: [0.084, 0.13, -0.074], w: 0.002 }], { sides: 4, side: [0, 0, 1] }), 0xf1e6cc);
          k.add(sweep([{ at: [0, -0.062, -0.028], w: 0.058, h: 0.036 }, { at: [0, 0.024, -0.016], w: 0.075, h: 0.058 }], { sides: 8, ends: [0.006, "open"] }), HAIR);
        });
      },
    },
  },
};
