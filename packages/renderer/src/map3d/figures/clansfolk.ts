// Clansfolk (docs/art/models-3d.md, A): broad and bare-armed, a mane of red hair, fur over the shoulders, horned helmets.
import { shape } from "../kit";
import { lathe, sweep } from "../shapes";
import { BARE_HEAD, boot, brow, eye, hair, inHead, mantle, NONE, point, roundShield, rosy, skull, tunic } from "./body";
import { both, fist, type Race, shade, STEEL } from "./soldier";

const SKIN = 0xe0a47a;
const HAIR = 0xb5521f;
const FUR = 0x8d7a6a;
const HORN = 0xeadfc4;

export const CLANSFOLK: Race = {
  m: {
    unit: 1.1,
    hip: { x: 0.054, y: 0.211 },
    thigh: 0.088,
    shin: 0.081,
    shoulder: { x: 0.124, y: 0.394 },
    upper: 0.094,
    fore: 0.092,
    head: { y: 0.502, z: 0.02, r: 0.071 },
    chest: { y: 0.348, w: 0.114, h: 0.078 },
    waist: { y: 0.262, w: 0.084, h: 0.062 },
    arm: 1.32,
    leg: 1.2,
  },
  skin: SKIN,
  cloth: { legs: 0x7a6552, boots: 0x7a5a3e, belt: 0x6b4527 },
  wears: { sleeve: SKIN, cuff: 0x7a5232 },
  gear: { steel: 0x98a0a6, darkSteel: 0x6d6a68, gold: 0xb98a4a, hair: HAIR, shine: 0.7 },

  head(k, m, covered) {
    inHead(k, m, () => {
      skull(k, rosy(SKIN), covered === "none" ? 9 : 8, 1.35);
      k.add(shape.cone(0.015, 0.04, 4), shade(SKIN, 0.95), { y: -0.014, z: 0.068, rx: -0.3 });
      both((s) => {
        eye(k, s, [0.026, 0.001, 0.0585], undefined, undefined, covered === "helmet");
        if (covered !== "helmet") brow(k, s, HAIR, 0.3);
        // A drooping moustache.
        k.add(point([s * 0.002, -0.038, 0.066], [s * 0.032, -0.05, 0.057], [s * 0.046, -0.1, 0.046], 0.012, { sides: 4 }), shade(HAIR, 1.15));
      });
      // The mane, down to the shoulder blades.
      const top = covered === "helmet" ? [{ at: [0, 0.02, -0.02] as const, w: 0.08, h: 0.06 }] : [{ at: [0, 0.03, -0.012] as const, w: 0.079, h: 0.071 }, { at: [0, 0.066, -0.004] as const, w: 0.066, h: 0.068 }, { at: [0, 0.09, -0.004] as const, w: 0.028, h: 0.032 }];
      hair(k, [{ at: [0, -0.165, -0.066], w: 0.04, h: 0.018 }, { at: [0, -0.115, -0.06], w: 0.082, h: covered === "helmet" ? 0.042 : 0.032 }, { at: [0, -0.03, -0.034], w: 0.082, h: covered === "helmet" ? 0.056 : 0.05 }, ...top], HAIR, covered === "helmet" ? 6 : 10, [0.01, covered === "helmet" ? "open" : 0.004]);
      if (covered === "none") k.add(lathe([[0.0745, 0.022], [0.0735, 0.038]], 10, { ends: ["open", "open"] }), 0x7a4a2a, { z: 0.002, s: [1.06, 1, 1] });
    });
  },
  trunk(k, m, dress, mounted) {
    tunic(k, m, dress, mounted, { drop: 0.088, trim: FUR, buckle: 0xb98a4a, torn: 0.012 });
    mantle(k, m, FUR, { drop: 0.056, wide: 1.46, torn: 0.03, up: 0.06 });
  },
  hand: (k, m, at) => fist(k, SKIN, 0.031 * m.unit, at),
  foot: (k, m, ankle, knee, dress, mounted) => boot(k, m, ankle, knee, dress.boots, mounted, FUR),

  before: { before: "throw" },
  own: {
    spearmen: { ...BARE_HEAD, chest: NONE },
    bowmen: BARE_HEAD,
    swordsmen: {
      shoulders: false,
      chest: NONE,
      head(k, f) {
        inHead(k, f.m, () => {
          k.add(lathe([[0.075, 0.012], [0.075, 0.036], [0.058, 0.074], [0.02, 0.1]], 9, { ends: ["open", 0.008] }), STEEL, { z: -0.003, shine: 0.85 });
          k.add(lathe([[0.074, -0.002], [0.09, 0.01], [0.077, 0.03]], 9, { ends: ["open", "open"] }), FUR, { z: -0.003, facet: true });
          both((s) => k.add(sweep([{ at: [s * 0.066, 0.036, 0], w: 0.021 }, { at: [s * 0.112, 0.048, 0.004], w: 0.017 }, { at: [s * 0.134, 0.09, 0.012], w: 0.011 }, { at: [s * 0.126, 0.138, 0.02], w: 0.001 }], { sides: 5, ends: ["open", "open"], side: [0, 0, 1] }), HORN, { shine: 0.3 }));
        });
      },
      left: (k, f) => roundShield(k, f, 0.118, { face: f.banner, rim: 0x8a6238, boss: STEEL }),
    },
  },
};
