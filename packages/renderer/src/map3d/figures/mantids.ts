// Mantids (docs/art/models-3d.md, A): insect people on two legs. The upper pair of arms holds what the set gives them, the
// lower pair is held ready before the body. A wasp waist, an abdomen behind, feelers and big eyes.
import { shape } from "../kit";
import { elbow, type Ring, sweep, type V3 } from "../shapes";
import { BARE_HEAD, belt, eye, inHead, point } from "./body";
import { apron } from "./sets-arms";
import { both, fist, limb, type Race, shade } from "./soldier";

const SHELL = 0xb0682e;
const DARK = 0x74421f;
const PALE = 0xe6b465;
const AMBER = 0xffc93c;

export const MANTIDS: Race = {
  m: {
    unit: 1.04,
    hip: { x: 0.044, y: 0.232 },
    thigh: 0.102,
    shin: 0.093,
    shoulder: { x: 0.106, y: 0.408, z: 0.01 },
    upper: 0.096,
    fore: 0.094,
    head: { y: 0.506, z: 0.045, r: 0.07 },
    chest: { y: 0.366, w: 0.096, h: 0.078 },
    waist: { y: 0.278, w: 0.046, h: 0.044 },
    arm: 0.8,
    leg: 0.8,
    lean: 0.01,
  },
  skin: SHELL,
  cloth: { legs: DARK, boots: SHELL, belt: 0x6a4a34 },
  wears: { sleeve: SHELL, cuff: DARK },
  gear: { steel: 0xb8925c, darkSteel: 0x80602f, mail: 0x9a7848, blade: 0xe2cfa4, gold: PALE, wood: 0x9a7448, shine: 0.7 },

  head(k, m) {
    inHead(k, m, () => {
      // Wide above, narrow below.
      k.add(sweep([{ at: [0, -0.078, 0.026], w: 0.02, h: 0.02 }, { at: [0, -0.04, 0.014], w: 0.042, h: 0.045 }, { at: [0, 0.01, 0], w: 0.066, h: 0.059 }, { at: [0, 0.05, -0.008], w: 0.05, h: 0.05 }], { sides: 8, ends: [0.006, 0.014] }), (_x, y) => (y < -0.05 ? DARK : SHELL), { shine: 0.35 });
      k.add(sweep([{ at: [0, -0.13, -0.02], w: 0.026 }, { at: [0, -0.03, -0.012], w: 0.03 }], { sides: 6, ends: ["open", "open"] }), DARK);
      both((s) => {
        k.add(shape.rock(0.031), AMBER, { x: s * 0.05, y: -0.002, z: 0.034, s: [0.75, 1.15, 0.95], rz: -s * 0.3, shine: 0.5 });
        eye(k, s, [0.06, -0.004, 0.056], 0x2a1608, 0.01);
        // Jaws like pincers.
        k.add(point([s * 0.024, -0.066, 0.036], [s * 0.043, -0.092, 0.07], [s * 0.006, -0.108, 0.094], 0.013, { full: 0.85 }), PALE);
        // Feelers with a knob.
        k.add(sweep([{ at: [s * 0.022, 0.044, 0.03], w: 0.0075 }, { at: [s * 0.05, 0.134, 0.034], w: 0.0065 }, { at: [s * 0.088, 0.17, 0.088], w: 0.0065 }, { at: [s * 0.098, 0.17, 0.108], w: 0.015 }], { sides: 4, ends: ["open", 0.012] }), (_x, _y, z) => (z > 0.095 ? AMBER : DARK));
      });
    });
  },
  trunk(k, m, dress, mounted) {
    const { waist, chest, shoulder, unit: u, lean = 0 } = m;
    // Chest shell in a vest of the owner's colour, a collar of shell; a short kilt.
    const hem = mounted ? waist.y - 0.04 : waist.y - 0.085 * u;
    k.add(sweep([...(mounted ? [] : [{ at: [0, hem - 0.004, 0] as V3, w: waist.w * 2.12, h: waist.h * 2.15 }]), { at: [0, hem + 0.012, 0], w: waist.w * 2.02, h: waist.h * 2.05 }, { at: [0, waist.y - 0.01, 0], w: waist.w, h: waist.h }, { at: [0, waist.y + 0.02, 0.004], w: waist.w * 1.05, h: waist.h * 1.05 }, { at: [0, chest.y, lean + 0.004], w: chest.w, h: chest.h }, { at: [0, shoulder.y - 0.004, lean], w: chest.w * 0.99, h: chest.h * 0.92 }, { at: [0, shoulder.y + 0.036 * u, lean * 1.4], w: 0.036, h: 0.034 }], { sides: 10, ends: ["open", "open"], square: 2.3 }), (_x, y) => (y > shoulder.y - 0.004 ? SHELL : !mounted && y < hem + 0.012 ? PALE : dress.tunic), { crisp: true });
    belt(k, m, dress.belt, 8, mounted ? undefined : PALE);
  },
  hand: (k, m, at) => fist(k, DARK, 0.026 * m.unit, at),
  foot(k, m, ankle, knee) {
    // A thin shin with a spur at the knee; two long toes.
    const [x, y, z] = ankle;
    const u = m.unit;
    k.add(sweep([{ at: [x, y - 0.03 * u, z], w: 0.013 }, { at: [x + (knee[0] - x) * 0.6, y + (knee[1] - y) * 0.6, z + (knee[2] - z) * 0.6], w: 0.025 }, { at: [knee[0], knee[1] + 0.008, knee[2] + 0.004], w: 0.02 }], { sides: 6, ends: ["open", 0.016] }), SHELL, { shine: 0.3 });
    for (const a of [-0.42, 0.42]) k.add(sweep([{ at: [x, y - 0.012 * u, z - 0.012], w: 0.013, h: 0.013 }, { at: [x + Math.sin(a) * 0.032, y - 0.022 * u, z + 0.03], w: 0.0125, h: 0.014 }, { at: [x + Math.sin(a) * 0.075, y - 0.038 * u, z + 0.074], w: 0.002 }], { sides: 5, ends: [0.012, "open"] }), DARK);
  },
  extra(k, m, _dress, twist) {
    const u = m.unit;
    // The abdomen: banded, its tip turned down.
    k.part("tail", [0, m.waist.y - 0.01, -0.03], () => {
      const rings: Ring[] = [{ at: [0, 0.262 * u, -0.026], w: 0.03 }, { at: [0, 0.264 * u, -0.08], w: 0.061 }, { at: [0, 0.228 * u, -0.143], w: 0.067 }, { at: [0, 0.172 * u, -0.19], w: 0.048 }, { at: [0, 0.118 * u, -0.215], w: 0.01 }];
      k.add(sweep(rings, { sides: 8, ends: ["open", "open"] }), (_x, y, z) => ((z > -0.075 && y < 1) || (z < -0.108 && z > -0.163) ? SHELL : shade(PALE, 0.85)), { shine: 0.35 });
    });
    k.group({ ry: twist * 0.6 }, () => both((s) => {
      const from: V3 = [s * m.chest.w * 0.86, m.chest.y - 0.028, 0.02];
      const { mid, end } = elbow(from, [s * 0.062, m.waist.y + 0.012, 0.145], 0.085, 0.085, [s, -0.6, -0.1]);
      limb(k, from, mid, [[-0.1, 0.021], [1.05, 0.018]], SHELL, 0.2, 5);
      limb(k, mid, end, [[-0.08, 0.019], [1, 0.014]], DARK, 0, 5);
      k.add(point(end, [end[0] - s * 0.014, end[1] + 0.008, end[2] + 0.026], [end[0] - s * 0.036, end[1] + 0.004, end[2] + 0.05], 0.014), DARK);
    }));
  },

  own: { spearmen: BARE_HEAD, engineers: { leg: (k, f, side) => apron(k, f, side, 2.75) } },
};
