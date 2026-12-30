// Reptilians (docs/art/models-3d.md, A): green scales, a long flat snout, a row of spines, a heavy tail; bone and hide for kit.
import { type Kit, shape } from "../kit";
import { lathe, sweep } from "../shapes";
import { BARE_HEAD, bareFoot, eye, inHead, tail, tunic } from "./body";
import { both, fist, LEATHER, type Race, shade, STEEL } from "./soldier";

const SCALE = 0x74b455;
const BELLY = 0xe2dc9c;
const BONE = 0xefe5cb;
const SPINE = 0xd9703a;

/** The spines over the head; `up` lifts them on to a helmet. */
const spines = (k: Kit, up = 0): void => {
  for (const [y, z, h] of [[0.066, 0.03, 0.055], [0.07, -0.014, 0.075], [0.044, -0.06, 0.07]] as const) k.add(shape.cone(0.02, h, 4), SPINE, { y: y + up, z, rx: -0.3 - (0.03 - z) * 8, s: [0.4, 1, 1.2] });
};

export const REPTILIANS: Race = {
  m: {
    unit: 1.06,
    hip: { x: 0.056, y: 0.206 },
    thigh: 0.088,
    shin: 0.08,
    shoulder: { x: 0.112, y: 0.38, z: 0.018 },
    upper: 0.092,
    fore: 0.09,
    head: { y: 0.468, z: 0.062, r: 0.064 },
    chest: { y: 0.336, w: 0.104, h: 0.08 },
    waist: { y: 0.254, w: 0.08, h: 0.066 },
    arm: 1.15,
    leg: 1.25,
    lean: 0.018,
  },
  skin: SCALE,
  cloth: { legs: SCALE, boots: SCALE, belt: 0x9a7448 },
  wears: { sleeve: SCALE, cuff: shade(SCALE, 0.88) },
  gear: { steel: BONE, darkSteel: 0xb8a47c, mail: 0xb99a6c, blade: 0xf2ead6, gold: 0xc9ab72, leather: 0xa07a4c, darkLeather: 0x7a5a38, shine: 0.3 },

  head(k, m, covered) {
    inHead(k, m, () => {
      k.add(sweep([{ at: [0, -0.06, -0.01], w: 0.042, h: 0.044 }, { at: [0, -0.02, 0], w: 0.057, h: 0.06 }, { at: [0, 0.022, 0], w: 0.056, h: 0.06 }, { at: [0, 0.046, -0.004], w: 0.042, h: 0.046 }], { sides: 8, ends: [0.004, 0.01] }), SCALE);
      k.group({ rx: 0.35 }, () => k.add(sweep([{ at: [0, -0.15, -0.012], w: 0.056 }, { at: [0, -0.03, -0.008], w: 0.047 }], { sides: 7, ends: ["open", "open"] }), SCALE));
      // Upper and lower jaw, both long and flat.
      k.add(sweep([{ at: [0, -0.006, 0.03], w: 0.053, h: 0.034 }, { at: [0, -0.014, 0.1], w: 0.038, h: 0.022 }, { at: [0, -0.016, 0.168], w: 0.029, h: 0.018 }], { sides: 7, ends: ["open", 0.012], square: 2.6 }), SCALE);
      k.add(sweep([{ at: [0, -0.042, 0.02], w: 0.044, h: 0.018 }, { at: [0, -0.044, 0.1], w: 0.032, h: 0.012 }, { at: [0, -0.042, 0.158], w: 0.022, h: 0.009 }], { sides: 6, ends: ["open", 0.01], square: 2.6 }), BELLY);
      both((s) => {
        // Eyes high on the sides, under a ridge.
        eye(k, s, [0.045, 0.026, 0.044], 0xffd23c, 0.0155);
        k.add(shape.gem(0.0085), 0x1c1a10, { x: s * 0.0515, y: covered === "helmet" ? 0.02 : 0.026, z: 0.0535, s: [0.8, 1.7, 0.7] });
        for (const z of [0.12, 0.155]) k.add(shape.cone(0.006, 0.02, 3), BONE, { x: s * (0.034 - (z - 0.12) * 0.15), y: -0.034, z, rx: Math.PI });
      });
      if (covered === "none") spines(k);
    });
  },
  trunk(k, m, dress, mounted) {
    tunic(k, m, dress, mounted, { drop: 0.07, flare: 1.32, trim: 0xa07a4c, buckle: BONE, torn: 0.02, neck: 0.052 });
    const back = -m.chest.h - 0.002;
    for (const [y, z, h] of [[m.shoulder.y + 0.028, -0.04, 0.066], [m.chest.y + 0.012, back, 0.062], [m.waist.y + 0.02, back + 0.012, 0.05]] as const) k.add(shape.cone(0.021, h, 4), SPINE, { y, z, rx: -1.2 - (m.shoulder.y - y) * 2, s: [0.4, 1, 1.2] });
  },
  hand: (k, m, at) => fist(k, shade(SCALE, 0.88), 0.03 * m.unit, at),
  foot: (k, m, ankle, knee) => bareFoot(k, m, ankle, knee, SCALE, { claw: BONE, wide: 1.2, long: 1.2 }),
  extra(k, m) {
    const u = m.unit;
    tail(k, [[0, m.hip.y + 0.012, -0.036], [0, 0.155 * u, -0.115], [0.004, 0.09 * u, -0.19], [0.014, 0.048 * u, -0.27], [0.034, 0.04 * u, -0.345], [0.06, 0.06 * u, -0.405]], 0.058 * u, (_x, _y, _z, n) => (n.y < -0.5 ? BELLY : SCALE), 7);
  },

  own: {
    settlers: { covers: "hair" },
    spearmen: BARE_HEAD,
    swordsmen: {
      // A cap of bone above the eyes, tied over the neck with hide.
      head(k, f) {
        inHead(k, f.m, () => {
          k.add(lathe([[0.064, 0.036], [0.062, 0.05], [0.045, 0.073], [0.016, 0.085]], 9, { ends: ["open", 0.004] }), STEEL, { z: -0.004, rx: -0.12, shine: 0.8 });
          k.add(sweep([{ at: [0, -0.07, -0.04], w: 0.052, h: 0.03 }, { at: [0, 0.04, -0.02], w: 0.062, h: 0.046 }], { sides: 8, ends: ["open", "open"] }), LEATHER);
          spines(k, 0.02);
        });
      },
    },
  },
};
