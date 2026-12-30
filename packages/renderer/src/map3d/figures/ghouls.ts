// Ghouls (docs/art/models-3d.md, E): lean grey corpse-eaters, bent so far that their claws nearly touch the ground. They run
// on all fours.
import { type Kit, type Paint, shape } from "../kit";
import { envelope, TAU } from "../motion";
import type { Gait } from "../rig";
import { sheet, sweep, type V3 } from "../shapes";
import { point } from "./body";
import { arm, clawHand, leg, paw, rake } from "./fiends";
import type { Finished } from "./finished";
import { flesh, hide, lock, tone } from "./pelt";
import { both, shade } from "./soldier";

const SKIN = 0xb2bda8;
const DARK = 0x84918f;
const PALE = 0xd6d2b6;
/** Dead skin: slate over the back, waxen below, and hands and feet dark with dirt and old blood. */
const above = hide(DARK, SKIN, PALE);
const dead: Paint = (x, y, z, n) => tone(0x8a6c6c, above(x, y, z, n), (y - 0.03) * 8);
const NAIL = 0xf0e4c0;

const LOPE: Gait = {
  walk: "march",
  strike: "slash",
  own: {
    // Bounds: the arms reach out and pull, then the legs come under the body.
    walk(at, cells, offset) {
      const k = envelope(at, cells, 0.25);
      const a = (at * 1.5 + offset * 0.3) * TAU;
      const reach = (phase: number, by: number): number => -Math.sin(phase) * by * k;
      const fold = (phase: number, by: number): number => Math.max(0, Math.cos(phase)) * by * k;
      return {
        body: { y: (0.02 + Math.sin(a + 0.7) * 0.03) * k, rx: Math.sin(a) * 0.1 * k },
        chest: { rx: (0.2 + Math.sin(a + 0.4) * 0.12) * k },
        head: { rx: (-0.24 - Math.sin(a + 0.2) * 0.12) * k },
        armL: { rx: reach(a, 0.75) - 0.12 * k },
        armR: { rx: reach(a - 0.6, 0.75) - 0.12 * k },
        foreL: { rx: -fold(a, 0.6) },
        foreR: { rx: -fold(a - 0.6, 0.6) },
        legL: { rx: reach(a + Math.PI, 0.6) },
        legR: { rx: reach(a + Math.PI - 0.7, 0.6) },
        shinL: { rx: fold(a + Math.PI, 0.6) },
        shinR: { rx: fold(a + Math.PI - 0.7, 0.6) },
      };
    },
    strike: (p) => rake(p, { high: 2, lean: 0.2, forward: 0.07 }),
    // It lifts its head and sniffs.
    idle(p) {
      const k = envelope(p, 1, 0.3);
      return { chest: { rx: -k * 0.16 }, head: { rx: -k * 0.18 + Math.sin(p * TAU * 3) * 0.06 * k, ry: Math.sin(p * TAU) * 0.45 * k }, armL: { rx: k * 0.1 }, armR: { rx: k * 0.1 } };
    },
  },
};

function head(k: Kit): void {
  k.part("head", [0, 0.415, 0.12], () => k.group({ y: 0.446, z: 0.168, s: 1.18 }, () => {
    k.add(sweep([{ at: [0, -0.042, 0.02], w: 0.036, h: 0.036 }, { at: [0, -0.014, 0.008], w: 0.058, h: 0.06 }, { at: [0, 0.024, -0.006], w: 0.062, h: 0.068 }, { at: [0, 0.056, -0.018], w: 0.042, h: 0.05 }], { sides: 12, ends: [0.004, 0.014] }), (_x, y, z, n) => (n.y > 0.1 && z < 0.045 ? tone(SKIN, DARK, (y + 0.02) * 16) : Math.abs(n.x) > 0.75 && y < 0 ? tone(SKIN, DARK, 0.55) : SKIN));
    // A short muzzle with a wide mouth full of teeth.
    k.add(sweep([{ at: [0, -0.018, 0.03], w: 0.045, h: 0.03 }, { at: [0, -0.022, 0.074], w: 0.033, h: 0.022 }], { sides: 9, ends: ["open", 0.008], square: 2.5 }), (_x, y) => (y < -0.03 ? 0x9c6a62 : SKIN));
    k.add(sweep([{ at: [0, -0.046, 0.026], w: 0.04, h: 0.014 }, { at: [0, -0.044, 0.07], w: 0.029, h: 0.01 }], { sides: 6, ends: ["open", 0.002] }), 0x4a2430);
    k.part("jaw", [0, -0.04, 0.0], () => {
      k.add(sweep([{ at: [0, -0.052, 0.004], w: 0.042, h: 0.018 }, { at: [0, -0.066, 0.066], w: 0.031, h: 0.013 }], { sides: 9, ends: [0.006, 0.008], square: 2.5 }), (_x, y) => (y > -0.055 ? 0x9c6a62 : shade(SKIN, 0.9)));
      for (const x of [-0.022, -0.008, 0.008, 0.022]) k.add(shape.cone(0.0065, 0.022, 3), 0xfff6da, { x, y: -0.05, z: 0.072 - x * x * 20 });
    });
    for (const x of [-0.024, -0.008, 0.008, 0.024]) k.add(shape.cone(0.0065, Math.abs(x) > 0.02 ? 0.03 : 0.02, 3), 0xfff6da, { x, y: -0.044, z: 0.077 - x * x * 22, rx: Math.PI });
    both((s) => {
      k.add(shape.rock(0.0225), 0x4e5a56, { x: s * 0.031, y: 0.013, z: 0.047, s: [1, 0.95, 0.6] });
      k.add(shape.rock(0.0125), 0xe8ff5a, { x: s * 0.031, y: 0.012, z: 0.058, glow: true });
      k.add(sweep([{ at: [s * 0.008, 0.022, 0.066], w: 0.008 }, { at: [s * 0.032, 0.036, 0.06], w: 0.0095 }, { at: [s * 0.056, 0.034, 0.032], w: 0.005 }], { sides: 5, ends: [0.003, 0.003] }), DARK);
      k.add(shape.gem(0.006), 0x4a3a40, { x: s * 0.01, y: -0.008, z: 0.078 });
      // Long torn ears that lie back.
      k.add(point([s * 0.052, 0.006, -0.008], [s * 0.094, 0.034, -0.036], [s * 0.138, 0.072, -0.074], 0.022, { flat: 0.4 }), SKIN);
    });
    // Lank hair, all that is left, falls from the crown over the neck.
    for (const [x, y, z, long] of [[0, 0.066, -0.012, 0.09], [-0.03, 0.054, -0.024, 0.1], [0.03, 0.054, -0.024, 0.1], [-0.044, 0.03, -0.04, 0.085], [0.044, 0.03, -0.04, 0.085], [0.012, 0.045, -0.052, 0.1], [-0.016, 0.043, -0.052, 0.1]] as const) {
      const r = Math.hypot(x, y, z);
      lock(k, { at: [x, y, z], out: [x / r, y / r, z / r] }, { long, w: 0.014, flow: [x * 2, -0.35, -1], lift: 0.08, colour: 0x57525a, tip: 0x7d7a7c });
    }
  }));
}

function build(k: Kit, banner: number): void {
  k.part("chest", [0, 0.215, -0.075], () => {
    const trunk: { at: V3; w: number; h: number }[] = [
      { at: [0, 0.185, -0.088], w: 0.062, h: 0.054 },
      { at: [0, 0.24, -0.086], w: 0.054, h: 0.05 },
      { at: [0, 0.305, -0.056], w: 0.072, h: 0.068 },
      { at: [0, 0.362, 0.004], w: 0.098, h: 0.079 },
      { at: [0, 0.398, 0.066], w: 0.09, h: 0.07 },
      { at: [0, 0.418, 0.128], w: 0.04, h: 0.044 },
    ];
    k.soft((_x, y) => (y - 0.2) / 0.06, () => k.add(flesh(trunk, 10, { sides: 13, ends: [0.02, "open"] }), (_x, _y, _z, n) => { const up = n.y - n.z * 0.6; return up > 0 ? tone(SKIN, DARK, up * 1.5 - 0.2) : tone(SKIN, PALE, -up); }));
    // Shoulder blades push out under the skin.
    both((s) => k.add(flesh([{ at: [s * 0.072, 0.452, 0.052], w: 0.016, h: 0.012 }, { at: [s * 0.062, 0.434, 0.0], w: 0.036, h: 0.024 }, { at: [s * 0.042, 0.386, -0.044], w: 0.012, h: 0.012 }], 5, { sides: 7, ends: [0.012, 0.01] }), tone(SKIN, DARK, 0.6)));
    // Ribs show on both flanks, and the spine along the back.
    both((s) => {
      for (const [y, z, w] of [[0.28, -0.045, 0.072], [0.308, -0.022, 0.081], [0.336, 0.004, 0.092], [0.36, 0.034, 0.097]] as const)
        k.add(sweep([{ at: [s * w * 0.72, y + 0.05, z - 0.038], w: 0.008 }, { at: [s * (w + 0.003), y, z], w: 0.011 }, { at: [s * w * 0.5, y - 0.036, z + 0.046], w: 0.008 }], { sides: 5, ends: ["open", "open"] }), 0xe2dfc4);
    });
    for (const [y, z, t] of [[0.262, -0.142, -1.35], [0.318, -0.126, -1.1], [0.378, -0.082, -0.8], [0.43, -0.022, -0.5], [0.462, 0.046, -0.25]] as const) k.add(shape.cone(0.019, 0.056, 5), 0xe2dfc4, { y, z, rx: t });
    head(k);
    both((s) => arm(k, s, [0.098, 0.38, 0.062], [0.176, 0.262, -0.014], [0.166, 0.148, 0.112], [0.034, 0.036, 0.021, 0.029, 0.016], dead, 8, (at, from) => clawHand(k, s, at, from, { size: 0.034, skin: 0x97877c, claw: NAIL, long: 1.35, spread: 0.42, curl: [0, -0.7, 0.3] }), true));
  });
  both((s) => leg(k, s, [0.052, 0.2, -0.08], [0.1, 0.138, 0.022], [0.092, 0.072, -0.092], [0.094, 0.03, -0.062], [0.042, 0.047, 0.024, 0.028, 0.015], dead, 8, (at) => paw(k, s, at, 0.042, 0x97877c, NAIL), true));
  // A torn cloth round the hips.
  k.add(sweep([{ at: [0, 0.2, -0.086], w: 0.073, h: 0.064 }, { at: [0, 0.23, -0.092], w: 0.064, h: 0.058 }], { sides: 9, ends: ["open", "open"] }), shade(banner, 0.8));
  const flap = (z: number, out: number, long: number): void => {
    const row = (t: number, rag: number): V3[] => [-1, -0.5, 0, 0.5, 1].map((a, i) => [a * (0.056 + t * 0.012), 0.22 - t * long - (i % 2 ? 0 : rag), z + out * (t * 0.5 + 0.1) - Math.abs(a) * out * 0.5]);
    k.add(sheet([row(1, 0.03), row(0.5, 0), row(0, 0)], 0.004), banner);
  };
  flap(-0.028, 0.05, 0.11);
  flap(-0.142, -0.05, 0.12);
}

export const ghouls: Finished = { gait: LOPE, build };
