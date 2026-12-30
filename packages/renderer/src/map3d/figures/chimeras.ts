// A Chimera (docs/art/models-3d.md, E): a lion's body on red wings with three heads: the lion in the middle, the goat on its
// left, the dragon on its right; the tail is a snake. Each head has its own neck and strikes in its turn.
import { type Kit, shape } from "../kit";
import { type Ring, sweep, type V3 } from "../shapes";
import { curve, drawnBack, envelope, letGo, poseOf, TAU } from "../motion";
import type { Gait, Pose } from "../rig";
import { beastLeg, eye, FLAME, mix, ring, spike, webbed } from "./chaos";
import { hide } from "./pelt";
import { both } from "./soldier";

const COAT = 0xd09a4c;
const PALE = 0xe9c98c;
const MANE = 0x9c4a22;
const GOAT = 0xd8d2c6;
const GOAT_DARK = 0x9b9288;
const SCALE = 0x4f9a52;
const SCALE_DARK = 0x2f6a3e;
const BELLY = 0xd8d08a;
const HORN = 0xeadcbc;

const TRUNK: readonly Ring[] = [ring(0, 0.4, -0.27, 0.062, 0.065), ring(0, 0.405, -0.2, 0.1, 0.1), ring(0, 0.405, -0.07, 0.092, 0.086), ring(0, 0.41, 0.06, 0.112, 0.11), ring(0, 0.425, 0.17, 0.125, 0.125), ring(0, 0.45, 0.225, 0.095, 0.1)];
/** Tawny, darker along the back and pale below. */
const coat = hide(0xa8702f, COAT, PALE);

function lion(k: Kit): void {
  k.part("neck", [0, 0.48, 0.17], () => {
    // The mane: a ruff of locks round the face, a second one behind it.
    k.add(sweep([ring(0, 0.46, 0.15, 0.12, 0.13), ring(0, 0.52, 0.22, 0.125, 0.13), ring(0, 0.555, 0.265, 0.095, 0.1)], { sides: 9, ends: ["open", 0.01] }), MANE);
    const out = (a: number, r: number, z: number): V3 => [Math.cos(a) * r, 0.545 + Math.sin(a) * r * 1.02 - z * 0.25, 0.27 + z];
    for (const [n, r, len, z, c] of [[11, 0.085, 0.076, 0.012, MANE], [7, 0.09, 0.1, -0.07, 0x74331c]] as const)
      for (let i = 0; i < n; i++) {
        const a = ((i + (z < 0 ? 0.5 : 0)) / n) * TAU + Math.PI / 2;
        k.add(sweep([{ at: out(a, r - 0.02, z), w: 0.034, h: 0.022 }, { at: out(a, r + len * 0.4, z - 0.012), w: 0.032, h: 0.018 }, { at: out(a, r + len, z - 0.045), w: 0.002 }], { sides: 4, ends: ["open", 0.001], side: [-Math.sin(a), Math.cos(a), 0] }), (x, y) => mix(0xd08038, c, (Math.hypot(x, y - 0.545) - r + 0.01) * 24));
      }
    k.part("head", [0, 0.55, 0.26], () => {
      k.group({ y: 0.56, z: 0.3 }, () => {
        k.add(sweep([ring(0, 0.01, -0.04, 0.07, 0.066), ring(0, 0.012, 0.01, 0.083, 0.076), ring(0, 0.002, 0.052, 0.062, 0.054), ring(0, -0.012, 0.105, 0.047, 0.036)], { sides: 9, ends: ["open", 0.012], square: 2.4 }), (_x, y, z) => (z > 0.05 && y < 0.01 ? PALE : COAT));
        k.add(shape.rock(0.022), 0x4a2620, { y: 0.012, z: 0.114, s: [1.2, 0.8, 0.8] });
        k.add(sweep([ring(0, -0.043, 0.03, 0.036, 0.013), ring(0, -0.043, 0.098, 0.028, 0.009)], { sides: 5 }), 0x7a1f1c);
        both((s) => {
          eye(k, [s * 0.045, 0.038, 0.06], 0.0165, 0xffd84a, s);
          k.add(sweep([{ at: [s * 0.014, 0.05, 0.072], w: 0.009 }, { at: [s * 0.074, 0.066, 0.036], w: 0.011 }], { sides: 4, ends: [0.004, 0.006] }), 0x7d3a20);
          k.add(shape.rock(0.027), COAT, { x: s * 0.068, y: 0.072, z: -0.005, s: [1, 1, 0.6] });
          spike(k, [s * 0.026, -0.03, 0.098], [s * 0.027, -0.068, 0.103], 0.009, 0xf7efdc, 3);
        });
        k.part("jaw", [0, -0.04, 0.02], () => k.group({ y: -0.043, z: 0.01, rx: 0.36 }, () => k.add(sweep([ring(0, -0.012, 0, 0.044, 0.018), ring(0, -0.012, 0.085, 0.031, 0.015)], { sides: 6, ends: [0.01, 0.01] }), PALE).add(shape.cone(0.018, 0.045, 4), MANE, { y: -0.035, z: 0.08, rx: Math.PI, s: [1, 1, 0.7] })));
      });
    });
  });
}

/** A neck that rises from the shoulder to the side, a soft joint at its root. */
function neck(k: Kit, rings: Ring[], sides: number, colour: (x: number, y: number, z: number, n: { x: number; y: number; z: number }) => number): void {
  const [a, b] = [rings[0]!.at, rings[1]!.at];
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(...d);
  k.soft((x, y, z) => ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (len * len) + 0.1, () => k.add(sweep(rings, { sides, ends: ["open", 0.01] }), colour));
}

function goat(k: Kit): void {
  k.part("x1", [0.085, 0.49, 0.13], () => {
    neck(k, [ring(0.07, 0.46, 0.12, 0.072, 0.08), ring(0.125, 0.575, 0.145, 0.05, 0.06), ring(0.17, 0.665, 0.165, 0.043, 0.05)], 7, (_x, _y, _z, n) => mix(GOAT, GOAT_DARK, -n.z * 0.9));
    k.part("x2", [0.17, 0.665, 0.165], () => {
      k.group({ x: 0.178, y: 0.7, z: 0.185, ry: 0.42, rx: 0.3 }, () => {
        k.add(sweep([ring(0, 0, -0.045, 0.045, 0.047), ring(0, 0.005, 0.005, 0.053, 0.053), ring(0, -0.004, 0.065, 0.037, 0.036), ring(0, -0.01, 0.115, 0.032, 0.028)], { sides: 7, ends: [0.01, 0.012] }), (_x, _y, z) => (z > 0.09 ? GOAT_DARK : GOAT));
        // A beard, and horns that bend back.
        k.add(shape.cone(0.022, 0.085, 4), 0xf3efe6, { y: -0.07, z: 0.085, rx: Math.PI - 0.1, s: [1, 1, 0.7] });
        both((s) => {
          k.add(sweep([{ at: [s * 0.022, 0.04, 0.0], w: 0.0175 }, { at: [s * 0.038, 0.105, -0.025], w: 0.0155 }, { at: [s * 0.055, 0.135, -0.08], w: 0.011 }, { at: [s * 0.066, 0.115, -0.13], w: 0.002 }], { sides: 5, ends: ["open", 0.001] }), 0x8a7a64);
          k.add(shape.cone(0.017, 0.075, 4), GOAT_DARK, { x: s * 0.075, y: 0.01, z: -0.02, rz: -s * 1.85, s: [1, 1, 0.5] });
          k.add(shape.gem(0.0125), 0xd83a2a, { x: s * 0.043, y: 0.018, z: 0.032, glow: true });
        });
      });
    });
  });
}

function dragon(k: Kit): void {
  k.part("x3", [-0.085, 0.49, 0.13], () => {
    neck(k, [ring(-0.07, 0.46, 0.12, 0.072, 0.08), ring(-0.135, 0.575, 0.135, 0.05, 0.055), ring(-0.175, 0.675, 0.155, 0.04, 0.046), ring(-0.18, 0.735, 0.185, 0.037, 0.04)], 7, (_x, _y, _z, n) => (n.z > 0.55 ? BELLY : mix(SCALE, SCALE_DARK, -n.z * 1.1)));
    for (const [x, y, z] of [[-0.125, 0.615, 0.085], [-0.16, 0.69, 0.108]] as const) k.add(shape.cone(0.019, 0.055, 4), SCALE_DARK, { x, y, z, rx: -1.0, s: [0.5, 1, 1] });
    k.part("x4", [-0.18, 0.735, 0.18], () => {
      k.group({ x: -0.186, y: 0.76, z: 0.2, ry: -0.42, rx: 0.16 }, () => {
        k.add(sweep([ring(0, 0, -0.04, 0.036, 0.035), ring(0, 0.01, 0.005, 0.052, 0.044), ring(0, 0.002, 0.065, 0.034, 0.026), ring(0, 0.002, 0.13, 0.03, 0.022)], { sides: 7, ends: [0.01, 0.01], square: 2.4 }), SCALE);
        k.add(sweep([ring(0, -0.03, 0.0, 0.03, 0.01), ring(0, -0.03, 0.1, 0.021, 0.007)], { sides: 5 }), FLAME.middle, { glow: true });
        k.group({ y: -0.032, rx: 0.3 }, () => k.add(sweep([ring(0, -0.012, -0.01, 0.036, 0.015), ring(0, -0.012, 0.115, 0.023, 0.011)], { sides: 6, ends: [0.01, 0.01] }), SCALE_DARK));
        both((s) => {
          k.add(shape.gem(0.0135), 0xffd23a, { x: s * 0.041, y: 0.026, z: 0.034, glow: true });
          k.add(sweep([{ at: [s * 0.028, 0.035, -0.01], w: 0.0155 }, { at: [s * 0.05, 0.07, -0.065], w: 0.012 }, { at: [s * 0.055, 0.105, -0.12], w: 0.001 }], { sides: 5, ends: ["open", 0.001] }), HORN);
          spike(k, [s * 0.022, -0.012, 0.118], [s * 0.022, -0.045, 0.122], 0.0075, 0xf7efdc, 3);
        });
      });
    });
  });
}

export function chimera(k: Kit): void {
  k.add(sweep(TRUNK, { sides: 10, ends: [0.025, 0.02] }), coat);
  both((s) => {
    beastLeg(k, s, true, { top: [0.09, 0.4, 0.15], knee: [0.105, 0.225, 0.13], paw: [0.107, 0.035, 0.175], w: [0.06, 0.044, 0.036], foot: 0.05, coat, sock: (_x, y) => mix(PALE, COAT, (y - 0.06) * 14), sides: 6 });
    beastLeg(k, s, false, { top: [0.075, 0.385, -0.19], knee: [0.105, 0.24, -0.115], hock: [0.1, 0.13, -0.235], paw: [0.105, 0.033, -0.18], w: [0.073, 0.045, 0.031], foot: 0.047, coat, sock: (_x, y) => mix(PALE, COAT, (y - 0.06) * 14), sides: 6 });
    webbed(k, s, { root: [0.075, 0.5, -0.02], elbow: [0.24, 0.7, -0.14], wrist: [0.38, 0.9, -0.08], tips: [[0.74, 0.86, -0.2], [0.68, 0.6, -0.31], [0.42, 0.43, -0.36]], foot: [0.06, 0.46, -0.18], arm: 0.036, bone: 0xa8352c, web: (t) => mix(0x8c2a2a, 0xe07444, t), sides: 5, rows: 3, cols: 5, thick: 0, cut: 0.22, claw: 0.09 });
  });
  lion(k);
  goat(k);
  dragon(k);
  k.part("tail", [0, 0.43, -0.27], () => {
    const path: Ring[] = [ring(0, 0.42, -0.25, 0.032), ring(0, 0.42, -0.35, 0.03), ring(0.01, 0.51, -0.42, 0.028), ring(0.015, 0.62, -0.4, 0.026), ring(0.01, 0.69, -0.33, 0.026), ring(0.005, 0.72, -0.29, 0.03)];
    k.add(sweep(path, { sides: 6, ends: ["open", 0.01] }), (_x, y, z) => (y < 0.45 ? COAT : Math.floor((y + z) * 30 + 40) % 2 ? SCALE : SCALE_DARK));
    k.group({ x: 0.005, y: 0.72, z: -0.275, rx: 0.35 }, () => {
      k.add(sweep([ring(0, 0, -0.02, 0.03, 0.026), ring(0, 0.002, 0.02, 0.043, 0.027), ring(0, -0.004, 0.075, 0.022, 0.014)], { sides: 6, ends: [0.01, 0.008] }), SCALE);
      both((s) => k.add(shape.gem(0.01), 0xffd23a, { x: s * 0.032, y: 0.016, z: 0.036, glow: true }));
      k.add(sweep([{ at: [0, -0.008, 0.075], w: 0.005 }, { at: [0, -0.02, 0.125], w: 0.004 }], { sides: 3 }), 0xc8302a);
    });
  });
}

/** The wings, legs and tail go as in every flight. */
const FLY: Gait = { walk: "fly", strike: "bite" };
/** The two outer heads: how far each turns forward (`f`), aside (`o`), and how far its head nods. */
const outer = (goatF: number, goatO: number, dragonF: number, dragonO: number): Pose => ({ x1: { rx: goatF, rz: -goatO }, x2: { rx: -goatF * 0.7 }, x3: { rx: dragonF, rz: dragonO }, x4: { rx: -dragonF * 0.7 } });

export const CHIMERA_GAIT: Gait = {
  ...FLY,
  before: "breathe",
  // The dragon's head has the fire.
  mouths: ["x4"],
  own: {
    before: (p) => {
      const [back, out] = [drawnBack(p), letGo(p)];
      const { neck, head, jaw, ...rest } = poseOf({ ...FLY, before: "breathe" }, { before: p });
      return { ...rest, neck: { rx: (neck?.rx ?? 0) * 0.3 }, x3: { rx: out * 0.5 - back * 0.55, rz: back * 0.1 - out * 0.12 }, x4: { rx: -out * 0.2 - back * 0.3, ry: out * 0.35 }, x1: { rx: -out * 0.15 } };
    },
    walk: (at, cells, offset) => {
      const [a, k] = [(at + offset * 0.18) * TAU, envelope(at, cells, 0.25)];
      return { ...poseOf(FLY, { walk: { at, cells } }, offset), ...outer((0.14 + Math.sin(a - 0.8) * 0.08) * k, 0.05 * k, (0.14 + Math.sin(a + 0.8) * 0.08) * k, 0.05 * k) };
    },
    // The dragon snaps first, then the lion, then the goat butts.
    strike: (p) => {
      const go = (from: number): number => curve(p, [[0, 0], [from, -0.35], [from + 0.2, 0.85], [from + 0.3, 0.7], [1, 0]]);
      return { ...poseOf(FLY, { strike: p }), ...outer(go(0.42), -0.12 * go(0.42), go(0.22), -0.12 * go(0.22)), tail: { rx: curve(p, [[0, 0], [0.4, 0.2], [0.6, -0.3], [1, 0]]) } };
    },
    hit: (p) => {
      const k = curve(p, [[0, 0], [0.3, 1], [1, 0]]);
      return { ...poseOf(FLY, { hit: p }), ...outer(-0.25 * k, 0.2 * k, -0.25 * k, 0.2 * k) };
    },
    idle: (p) => {
      const k = envelope(p, 1, 0.25);
      const s = Math.sin(p * TAU);
      return { ...poseOf(FLY, { idle: p }), neck: { ry: s * 0.18 * k }, x1: { ry: s * 0.4 * k, rx: 0.08 * k }, x2: { rx: Math.sin(p * TAU * 2) * 0.12 * k }, x3: { ry: -s * 0.4 * k }, x4: { rx: Math.cos(p * TAU * 2) * 0.12 * k } };
    },
  },
};
