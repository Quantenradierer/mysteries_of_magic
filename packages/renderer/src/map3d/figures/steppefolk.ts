// Steppefolk (docs/art/models-3d.md, A): desert people in long pale coats, the head wrapped in a scarf, curved blades.
import { shape } from "../kit";
import { type Kit } from "../kit";
import { lathe, sheet, sweep } from "../shapes";
import { boot, brow, curvedBlade, eye, inHead, neck, roundShield, rosy, skull, tunic } from "./body";
import { both, type Fit, fist, GOLD, type Race, shade, STEEL } from "./soldier";

const SKIN = 0xb87c4e;
const HAIR = 0x3f2c22;
const SAND = 0xf0dcae;

/** The scarf: wound round the head, one end down the back. */
function scarf(k: Kit, f: Fit): void {
  inHead(k, f.m, () => {
    k.add(sweep([{ at: [0, 0.014, -0.004], w: 0.078, h: 0.075 }, { at: [0, 0.042, -0.01], w: 0.093, h: 0.088 }, { at: [0, 0.078, -0.014], w: 0.08, h: 0.076 }, { at: [0, 0.098, -0.014], w: 0.042, h: 0.04 }], { sides: 9, ends: ["open", 0.012] }), SAND, { rx: -0.1 });
    k.add(lathe([[0.086, 0.028], [0.095, 0.036], [0.095, 0.048], [0.086, 0.056]], 9, { ends: ["open", "open"] }), f.banner, { z: -0.007, rx: -0.12, s: [1.02, 1, 0.98] });
    // Over the neck and down the back.
    k.add(sweep([{ at: [0, -0.175, -0.078], w: 0.046, h: 0.012 }, { at: [0, -0.09, -0.05], w: 0.072, h: 0.034 }, { at: [0, -0.02, -0.03], w: 0.075, h: 0.05 }, { at: [0, 0.03, -0.018], w: 0.076, h: 0.06 }], { sides: 8, ends: [0.004, "open"] }), shade(SAND, 0.94));
  });
}

export const STEPPEFOLK: Race = {
  m: {
    unit: 1,
    hip: { x: 0.045, y: 0.205 },
    thigh: 0.086,
    shin: 0.081,
    shoulder: { x: 0.094, y: 0.37 },
    upper: 0.086,
    fore: 0.086,
    head: { y: 0.476, z: 0.012, r: 0.067 },
    chest: { y: 0.328, w: 0.087, h: 0.062 },
    waist: { y: 0.252, w: 0.07, h: 0.054 },
    arm: 1,
    leg: 1,
  },
  skin: SKIN,
  cloth: { legs: 0xe6d3aa, boots: 0x9a6a3e, belt: 0xc2603a },
  wears: { cuff: SAND },
  gear: { steel: 0xb4bbc2, darkSteel: 0x8f7a54, mail: 0xcdb98a, blade: 0xd6dbe0, gold: 0xe8b84a, leather: 0xa8693a, hair: SAND },

  head(k, m, covered) {
    inHead(k, m, () => {
      skull(k, rosy(SKIN), covered === "helmet" ? 8 : 10, 1.05);
      if (covered !== "helmet") neck(k, SKIN);
      k.add(shape.cone(0.014, 0.042, 4), shade(SKIN, 0.95), { y: -0.014, z: 0.069, rx: -0.3 });
      // A short black beard.
      k.add(sweep([{ at: [0, -0.108, 0.034], w: 0.012, h: 0.012 }, { at: [0, -0.072, 0.03], w: 0.043, h: 0.034 }, { at: [0, -0.04, 0.02], w: 0.057, h: 0.05 }], { sides: 7, ends: [0.006, "open"] }), HAIR);
      both((s) => {
        eye(k, s, [0.026, 0.001, 0.0585]);
        if (covered !== "helmet") brow(k, s, HAIR, 0.16);
        if (covered === "none") k.add(shape.rock(0.014), shade(SKIN, 0.93), { x: s * 0.066, y: -0.01, s: [0.6, 1.2, 0.9] });
      });
      if (covered !== "none") return;
      k.add(sweep([{ at: [0, -0.05, -0.028], w: 0.05, h: 0.036 }, { at: [0, 0.0, -0.02], w: 0.071, h: 0.054 }, { at: [0, 0.04, -0.008], w: 0.073, h: 0.067 }, { at: [0, 0.074, -0.004], w: 0.048, h: 0.052 }], { sides: 9, ends: [0.004, 0.014] }), HAIR);
    });
  },
  trunk(k, m, dress, mounted) {
    // A long coat, open at the front over pale cloth.
    tunic(k, m, dress, mounted, { drop: 0.142, flare: 1.62, trim: SAND, buckle: GOLD });
    if (mounted) return;
    const { waist, unit: u } = m;
    k.add(sheet([[[-0.014, waist.y - 0.016, waist.h * 1.1], [0.014, waist.y - 0.016, waist.h * 1.1]], [[-0.03, waist.y - 0.145 * u, waist.h * 1.71], [0.03, waist.y - 0.145 * u, waist.h * 1.71]]], 0), SAND);
  },
  hand: (k, m, at) => fist(k, SKIN, 0.029 * m.unit, at),
  foot: (k, m, ankle, knee, dress, mounted) => boot(k, m, ankle, knee, dress.boots, mounted),

  own: {
    spearmen: { head: scarf },
    bowmen: { head: scarf },
    swordsmen: {
      // The scarf round a pointed steel cap.
      head(k, f) {
        scarf(k, f);
        inHead(k, f.m, () => k.add(lathe([[0.058, 0.084], [0.05, 0.11], [0.018, 0.13], [0.002, 0.172]], 8, { ends: ["open", 0.002] }), STEEL, { z: -0.018, rx: -0.1, shine: 0.85 }));
      },
      weapon: (k) => curvedBlade(k, { wide: 0.03, bend: 0.12, long: 0.34 }),
      left: (k, f) => roundShield(k, f, 0.115, { face: f.banner, rim: GOLD, boss: GOLD }),
    },
  },
};
