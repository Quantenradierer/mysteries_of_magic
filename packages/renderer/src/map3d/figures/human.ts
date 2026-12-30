// Human (docs/art/models-3d.md, A): plain humans in tidy medieval clothes. Also the pattern for the other race bodies.
import { shape } from "../kit";
import { lathe, sweep, type V3 } from "../shapes";
import { fluted, hair, rosy } from "./body";
import { both, CREAM, fist, GOLD, type Race, shade } from "./soldier";

const SKIN = 0xe3b083;
const HAIR = 0x7d4e2b;

export const HUMAN: Race = {
  m: {
    unit: 1,
    hip: { x: 0.046, y: 0.2 },
    thigh: 0.085,
    shin: 0.078,
    shoulder: { x: 0.096, y: 0.366 },
    upper: 0.085,
    fore: 0.085,
    head: { y: 0.474, z: 0.012, r: 0.07 },
    chest: { y: 0.325, w: 0.09, h: 0.064 },
    waist: { y: 0.248, w: 0.072, h: 0.054 },
    arm: 1,
    leg: 1,
  },
  skin: SKIN,
  cloth: { legs: 0x5d6376, boots: 0x664730, belt: 0x74492a },

  head(k, m, covered) {
    const { y, z, r } = m.head;
    k.group({ y, z, s: r / 0.07 }, () => {
      // Jaw, cheeks, brow and crown in one form; the face is flatter than the back.
      k.add(sweep([{ at: [0, -0.082, 0.016], w: 0.022, h: 0.02 }, { at: [0, -0.064, 0.01], w: 0.044, h: 0.044 }, { at: [0, -0.026, 0.004], w: 0.062, h: 0.062 }, { at: [0, 0.02, 0], w: 0.067, h: 0.066 }, { at: [0, 0.058, -0.004], w: 0.052, h: 0.054 }], { sides: covered === "helmet" ? 8 : 10, ends: [0.006, 0.016] }), rosy(SKIN));
      if (covered !== "helmet") k.add(sweep([{ at: [0, -0.115, -0.008], w: 0.032 }, { at: [0, -0.05, -0.004], w: 0.03 }], { sides: 7, ends: ["open", "open"] }), shade(SKIN, 0.86));
      k.add(shape.cone(0.013, 0.036, 4), shade(SKIN, 0.95), { y: -0.014, z: 0.068, rx: -0.3, ry: 0 });
      both((s) => {
        k.add(covered === "helmet" ? shape.gem(0.0125) : shape.rock(0.0115), 0x221a18, { x: s * 0.026, y: covered === "helmet" ? -0.006 : 0.001, z: 0.0585, s: [0.85, 1.35, 0.5] });
        if (covered !== "helmet") k.add(shape.box(0.026, 0.007, 0.01), HAIR, { x: s * 0.028, y: 0.024, z: 0.06, rz: s * 0.14, ry: s * 0.35 });
        if (covered === "none") k.add(shape.rock(0.014), shade(SKIN, 0.93), { x: s * 0.066, y: -0.01, s: [0.6, 1.2, 0.9] });
      });
      if (covered !== "helmet") k.add(shape.box(0.026, 0.005, 0.008), 0x9c5f49, { y: -0.046, z: 0.052 });
      if (covered !== "none") return;
      // Hair: a cap down to the neck with a parted fringe.
      hair(k, [{ at: [0, -0.055, -0.026], w: 0.05, h: 0.036 }, { at: [0, -0.02, -0.02], w: 0.069, h: 0.052 }, { at: [0, 0.03, -0.01], w: 0.075, h: 0.069 }, { at: [0, 0.062, -0.004], w: 0.062, h: 0.066 }, { at: [0, 0.083, -0.004], w: 0.03, h: 0.034 }], HAIR, 10, [0.004, 0.006], 0.07);
      both((s) => k.add(shape.rock(0.034), s > 0 ? HAIR : shade(HAIR, 1.12), { x: s * 0.026, y: 0.052, z: 0.042, s: [1.05, 0.5, 0.8], rz: s * -0.5 }));
    });
  },

  trunk(k, m, dress, mounted) {
    const { waist, chest, shoulder } = m;
    // The hem flares and is cut into folds; the belt pulls the tunic in.
    const hem = mounted ? waist.y - 0.045 : waist.y - 0.1;
    const skirt = mounted ? [] : [{ at: [0, hem, 0] as V3, w: waist.w * 1.4, h: waist.h * 1.46 }, { at: [0, hem + 0.014, 0] as V3, w: waist.w * 1.37, h: waist.h * 1.42 }];
    const sides = mounted ? 10 : 12;
    k.add(fluted(sweep([...skirt, { at: [0, waist.y - 0.035, 0], w: waist.w * 1.16, h: waist.h * 1.16 }, { at: [0, waist.y, 0], w: waist.w, h: waist.h }, { at: [0, chest.y, 0.003], w: chest.w, h: chest.h }, { at: [0, shoulder.y + 0.004, 0], w: chest.w * 0.96, h: chest.h * 0.86 }, { at: [0, shoulder.y + 0.036, 0], w: 0.04, h: 0.036 }], { sides, ends: ["open", "open"], square: 2.3 }), sides, (y) => (mounted ? 0 : 0.1 * Math.min(1, Math.max(0, (waist.y - 0.012 - y) / 0.088)))), (_x, y) => (y < hem + 0.012 ? CREAM : dress.tunic), { crisp: true });
    k.add(lathe(mounted ? [[1.03, -0.012], [1.03, 0.012]] : [[1, -0.012], [1.07, 0], [1, 0.013]], mounted ? 10 : 12, { square: 2.3, ends: ["open", "open"] }), dress.belt, { y: waist.y, s: [waist.w * 1.05, 1, waist.h * 1.05] });
    if (!mounted) k.add(shape.box(0.03, 0.03, 0.012), GOLD, { y: waist.y, z: waist.h * 1.1, shine: 0.7 });
  },

  hand(k, m, at) {
    fist(k, SKIN, 0.029 * m.unit, at);
  },

  foot(k, m, ankle, knee, dress, mounted) {
    const [x, y, z] = ankle;
    // A tall boot with a turned-down top, and a foot that points a little outwards.
    const top: V3 = [knee[0], knee[1] - 0.004, knee[2]];
    k.add(sweep([{ at: [x, y - 0.012, z], w: 0.027 * m.leg }, ...(mounted ? [] : [{ at: [x + (top[0] - x) * 0.5, y + (top[1] - y) * 0.5, z + (top[2] - z) * 0.5 - 0.004] as V3, w: 0.033 * m.leg }]), { at: top, w: 0.038 * m.leg }], { sides: 6, ends: ["open", 0] }), dress.boots);
    k.group({ x, y: y - 0.04, z, ry: Math.sign(x) * 0.22 }, () => k.add(sweep([{ at: [0, 0.022, -0.03], w: 0.022, h: 0.02 }, { at: [0, 0.025, 0.004], w: 0.028, h: 0.025 }, { at: [0, 0.017, 0.05], w: 0.026, h: 0.017 }], { sides: 6, ends: [0.008, 0.014], square: 2.6, turn: Math.PI / 6 }), shade(dress.boots, 0.85)));
  },
};
