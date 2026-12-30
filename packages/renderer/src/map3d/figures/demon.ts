// The Demon (docs/art/models-3d.md, E): a squat bright red brute with ivory horns, leather wings, big claws and a forked tail.
// Its lord (demon-lord.ts) is far taller, dark, armed and crowned with fire.
import { type Kit, type Paint, shape } from "../kit";
import type { Gait } from "../rig";
import { lathe, sweep } from "../shapes";
import { arm, batWing, clawHand, leg, paw, rake, tint } from "./fiends";
import type { Finished } from "./finished";
import { both, shade } from "./soldier";

const SKIN = 0xe4553a;
const BACK = 0xc23c30;
const BELLY = 0xf2a765;
const HORN = 0xf4e8c8;
const CLAW = 0xf4e8c8;

const hide: Paint = (_x, _y, _z, n) => tint(SKIN, BACK, (-n.z + n.y * 0.25 - 0.3) * 1.3);

/** Arms and legs darken towards the claws. */
const limb: Paint = (x, y, _z, n) => tint(BACK, tint(SKIN, BACK, (-n.z + n.y * 0.25 - 0.3) * 1.3), Math.abs(x) > 0.17 ? (y - 0.3) * 9 : (y - 0.04) * 8);

const FLY: Gait = { walk: "hover", strike: "slash", own: { strike: (p) => rake(p, { high: 1.7, lean: 0.34, forward: 0.1 }) } };

function build(k: Kit): void {
  k.part("chest", [0, 0.32, 0], () => {
    k.soft((_x, y) => (y - 0.27) / 0.09, () => k.add(sweep([{ at: [0, 0.235, -0.02], w: 0.084, h: 0.074 }, { at: [0, 0.3, -0.004], w: 0.102, h: 0.09 }, { at: [0, 0.38, 0.008], w: 0.118, h: 0.098 }, { at: [0, 0.465, 0.014], w: 0.158, h: 0.106 }, { at: [0, 0.525, 0.014], w: 0.146, h: 0.088 }, { at: [0, 0.57, 0.03], w: 0.07, h: 0.066 }], { sides: 16, ends: [0.03, 0.01], square: 2.2 }), hide));
    // The broad muscles of the back.
    both((s) => k.add(shape.ball(0.06, 9), BACK, { x: s * 0.062, y: 0.465, z: -0.062, s: [0.95, 1.05, 0.62], rz: s * 0.35 }));
    // Plates down the belly.
    k.soft((_x, y) => (y - 0.27) / 0.09, () => {
      for (const [y, z, w] of [[0.262, 0.012, 0.056], [0.312, 0.022, 0.066], [0.364, 0.03, 0.07]] as const) k.add(sweep([{ at: [0, y - 0.022, z], w, h: 0.074 }, { at: [0, y + 0.02, z + 0.002], w: w * 1.06, h: 0.082 }], { sides: 10, ends: ["open", 0.006] }), y > 0.3 && y < 0.35 ? BELLY : shade(BELLY, 0.92));
      both((s) => k.add(shape.ball(0.056, 9), SKIN, { x: s * 0.056, y: 0.452, z: 0.082, s: [1.05, 0.72, 0.6] }));
    });
    // Spikes down the back.
    for (const [y, z] of [[0.545, -0.06], [0.48, -0.09], [0.41, -0.088], [0.34, -0.09]] as const) k.add(shape.cone(0.02, 0.07, 4), HORN, { y, z: z - 0.018, rx: -1.35, facet: true });

    k.part("head", [0, 0.555, 0.04], () => k.group({ y: 0.624, z: 0.075, s: 1.34 }, () => {
      // A broad head, jaw forward, two tusks.
      k.add(sweep([{ at: [0, -0.036, 0.004], w: 0.058, h: 0.054 }, { at: [0, -0.008, 0], w: 0.067, h: 0.06 }, { at: [0, 0.028, -0.006], w: 0.062, h: 0.058 }, { at: [0, 0.054, -0.01], w: 0.04, h: 0.042 }], { sides: 12, ends: ["open", 0.01] }), hide);
      k.add(sweep([{ at: [0, -0.034, 0.03], w: 0.046, h: 0.036 }, { at: [0, -0.012, 0.034], w: 0.044, h: 0.032 }], { sides: 9, ends: [0, 0.006], square: 2.4 }), SKIN);
      k.add(sweep([{ at: [0, -0.044, 0.028], w: 0.05, h: 0.036 }, { at: [0, -0.032, 0.03], w: 0.048, h: 0.037 }], { sides: 9, ends: [0, 0], square: 2.4 }), 0x4a1512);
      k.part("jaw", [0, -0.04, -0.01], () => {
        k.add(sweep([{ at: [0, -0.072, 0.026], w: 0.038, h: 0.03 }, { at: [0, -0.052, 0.024], w: 0.056, h: 0.046 }, { at: [0, -0.041, 0.022], w: 0.057, h: 0.047 }], { sides: 10, ends: [0.006, 0], square: 2.4 }), shade(SKIN, 0.9));
        both((s) => k.add(sweep([{ at: [s * 0.032, -0.046, 0.062], w: 0.0105 }, { at: [s * 0.037, -0.022, 0.072], w: 0.008 }, { at: [s * 0.033, 0.002, 0.07], w: 0.001 }], { sides: 5, ends: ["open", "open"] }), 0xfffaf0));
        for (const x of [-0.013, 0, 0.013]) k.add(shape.cone(0.0055, 0.015, 3), 0xfffaf0, { x, y: -0.036, z: 0.067 });
      });
      both((s) => {
        k.add(shape.rock(0.0165), 0x5a1612, { x: s * 0.03, y: 0.013, z: 0.05, s: [1.2, 0.85, 0.5] });
        k.add(shape.ball(0.012, 7), 0xffe04a, { x: s * 0.03, y: 0.012, z: 0.0565, s: [1.2, 0.8, 0.6], rz: s * 0.35, glow: true });
        k.add(sweep([{ at: [s * 0.004, 0.02, 0.063], w: 0.0095 }, { at: [s * 0.032, 0.034, 0.058], w: 0.012 }, { at: [s * 0.06, 0.036, 0.03], w: 0.006 }], { sides: 5, ends: [0.004, 0.004] }), BACK);
        k.add(shape.gem(0.006), 0x4a1512, { x: s * 0.01, y: -0.013, z: 0.068 });
        // Short thick horns, out and up.
        k.add(sweep([{ at: [s * 0.042, 0.032, -0.002], w: 0.024 }, { at: [s * 0.088, 0.054, 0], w: 0.021 }, { at: [s * 0.116, 0.1, 0.004], w: 0.013 }, { at: [s * 0.112, 0.146, 0.01], w: 0.001 }], { sides: 8, ends: ["open", "open"] }), (_x, y) => (y < 0.05 ? shade(HORN, 0.72) : HORN), { shine: 0.25 });
        k.add(sweep([{ at: [s * 0.058, -0.006, -0.006], w: 0.019, h: 0.009 }, { at: [s * 0.108, 0.004, -0.036], w: 0.002, h: 0.002 }], { sides: 5, ends: ["open", "open"], side: [0, 1, 0] }), SKIN);
      });
    }));
    both((s) => {
      arm(k, s, [0.155, 0.505, 0.014], [0.258, 0.395, -0.002], [0.262, 0.33, 0.14], [0.064, 0.064, 0.04, 0.057, 0.032], limb, 10, (at, from) => clawHand(k, s, at, from, { size: 0.056, skin: BACK, claw: CLAW, long: 1.0, spread: 0.6, curl: [0, -0.7, 0.2], sides: 5 }), true);
      batWing(k, s, { root: [0.07, 0.5, -0.075], elbow: [0.215, 0.665, -0.15], wrist: [0.32, 0.79, -0.13], tips: [[0.57, 0.83, -0.18], [0.6, 0.62, -0.24], [0.5, 0.42, -0.28], [0.31, 0.32, -0.25]], foot: [0.06, 0.32, -0.08], bone: BACK, inner: 0x9c3a30, outer: 0xf0904e, thick: 0.021, cut: 0.22, cols: 7, rows: 5, sides: 7, claw: HORN });
    });
  });
  both((s) => leg(k, s, [0.074, 0.25, -0.01], [0.122, 0.17, 0.06], [0.114, 0.1, -0.052], [0.116, 0.05, -0.02], [0.068, 0.074, 0.043, 0.046, 0.029], limb, 10, (at) => paw(k, s, at, 0.058, BACK, CLAW, { sides: 8 }), true));
  // The tail curls round to its left, so that it shows from the front.
  k.part("tail", [0, 0.25, -0.07], () => {
    k.soft((_x, _y, z) => (-0.05 - z) / 0.08, () => k.add(sweep([{ at: [0, 0.25, -0.06], w: 0.042 }, { at: [0.02, 0.19, -0.15], w: 0.034 }, { at: [0.09, 0.15, -0.23], w: 0.027 }], { sides: 8, ends: ["open", "open"] }), hide));
    k.part("tailEnd", [0.09, 0.15, -0.23], () => {
      k.add(sweep([{ at: [0.09, 0.15, -0.23], w: 0.027 }, { at: [0.19, 0.15, -0.25], w: 0.021 }, { at: [0.27, 0.21, -0.22], w: 0.016 }, { at: [0.29, 0.28, -0.19], w: 0.012 }], { sides: 8, ends: ["open", "open"] }), hide);
      k.group({ x: 0.291, y: 0.29, z: -0.187, rx: 0.3 }, () => k.add(lathe([[0.012, -0.01], [0.044, 0.004], [0.022, 0.05], [0.002, 0.095]], 4, { ends: [0, "open"] }), BACK, { s: [1, 1, 0.4], facet: true }));
    });
  });
}

export const demon: Finished = { gait: FLY, build, plain: true, wide: true, lift: 0.14 };
