// Shadow Demons (docs/art/models-3d.md, E): horned demons of violet smoke that end in a trail instead of legs, with ragged
// wings and a ball of dark fire between the hands.
import { type Kit, type Paint, shape } from "../kit";
import { curve, envelope, LOOSE, TAU } from "../motion";
import type { Gait, Pose } from "../rig";
import { sweep, type V3 } from "../shapes";
import { arm, batWing, clawHand, rake, tint } from "./fiends";
import type { Finished } from "./finished";
import { flesh } from "./pelt";
import { both } from "./soldier";

const SMOKE = 0x8464c0;
const DEEP = 0x553c8c;
const PALE = 0xcdb4f4;
const FIRE = 0xe58bff;

/** A dark body that thins out to pale smoke at the end of the trail; its edges catch a cold light. */
const smoke: Paint = (_x, y, z, n) => tint(tint(tint(SMOKE, DEEP, 0.55 - n.y * 0.6 + n.z * 0.15), PALE, (n.y - 0.35) * 0.7), PALE, y < 0.36 ? Math.max((0.24 - y) * 3.2, (-0.1 - z) * 5) : 0);

/** The trail winds, the wings beat slowly; `far` leans it into the flight. */
function drift(a: number, k: number, far: number): Pose {
  const s = Math.sin(a) * k;
  const late = Math.sin(a - 0.9) * k;
  return {
    body: { y: Math.sin(a - 0.6) * 0.028 * k, rx: far * k },
    chest: { ry: Math.sin(a * 0.5) * 0.1 * k },
    head: { rx: -far * 0.7 * k },
    wingL: { rz: s * 0.42 - 0.08 * k },
    wingR: { rz: -s * 0.42 + 0.08 * k },
    tipL: { rz: late * 0.35 },
    tipR: { rz: -late * 0.35 },
    tail: { rx: far * 1.2 * k + late * 0.08, rz: Math.sin(a * 0.5) * 0.18 * k },
    tailEnd: { rx: far * k, rz: Math.sin(a * 0.5 - 0.9) * 0.4 * k },
    x1: { ry: Math.sin(a) * 0.3 * k },
    x2: { ry: -Math.sin(a) * 0.3 * k },
  };
}

const FLOAT: Gait = {
  walk: "hover",
  strike: "slash",
  shoot: "cast",
  own: {
    walk: (at, cells, offset) => drift((at * 1.1 + offset * 0.3) * TAU, envelope(at, cells, 0.3), 0.34),
    idle: (p) => drift(p * TAU * 2, envelope(p, 1, 0.25), 0),
    // The fire goes out while the hands are claws.
    strike: (p) => ({ ...rake(p, { high: 1.5, lean: 0.3, forward: 0.09 }), tail: { rx: Math.sin(p * Math.PI) * 0.35 }, spark: { s: curve(p, [[0, 1], [0.16, 0], [0.84, 0], [1, 1]]) } }),
    // Both hands lift the fire over the head and throw it.
    shoot(p) {
      const arms = curve(p, [[0, 0], [LOOSE * 0.75, -0.95], [LOOSE + 0.05, 0.1], [0.62, 0.12], [1, 0]]);
      const lean = curve(p, [[0, 0], [LOOSE * 0.75, -0.26], [LOOSE + 0.05, 0.24], [0.62, 0.2], [1, 0]]);
      return {
        body: { rx: lean * 0.6 },
        chest: { rx: lean },
        head: { rx: -lean * 0.8 },
        armL: { rx: arms },
        armR: { rx: arms },
        spark: { y: -Math.min(0, arms) * 0.24, z: Math.min(0, arms) * 0.09, s: curve(p, [[0, 1], [LOOSE * 0.85, 1.9], [LOOSE + 0.04, 0.2], [0.66, 0.2], [1, 1]]) },
        tail: { rx: -lean * 0.8 },
      };
    },
  },
};

function build(k: Kit): void {
  k.part("chest", [0, 0.42, 0], () => {
    k.soft((_x, y) => (y - 0.38) / 0.08, () => k.add(flesh([{ at: [0, 0.36, -0.012], w: 0.07, h: 0.06 }, { at: [0, 0.42, -0.004], w: 0.066, h: 0.058 }, { at: [0, 0.505, 0.012], w: 0.122, h: 0.082 }, { at: [0, 0.565, 0.014], w: 0.118, h: 0.072 }, { at: [0, 0.605, 0.02], w: 0.044, h: 0.044 }], 9, { sides: 12, ends: ["open", 0.01] }), smoke));
    // Breast plates of denser smoke, and an ember between them.
    both((s) => k.add(flesh([{ at: [s * 0.012, 0.515, 0.088], w: 0.022, h: 0.012 }, { at: [s * 0.055, 0.525, 0.082], w: 0.034, h: 0.022 }, { at: [s * 0.1, 0.54, 0.05], w: 0.02, h: 0.014 }], 4, { sides: 7, ends: [0.006, 0.01], side: [0, 1, 0] }), tint(SMOKE, PALE, 0.25)));
    k.add(shape.gem(0.014), FIRE, { y: 0.492, z: 0.098, s: [0.7, 1.5, 0.6], glow: true });
    k.part("head", [0, 0.6, 0.02], () => k.group({ y: 0.658, z: 0.045, s: 1.22 }, () => {
      k.add(sweep([{ at: [0, -0.062, 0.022], w: 0.022, h: 0.022 }, { at: [0, -0.034, 0.012], w: 0.05, h: 0.048 }, { at: [0, 0.006, 0.002], w: 0.064, h: 0.06 }, { at: [0, 0.045, -0.008], w: 0.046, h: 0.048 }], { sides: 11, ends: [0.005, 0.014] }), smoke);
      both((s) => {
        // Horns that rise and bend back over the head.
        k.add(flesh([{ at: [s * 0.036, 0.03, 0.004], w: 0.023 }, { at: [s * 0.078, 0.078, 0.002], w: 0.019 }, { at: [s * 0.086, 0.14, -0.024], w: 0.012 }, { at: [s * 0.066, 0.196, -0.05], w: 0.001 }], 7, { sides: 6, ends: ["open", "open"] }), (_x, y) => tint(DEEP, PALE, (y - 0.04) * 9));
        // Ears like blades, brows drawn down to the nose.
        k.add(sweep([{ at: [s * 0.056, 0.0, -0.004], w: 0.017, h: 0.008 }, { at: [s * 0.115, 0.03, -0.036], w: 0.001 }], { sides: 5, ends: ["open", "open"], side: [0, 1, 0] }), SMOKE);
        k.add(sweep([{ at: [s * 0.006, 0.006, 0.063], w: 0.006 }, { at: [s * 0.034, 0.022, 0.056], w: 0.0095 }, { at: [s * 0.06, 0.032, 0.026], w: 0.003 }], { sides: 5, ends: [0.003, 0.003], side: [0, 1, 0] }), DEEP);
        k.add(shape.rock(0.0235), 0x3a2c58, { x: s * 0.029, y: -0.002, z: 0.047, s: [1.1, 0.9, 0.5] });
        k.add(shape.ball(0.0155, 6), 0xf9d2ff, { x: s * 0.029, y: -0.001, z: 0.056, s: [1.3, 0.8, 0.6], rz: s * 0.45, glow: true });
      });
      k.add(sweep([{ at: [-0.022, -0.036, 0.056], w: 0.004 }, { at: [0, -0.042, 0.062], w: 0.007 }, { at: [0.022, -0.036, 0.056], w: 0.004 }], { sides: 4, ends: [0.004, 0.004], side: [0, 1, 0] }), FIRE, { glow: true });
    }));
    both((s) => {
      arm(k, s, [0.118, 0.548, 0.016], [0.182, 0.43, 0.03], [0.098, 0.408, 0.146], [0.044, 0.042, 0.024, 0.033, 0.018], smoke, 7, (at, from) => clawHand(k, s, at, from, { size: 0.033, skin: SMOKE, claw: 0xeadcff, spread: 0.6, curl: [0, 0.6, 0.2] }), true);
      batWing(k, s, { root: [0.05, 0.545, -0.05], elbow: [0.18, 0.7, -0.12], wrist: [0.265, 0.8, -0.105], tips: [[0.5, 0.86, -0.15], [0.52, 0.65, -0.2], [0.42, 0.46, -0.23], [0.25, 0.36, -0.2]], foot: [0.04, 0.4, -0.06], bone: 0x4a357c, inner: 0x5f449a, outer: 0xc49af0, thick: 0.0175, cut: 0.2, torn: 0.09, cols: 5, rows: 4, sides: 5 });
    });
    k.part("spark", [0, 0.425, 0.2], () => {
      k.add(shape.rock(0.034, 1), FIRE, { y: 0.425, z: 0.2, glow: true });
      for (let i = 0; i < 3; i++) k.add(shape.cone(0.016, 0.055, 4), 0xb45cf0, { x: Math.sin(i * 2.1) * 0.022, y: 0.462, z: 0.2 + Math.cos(i * 2.1) * 0.016, rz: -Math.sin(i * 2.1) * 0.4, glow: true });
    });
  });
  // The trail: billows that grow smaller, and two curls beside it.
  const puffs: { at: V3; w: number; h: number }[] = [
    { at: [0, 0.4, -0.006], w: 0.073, h: 0.063 }, { at: [0, 0.345, -0.016], w: 0.092, h: 0.08 }, { at: [0.006, 0.29, -0.03], w: 0.078, h: 0.07 }, { at: [0.01, 0.235, -0.05], w: 0.086, h: 0.076 },
    { at: [0, 0.18, -0.076], w: 0.062, h: 0.056 }, { at: [-0.016, 0.13, -0.112], w: 0.058, h: 0.052 }, { at: [-0.012, 0.085, -0.16], w: 0.034, h: 0.032 }, { at: [0.012, 0.062, -0.215], w: 0.026, h: 0.024 }, { at: [0.045, 0.085, -0.26], w: 0.003, h: 0.003 },
  ];
  k.part("tail", [0, 0.38, -0.01], () => {
    k.soft((_x, y) => (0.4 - y) / 0.1, () => {
      k.add(sweep(puffs.slice(0, 5), { sides: 12, ends: ["open", "open"] }), smoke);
      both((s) => k.part(s > 0 ? "x1" : "x2", [s * 0.06, 0.32, -0.02], () => k.add(flesh([{ at: [s * 0.05, 0.31, -0.015], w: 0.032 }, { at: [s * 0.12, 0.25, -0.02], w: 0.028 }, { at: [s * 0.142, 0.175, -0.05], w: 0.017 }, { at: [s * 0.128, 0.115, -0.085], w: 0.012 }, { at: [s * 0.09, 0.1, -0.09], w: 0.002 }], 8, { sides: 7, ends: [0.01, "open"] }), smoke)));
    });
    k.part("tailEnd", [0, 0.18, -0.076], () => k.soft((_x, y, z) => ((0.18 - y) * 0.86 - (z + 0.076) * 0.5) / 0.06, () => k.add(sweep(puffs.slice(4), { sides: 12, ends: ["open", "open"] }), smoke)));
  });
}

export const shadowDemons: Finished = { gait: FLOAT, build, plain: true, wide: true, lift: 0.12 };
