// Werewolves (docs/art/models-3d.md, E): upright wolves with a heavy mane over the shoulders, great claws and a bushy tail.
import { type Kit, shape } from "../kit";
import { curve, envelope, TAU } from "../motion";
import type { Gait } from "../rig";
import { sweep, type V3 } from "../shapes";
import { arm, clawHand, leg, paw, rake } from "./fiends";
import type { Finished } from "./finished";
import { flesh, hide, lock, spot, tone } from "./pelt";
import { both } from "./soldier";

const FUR = 0xa38b7a;
const DARK = 0x64544f;
const PALE = 0xe0cdb2;
/** Dark along the back, pale below and on the breast. */
const coat = hide(DARK, FUR, PALE, 0.5);
const CLAW = 0xf3e8cc;

const PROWL: Gait = {
  walk: "march",
  strike: "slash",
  own: {
    // Long springing strides, bent forward, the arms swinging low.
    walk(at, cells, offset) {
      const k = envelope(at, cells, 0.25);
      const a = (at * 1.25 + offset * 0.25) * TAU;
      const s = Math.sin(a) * k;
      const lift = (phase: number): number => Math.max(0, Math.cos(phase)) * k;
      return {
        body: { y: Math.abs(Math.cos(a)) * 0.04 * k, rx: 0.2 * k },
        chest: { ry: s * 0.22, rx: 0.08 * k },
        head: { ry: -s * 0.16, rx: -0.22 * k },
        legL: { rx: -s * 0.85 - 0.1 * k },
        legR: { rx: s * 0.85 - 0.1 * k },
        shinL: { rx: lift(a) * 0.8 },
        shinR: { rx: lift(a + Math.PI) * 0.8 },
        armL: { rx: s * 0.6 + 0.2 * k },
        armR: { rx: -s * 0.6 + 0.2 * k },
        tail: { rx: 0.35 * k, ry: s * 0.3 },
      };
    },
    strike: (p) => rake(p, { high: 1.9, lean: 0.3, forward: 0.09 }),
    // It throws back its head and howls.
    idle(p) {
      const up = curve(p, [[0, 0], [0.3, 1], [0.7, 1], [1, 0]]);
      return { chest: { rx: -up * 0.22 }, head: { rx: -up * 0.75 }, jaw: { rx: up * 0.4 }, armL: { rx: up * 0.35, rz: up * 0.25 }, armR: { rx: up * 0.35, rz: -up * 0.25 }, tail: { ry: Math.sin(p * TAU) * 0.3 * up } };
    },
  },
};

function build(k: Kit): void {
  k.part("chest", [0, 0.32, -0.03], () => {
    k.soft((_x, y) => (y - 0.29) / 0.08, () => k.add(sweep([{ at: [0, 0.27, -0.035], w: 0.07, h: 0.064 }, { at: [0, 0.36, -0.02], w: 0.074, h: 0.068 }, { at: [0, 0.46, 0.01], w: 0.122, h: 0.098 }, { at: [0, 0.545, 0.03], w: 0.128, h: 0.092 }, { at: [0, 0.61, 0.06], w: 0.066, h: 0.066 }], { sides: 9, ends: [0.02, "open"] }), (_x, _y, _z, n) => (n.z > 0 ? tone(FUR, PALE, n.z * 1.6 - 0.6) : tone(FUR, DARK, -n.z * 1.3 - 0.2))));
    // The mane: two collars of long locks fall over shoulders and back, a crest runs down to the hips, and a ruff hangs before the breast.
    const collar = [{ at: [0, 0.47, 0.0] as V3, w: 0.118, h: 0.096 }, { at: [0, 0.555, 0.025] as V3, w: 0.118, h: 0.09 }, { at: [0, 0.625, 0.062] as V3, w: 0.068, h: 0.066 }];
    const hair = (t: number, turn: number, long: number, w: number, c: number): void => {
      const p = spot(collar, t, turn);
      lock(k, p, { long, w, flow: [p.out[0] * 0.5, -1, p.out[2] * 0.6], lift: 0.42, colour: c, tip: tone(c, FUR, 0.45) });
    };
    for (let i = 0; i < 9; i++) hair(0.45, Math.PI / 2 + (i - 4) * 0.42, 0.135 - Math.abs(i - 4) * 0.007, 0.036, DARK);
    for (let i = 0; i < 8; i++) hair(0.92, Math.PI / 2 + (i - 3.5) * 0.44, 0.13, 0.034, tone(DARK, FUR, 0.18));
    for (const [y, z] of [[0.45, -0.085], [0.375, -0.088]] as const) lock(k, { at: [0, y, z], out: [0, 0, -1] }, { long: 0.11, w: 0.034, flow: [0, -1, -0.2], lift: 0.35, colour: DARK });
    for (const [x, y, z] of [[-0.05, 0.57, 0.108], [0.05, 0.57, 0.108], [0, 0.55, 0.12]] as const) lock(k, { at: [x, y, z], out: [x * 3, 0, 1] }, { long: 0.115, w: 0.03, flow: [-x, -1, 0], lift: 0.22, colour: PALE });

    k.part("head", [0, 0.6, 0.06], () => k.group({ y: 0.665, z: 0.13, s: 1.42 }, () => {
      k.add(sweep([{ at: [0, -0.02, -0.056], w: 0.048, h: 0.05 }, { at: [0, 0.004, -0.004], w: 0.064, h: 0.057 }, { at: [0, 0.002, 0.036], w: 0.045, h: 0.042 }, { at: [0, -0.01, 0.072], w: 0.028, h: 0.025 }, { at: [0, -0.012, 0.112], w: 0.023, h: 0.019 }], { sides: 8, ends: ["open", 0.006] }), (_x, y, z) => (z > 0.02 && y < 0.008 ? PALE : tone(FUR, DARK, (y - 0.012) * 18)));
      k.add(shape.rock(0.0135), 0x3a3030, { y: 0.002, z: 0.117 });
      k.part("jaw", [0, -0.03, 0.01], () => k.group({ rx: 0.22 }, () => {
        k.add(sweep([{ at: [0, -0.042, 0.02], w: 0.032, h: 0.016 }, { at: [0, -0.038, 0.098], w: 0.017, h: 0.01 }], { sides: 5, ends: [0.004, 0.006] }), PALE);
        both((s) => k.add(shape.cone(0.006, 0.024, 3), 0xfffaf0, { x: s * 0.012, y: -0.022, z: 0.092 }));
      }));
      k.add(shape.box(0.03, 0.006, 0.07), 0x8a3036, { y: -0.034, z: 0.062, rx: 0.1 });
      both((s) => {
        k.add(shape.cone(0.0068, 0.028, 3), 0xfffaf0, { x: s * 0.017, y: -0.036, z: 0.1, rx: Math.PI });
        k.add(shape.rock(0.014), 0xff5a35, { x: s * 0.034, y: 0.021, z: 0.042, s: [0.9, 0.8, 0.9], glow: true });
        k.add(sweep([{ at: [s * 0.012, 0.026, 0.05], w: 0.01 }, { at: [s * 0.036, 0.04, 0.043], w: 0.011 }, { at: [s * 0.06, 0.042, 0.016], w: 0.005 }], { sides: 4, ends: ["open", "open"] }), DARK);
        // Tall ears, laid back a little, pink within.
        k.add(sweep([{ at: [s * 0.042, 0.035, -0.02], w: 0.025, h: 0.014 }, { at: [s * 0.058, 0.078, -0.028], w: 0.023, h: 0.01 }, { at: [s * 0.066, 0.132, -0.05], w: 0.002, h: 0.002 }], { sides: 5, ends: ["open", "open"], turn: -Math.PI / 2 }), (_x, _y, _z, n) => (n.z > 0.5 ? 0x9c7468 : DARK));
        // Long fur on the cheeks.
        for (const [y, z] of [[0.004, 0.012], [-0.026, 0.016]] as const) lock(k, { at: [s * 0.054, y, z], out: [s, 0, 0.2] }, { long: 0.075, w: 0.02, flow: [s * 0.3, -0.5, -1], lift: 0.4, colour: y > 0 ? FUR : PALE });
      });
    }));
    both((s) => arm(k, s, [0.132, 0.535, 0.025], [0.206, 0.41, -0.006], [0.198, 0.295, 0.098], [0.054, 0.054, 0.033, 0.045, 0.026], coat, 6, (at, from) => clawHand(k, s, at, from, { size: 0.044, skin: DARK, claw: CLAW, long: 1.05, spread: 0.5, curl: [0, -0.5, 0.6], sides: 3 }), true));
  });
  both((s) => leg(k, s, [0.066, 0.3, -0.03], [0.104, 0.2, 0.05], [0.098, 0.1, -0.072], [0.1, 0.035, -0.022], [0.06, 0.066, 0.036, 0.037, 0.022], coat, 6, (at) => paw(k, s, at, 0.05, DARK, CLAW, { sides: 5 }), true));
  k.part("tail", [0, 0.3, -0.08], () => k.soft((_x, _y, z) => (-0.06 - z) / 0.06, () => {
    // A brush: thick in the middle, its hair standing off behind, a pale tip.
    k.add(flesh([{ at: [0, 0.3, -0.07], w: 0.026 }, { at: [0.01, 0.245, -0.13], w: 0.046 }, { at: [0.03, 0.215, -0.215], w: 0.05 }, { at: [0.055, 0.25, -0.29], w: 0.034 }, { at: [0.07, 0.31, -0.33], w: 0.003 }], 7, { sides: 6, ends: ["open", "open"] }), (_x, _y, z, n) => (z < -0.27 ? PALE : tone(FUR, DARK, n.y * 0.9 + 0.2)));
    for (const [x, y, z, a] of [[0.01, 0.285, -0.15, 1], [0.012, 0.2, -0.17, -1], [0.036, 0.262, -0.23, 1], [0.045, 0.18, -0.24, -1]] as const) lock(k, { at: [x, y, z], out: [0, a, 0] }, { long: 0.08, w: 0.026, flow: [0.2, 0.2, -1], lift: 0.4, colour: a > 0 ? DARK : FUR });
  }));
}

export const werewolves: Finished = { gait: PROWL, build, plain: true };
