// Drakes (docs/art/models-3d.md, A): scaled people with a horned snout, a tail and small wings. They fly in every view, so
// they get a gait of their own (`hover`), and the renderer lifts them.
import { type Paint, shape } from "../kit";
import { lathe, sheet, sweep, type V3 } from "../shapes";
import { BARE_HEAD, bareFoot, eye, inHead, mix, neck, point, tail, tunic } from "./body";
import { both, CREAM, DARK_LEATHER, fist, LEATHER, type Race, shade, spike, WOOD } from "./soldier";

const SCALE = 0x45b096;
const BELLY = 0xcfe0a4;
const WING = 0xf4ac68;
const HORN = 0xf0e4c4;

/** Darker scales in patches on the arms and thighs. */
const scaled = (x: number, y: number, z: number): number => (Math.sin(x * 70 + 2) * Math.sin(y * 62) * Math.sin(z * 75 + 1) > 0.1 ? shade(SCALE, 0.72) : SCALE);
/** The skin of a wing: light at the bones, darker and redder towards the hem. */
const webbed = (from: V3, reach: number): Paint => (x, y, z) => { const t = Math.min(1, Math.hypot(Math.abs(x) - Math.abs(from[0]), y - from[1], z - from[2]) / reach); return (shade(WING, 1.04 - t * 0.2) & 0xff0000) | (shade(WING, 1.04 - t * 0.42) & 0xff00) | (shade(WING, 1 - t * 0.5) & 0xff); };

export const DRAKES: Race = {
  m: {
    unit: 1.04,
    hip: { x: 0.048, y: 0.21 },
    thigh: 0.09,
    shin: 0.081,
    shoulder: { x: 0.103, y: 0.382, z: 0.008 },
    upper: 0.09,
    fore: 0.088,
    head: { y: 0.482, z: 0.034, r: 0.066 },
    chest: { y: 0.338, w: 0.096, h: 0.07 },
    waist: { y: 0.258, w: 0.07, h: 0.056 },
    arm: 1.05,
    leg: 1.12,
    lean: 0.008,
  },
  skin: SCALE,
  coat: scaled,
  cloth: { legs: SCALE, boots: SCALE, belt: 0x7a4a2e },
  wears: { sleeve: SCALE, cuff: SCALE },
  gear: { steel: 0xc79a58, darkSteel: 0x8a6438, mail: 0xb08a54, gold: 0xf0cf7a, shine: 0.95 },
  walk: "hover",

  head(k, m, covered) {
    inHead(k, m, () => {
      k.add(sweep([{ at: [0, -0.066, -0.004], w: 0.036, h: 0.036 }, { at: [0, -0.026, 0], w: 0.056, h: 0.056 }, { at: [0, 0.02, 0], w: 0.06, h: 0.061 }, { at: [0, 0.052, -0.004], w: 0.046, h: 0.05 }], { sides: covered === "helmet" ? 6 : 8, ends: [0.004, 0.012] }), (_x, y, z) => (y < -0.05 && z > 0 ? BELLY : y > 0.04 ? shade(SCALE, 0.8) : SCALE));
      if (covered !== "helmet") neck(k, SCALE, 0.036);
      // Snout over a pale jaw, a horn on the nose.
      k.add(sweep([{ at: [0, -0.012, 0.03], w: 0.05, h: 0.038 }, { at: [0, -0.02, 0.082], w: 0.037, h: 0.027 }, { at: [0, -0.024, 0.126], w: 0.029, h: 0.022 }], { sides: 6, ends: ["open", 0.01], square: 2.5 }), (_x, _y, _z, n) => (n.y < -0.3 ? BELLY : SCALE));
      k.add(spike(0.012, 0.04), HORN, { y: 0.008, z: 0.118, rx: 0.35, shine: 0.3 });
      both((s) => {
        eye(k, s, [0.046, 0.006, 0.046], 0xffd23c, 0.0135, covered === "helmet");
        k.add(shape.gem(0.008), 0x1c1a10, { x: s * 0.049, y: 0.006, z: 0.0545, s: [0.7, 1.7, 0.6] });
        // Horns swept back, and a fin on each cheek.
        k.add(point([s * 0.034, 0.04, -0.012], [s * 0.056, 0.076, -0.07], [s * 0.066, 0.13, -0.13], 0.017, { sides: 5, side: [1, 0, 0], full: 0.75 }), HORN, { shine: 0.3 });
        const root: V3 = [s * 0.05, -0.014, 0];
        k.add(sheet([[[s * 0.048, 0.022, -0.008], [s * 0.05, 0.008, -0.002], root, [s * 0.05, -0.036, 0.002], [s * 0.046, -0.054, 0.004]], [[s * 0.098, 0.058, -0.062], [s * 0.088, 0.018, -0.044], [s * 0.112, 0.0, -0.066], [s * 0.086, -0.036, -0.036], [s * 0.09, -0.07, -0.046]]], 0.004), webbed(root, 0.08));
      });
    });
  },
  trunk(k, m, dress, mounted) {
    tunic(k, m, dress, mounted, { drop: 0.076, trim: 0xf0cf7a, buckle: 0xf0cf7a, torn: 0.014 });
  },
  hand: (k, m, at) => fist(k, shade(SCALE, 0.88), 0.029 * m.unit, at),
  foot: (k, m, ankle, knee) => bareFoot(k, m, ankle, knee, SCALE, { claw: HORN }),
  extra(k, m, _dress, twist) {
    const u = m.unit;
    tail(k, [[0, m.hip.y + 0.012, -0.036], [0, 0.17 * u, -0.1], [0, 0.125 * u, -0.17], [0.012, 0.12 * u, -0.235], [0.02, 0.15 * u, -0.3], [0.022, 0.196 * u, -0.34]], 0.042 * u, (_x, y, z, n) => (z < -0.3 && y > 0.15 ? WING : n.y < -0.5 ? BELLY : SCALE), 5);
    k.group({ ry: twist * 0.7 }, () => both((s) => {
      const at = (x: number, y: number, z: number): V3 => [s * x, m.shoulder.y + y, z];
      const root = at(0.038, -0.012, -0.05);
      const elbow = at(0.125, 0.085, -0.125);
      const wrist = at(0.185, 0.215, -0.105);
      const tips = [at(0.345, 0.225, -0.15), at(0.325, 0.045, -0.19), at(0.205, -0.075, -0.195)];
      const foot = at(0.03, -0.12, -0.075);
      k.part(s > 0 ? "wingL" : "wingR", root, () => {
        k.add(sweep([{ at: root, w: 0.021 }, { at: elbow, w: 0.0135 }, { at: wrist, w: 0.012 }], { sides: 5, ends: ["open", 0.006], side: [0, 0, 1] }), SCALE);
        // The skin of the inner wing, its hem cut in an arc.
        k.soft((x) => (Math.abs(x) - 0.03) / 0.09, () => k.add(sheet([[wrist, mix(wrist, elbow, 0.5), elbow, root], [tips[2]!, at(0.135, -0.02, -0.17), at(0.095, -0.075, -0.13), foot]], 0.004), webbed(elbow, 0.2)));
        k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
          const cut = (a: V3, b: V3): V3 => mix(mix(a, b, 0.5), wrist, 0.24);
          k.add(sheet([[wrist, wrist, wrist, wrist, wrist], [tips[0]!, cut(tips[0]!, tips[1]!), tips[1]!, cut(tips[1]!, tips[2]!), tips[2]!]], 0.004), webbed(wrist, 0.3));
          for (const tip of tips) k.add(sweep([{ at: wrist, w: 0.009 }, { at: tip, w: 0.003 }], { sides: 3, ends: ["open", "open"], side: [0, 0, 1] }), SCALE);
          k.add(spike(0.01, 0.05), HORN, { x: wrist[0], y: wrist[1] + 0.026, z: wrist[2] + 0.004 });
        });
      });
    }));
  },

  before: { before: "breathe", mouths: ["head"] },
  own: {
    spearmen: BARE_HEAD,
    bowmen: {
      ...BARE_HEAD,
      // The quiver hangs at the hip, clear of the wings.
      chest(k, { m }) {
        k.group({ x: -m.waist.w * 1.25, y: m.waist.y - 0.016, z: 0.004, rx: -0.5, rz: 0.12, s: m.unit * 0.85 }, () => {
          k.add(lathe([[0.024, -0.095], [0.034, 0.07]], 7), LEATHER);
          k.add(lathe([[0.037, 0.054], [0.037, 0.074]], 7, { ends: ["open", 0] }), DARK_LEATHER);
          for (const [x, z, colour] of [[-0.014, 0.006, 0xc8402f], [0.012, -0.006, CREAM]] as const) k.add(shape.box(0.005, 0.05, 0.005), WOOD, { x, y: 0.09, z }).add(shape.box(0.026, 0.044, 0.006), colour, { x, y: 0.126, z, ry: 0.5 });
        });
      },
    },
  },
};
