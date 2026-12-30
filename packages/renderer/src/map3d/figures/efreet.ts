// The Efreet (docs/art/models-3d.md, E): a red genie, broad above, whose body runs out into a flame below. A curved sword in
// the right hand, fire for his magic in the left; sash and turban in the owner's colour.
import { type Kit, shape } from "../kit";
import { lathe, plate, type Ring, sweep, type V3 } from "../shapes";
import { curve, envelope, LOOSE, TAU } from "../motion";
import type { Gait, PartName, Pose } from "../rig";
import { eye, lerp, mix, ring, spike, tongue } from "./chaos";
import { both, GOLD, shade } from "./soldier";

const SKIN = 0xc9492f;
const SKIN_DARK = 0x9c3226;
const BEARD = 0x3a2020;
const BLADE = 0xdfe6ee;
const HALF = Math.PI / 2;

/** Red skin that glows from the fire below, darker at the back. */
const hide = (_x: number, y: number, _z: number, n: { y: number; z: number }): number => mix(mix(SKIN, 0xe8641e, (0.52 - y) * 4), SKIN_DARK, -n.z * 0.9 - 0.1);

const TRUNK: readonly Ring[] = [ring(0, 0.4, 0, 0.098, 0.082), ring(0, 0.47, 0.002, 0.105, 0.084), ring(0, 0.56, 0.01, 0.142, 0.1), ring(0, 0.64, 0.01, 0.165, 0.108), ring(0, 0.7, 0, 0.125, 0.085), ring(0, 0.735, 0.005, 0.058, 0.055)];
/** The flame he ends in, from the sash down to its tip; it bends twice. */
const TAIL: readonly Ring[] = [ring(0, 0.42, 0, 0.1, 0.085), ring(0.005, 0.35, 0.002, 0.128, 0.112), ring(0.02, 0.27, 0.004, 0.128, 0.115), ring(0.03, 0.19, -0.01, 0.1, 0.092), ring(0.0, 0.12, -0.04, 0.072, 0.066), ring(-0.06, 0.075, -0.07, 0.049, 0.045), ring(-0.115, 0.07, -0.13, 0.03, 0.028), ring(-0.12, 0.11, -0.2, 0.012, 0.012)];
const LICKS: readonly PartName[] = ["x3", "x4", "x5", "x6", "x7", "x8"];

function arm(k: Kit, s: 1 | -1): void {
  const right = s < 0;
  const shoulder: V3 = [s * 0.172, 0.66, 0];
  const elbow: V3 = right ? [-0.305, 0.58, 0.0] : [0.3, 0.55, 0.02];
  const wrist: V3 = right ? [-0.325, 0.705, 0.115] : [0.315, 0.6, 0.175];
  k.part(right ? "armR" : "armL", shoulder, () => {
    k.add(sweep([{ at: [s * 0.14, 0.67, 0], w: 0.056 }, { at: lerp(shoulder, elbow, 0.4), w: 0.063 }, { at: elbow, w: 0.043 }], { sides: 10, ends: [0.02, 0.02], side: [0, 0, 1] }), SKIN);
    // Gold round the upper arm.
    const m = lerp(shoulder, elbow, 0.62);
    k.group({ x: m[0], y: m[1], z: m[2], rz: Math.atan2(elbow[1] - shoulder[1], elbow[0] - shoulder[0]) - HALF }, () => k.add(lathe([[0.056, -0.017], [0.062, 0], [0.056, 0.017]], 10, { ends: ["open", "open"] }), GOLD, { shine: 0.6 }));
    k.part(right ? "foreR" : "foreL", elbow, () => {
      k.add(sweep([{ at: elbow, w: 0.043 }, { at: lerp(elbow, wrist, 0.4), w: 0.051 }, { at: wrist, w: 0.034 }], { sides: 10, ends: [0.01, 0.01], side: [1, 0, 0] }), SKIN);
      k.add(sweep([{ at: lerp(elbow, wrist, 0.58), w: 0.053 }, { at: lerp(elbow, wrist, 0.98), w: 0.044 }], { sides: 10, ends: ["open", "open"], side: [1, 0, 0] }), GOLD, { shine: 0.6 });
      if (right) {
        k.part("weapon", [wrist[0], wrist[1] + 0.03, wrist[2] + 0.015], () => {
          k.group({ x: wrist[0], y: wrist[1] + 0.03, z: wrist[2] + 0.015, rx: 0.12, rz: 0.28 }, () => {
            k.add(sweep([{ at: [0, -0.035, 0], w: 0.043, h: 0.046 }, { at: [0, 0.035, 0], w: 0.043, h: 0.046 }], { sides: 8, ends: [0.012, 0.012], square: 2.8 }), SKIN);
            k.add(shape.cylinder(0.016, 0.016, 0.13, 6), BEARD, { y: -0.01 }).add(shape.ball(0.025, 7), GOLD, { y: -0.085, shine: 0.6 });
            k.add(shape.box(0.03, 0.022, 0.12), GOLD, { y: 0.055, shine: 0.6 });
            // A broad blade that bends back and widens before its point.
            const edge: [number, number][] = [[-0.02, 0.06], [0.022, 0.06], [0.03, 0.16], [0.062, 0.27], [0.12, 0.37], [0.205, 0.435], [0.105, 0.435], [0.03, 0.375], [-0.02, 0.28], [-0.034, 0.17]];
            k.group({ ry: HALF }, () => k.add(plate(edge, 0.018, 0.006), BLADE, { shine: 0.75 }));
          });
        });
        return;
      }
      k.group({ x: wrist[0], y: wrist[1] + 0.012, z: wrist[2] + 0.035 }, () => {
        // The open hand, and the fire over it.
        k.add(sweep([{ at: [0, -0.01, -0.035], w: 0.036, h: 0.026 }, { at: [0, -0.005, 0.02], w: 0.049, h: 0.022 }], { sides: 8, ends: [0.01, 0.008] }), SKIN);
        for (const x of [-0.035, -0.012, 0.012, 0.035]) k.add(sweep([{ at: [x, -0.005, 0.02], w: 0.013 }, { at: [x * 1.25, 0.004, 0.062], w: 0.0125 }, { at: [x * 1.3, 0.035, 0.085], w: 0.009 }], { sides: 5, ends: ["open", 0.008] }), SKIN);
        k.add(sweep([{ at: [-0.035, 0, -0.01], w: 0.014 }, { at: [-0.064, 0.035, 0.0], w: 0.01 }], { sides: 5, ends: [0.004, 0.008] }), SKIN);
      });
      k.part("spark", [wrist[0], wrist[1] + 0.085, wrist[2] + 0.05], () => {
        const [x, y, z] = [wrist[0], wrist[1] + 0.06, wrist[2] + 0.05];
        tongue(k, [x, y, z], { height: 0.17, width: 0.052, curl: 0.3, sides: 8, lean: [0.0, -0.03] });
        tongue(k, [x + 0.032, y + 0.005, z - 0.01], { height: 0.1, width: 0.03, curl: 0.3, lean: [0.04, -0.02], from: 0.2 });
        tongue(k, [x - 0.03, y + 0.005, z + 0.01], { height: 0.09, width: 0.03, curl: -0.3, lean: [-0.03, 0], from: 0.2 });
      });
    });
  });
}

function head(k: Kit, banner: number): void {
  k.part("head", [0, 0.74, 0.01], () => {
    k.group({ y: 0.835, z: 0.03, s: 1.2 }, () => {
      k.add(sweep([ring(0, -0.075, 0.018, 0.035, 0.036), ring(0, -0.045, 0.012, 0.059, 0.056), ring(0, 0.0, 0.004, 0.072, 0.07), ring(0, 0.045, -0.002, 0.066, 0.067)], { sides: 12, ends: [0.01, 0.01] }), SKIN);
      k.add(sweep([ring(0, 0.018, 0.068, 0.0095, 0.01), ring(0, -0.012, 0.085, 0.0165, 0.014), ring(0, -0.022, 0.074, 0.012, 0.01)], { sides: 6, ends: [0.003, 0.003] }), shade(SKIN, 0.92));
      both((s) => {
        eye(k, [s * 0.029, 0.008, 0.061], 0.013, 0xffe070, s);
        k.add(sweep([{ at: [s * 0.008, 0.016, 0.073], w: 0.008 }, { at: [s * 0.036, 0.034, 0.066], w: 0.0095 }, { at: [s * 0.062, 0.043, 0.042], w: 0.003 }], { sides: 5, ends: [0.003, 0.003], side: [0, 1, 0] }), BEARD);
        // The moustache curls up at its ends; long ears with rings.
        k.add(sweep([{ at: [s * 0.002, -0.034, 0.075], w: 0.0085 }, { at: [s * 0.03, -0.043, 0.069], w: 0.0085 }, { at: [s * 0.056, -0.028, 0.055], w: 0.005 }, { at: [s * 0.066, -0.01, 0.05], w: 0.001 }], { sides: 5, ends: ["open", 0.001], side: [0, 1, 0] }), BEARD);
        k.add(sweep([{ at: [s * 0.066, -0.005, 0.0], w: 0.017, h: 0.012 }, { at: [s * 0.09, 0.015, -0.014], w: 0.013, h: 0.008 }, { at: [s * 0.118, 0.052, -0.03], w: 0.001 }], { sides: 5, ends: ["open", 0.001], side: [0, 1, 0] }), SKIN_DARK);
        k.add(shape.ring(0.017, 0.005), GOLD, { x: s * 0.077, y: -0.03, z: 0, ry: HALF, shine: 0.6 });
      });
      k.add(sweep([ring(0, -0.062, 0.052, 0.026, 0.02), ring(0, -0.095, 0.06, 0.021, 0.017), ring(0, -0.14, 0.078, 0.003, 0.003)], { sides: 7, ends: [0.008, 0.001] }), BEARD);
      // The turban: rolls of cloth, a gem in gold, a flame for a feather.
      for (const [y, r, w, turn] of [[0.045, 0.071, 0.024, 0.1], [0.073, 0.066, 0.026, -0.12], [0.1, 0.05, 0.026, 0.08]] as const)
        k.add(sweep(Array.from({ length: 13 }, (_, i): Ring => { const a = (i / 12) * TAU; return { at: [Math.cos(a) * r, y + Math.cos(a) * turn * 0.09 + Math.sin(a) * 0.008, Math.sin(a) * r - 0.002], w, h: w * 0.8 }; }), { sides: 6, ends: ["open", "open"], side: [0, 1, 0] }), y === 0.073 ? shade(banner, 0.86) : banner);
      k.add(shape.ball(0.05, 8), banner, { y: 0.115, s: [1, 0.55, 1] });
      k.add(shape.ball(0.021, 8), GOLD, { y: 0.076, z: 0.09, s: [1, 1.2, 0.5], shine: 0.6 });
      k.add(shape.rock(0.013, 1), 0xffe88a, { y: 0.076, z: 0.099, glow: true });
      tongue(k, [0, 0.1, 0.082], { height: 0.12, width: 0.022, lean: [0, -0.05], from: 0.15 });
      // A black plait down the back.
      k.add(sweep([ring(0, 0.02, -0.065, 0.02), ring(0, -0.05, -0.1, 0.021), ring(0, -0.13, -0.115, 0.017), ring(0, -0.2, -0.1, 0.004)], { sides: 6, ends: ["open", 0.002] }), BEARD);
    });
  });
}

export function efreet(k: Kit, banner: number): void {
  // Skin, then embers, then fire: the colour runs with the flame.
  const burn = (y: number): number => (y > 0.32 ? mix(SKIN, 0xe8641e, (0.4 - y) / 0.08) : y > 0.2 ? mix(0xe8641e, 0xffa82a, (0.32 - y) / 0.12) : mix(0xffa82a, 0xffe88a, (0.2 - y) / 0.12));
  k.part("x1", [0, 0.38, 0], () => {
    k.soft((_x, y) => (0.42 - y) / 0.14, () => k.add(sweep(TAIL.slice(0, 5), { sides: 12, ends: ["open", "open"] }), (_x, y) => burn(y), { glow: true }));
    // Flames lick up all round it.
    LICKS.forEach((name, i) => {
      const a = ((i + 0.3) / LICKS.length) * TAU;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      const at: V3 = [0.018 + c * 0.093, 0.2 + (i % 2) * 0.045, d * 0.085];
      k.part(name, at, () => tongue(k, at, { height: 0.18 + ((i * 2) % 3) * 0.03, width: 0.05, lean: [c * 0.1, d * 0.09], curl: i % 2 ? 0.35 : -0.35, from: 0.14, sides: 7 }));
    });
    k.part("x2", [0, 0.12, -0.04], () => {
      k.soft((_x, y, z) => (0.17 - y) / 0.09 + Math.max(0, -z - 0.07) * 20, () => k.add(sweep(TAIL.slice(4), { sides: 10, ends: ["open", 0.01] }), (_x, y, z) => mix(burn(y), 0xff8a1e, (-z - 0.08) * 7), { glow: true }));
      // Cinders that drop out of the flame.
      for (const [x, y, z, r] of [[0.045, 0.055, -0.03, 0.015], [-0.03, 0.04, 0.0, 0.019], [-0.13, 0.045, -0.09, 0.014], [0.0, 0.05, -0.13, 0.013]] as const) k.add(shape.rock(r), 0x4a2a26, { x, y, z, rx: x * 40, facet: true });
      tongue(k, [-0.03, 0.12, -0.05], { height: 0.12, width: 0.032, lean: [-0.07, -0.05], from: 0.1 });
      tongue(k, [-0.1, 0.08, -0.12], { height: 0.1, width: 0.024, lean: [-0.05, -0.05], from: 0.15, sides: 5 });
    });
  });
  k.part("chest", [0, 0.42, 0], () => {
    k.add(sweep(TRUNK, { sides: 14, ends: [0, 0.01] }), hide, { shine: 0.1 });
    both((s) => {
      // The muscles of breast and belly, and gold on the shoulders.
      k.add(shape.ball(0.075, 10), SKIN, { x: s * 0.066, y: 0.622, z: 0.073, s: [1.05, 0.72, 0.55], ry: s * 0.3 });
      for (const y of [0.55, 0.508]) k.add(shape.ball(0.036, 7), SKIN, { x: s * 0.034, y, z: y > 0.53 ? 0.083 : 0.074, s: [1, 0.62, 0.5] });
      arm(k, s);
    });
    // A collar of gold plates.
    k.add(sweep(Array.from({ length: 13 }, (_, i): Ring => { const a = (i / 12) * TAU; return { at: [Math.cos(a) * 0.098, 0.705 - Math.sin(a) * 0.02, Math.sin(a) * 0.082 + 0.008], w: 0.019, h: 0.013 }; }), { sides: 5, ends: ["open", "open"], side: [0, 1, 0] }), GOLD, { shine: 0.6 });
    spike(k, [0, 0.683, 0.09], [0, 0.615, 0.12], 0.024, GOLD, 4, 0.6);
    // The sash: two turns and a knot with long ends, blown aside.
    k.add(sweep([ring(0, 0.385, 0, 0.115, 0.1), ring(0, 0.41, 0, 0.123, 0.107), ring(0, 0.435, 0, 0.115, 0.099)], { sides: 14, ends: ["open", "open"] }), banner);
    k.add(sweep([ring(0, 0.43, 0, 0.114, 0.097), ring(0, 0.455, 0, 0.121, 0.103), ring(0, 0.482, 0, 0.108, 0.09)], { sides: 14, ends: ["open", "open"] }), shade(banner, 0.88));
    k.add(shape.ball(0.034, 8), banner, { x: 0.065, y: 0.425, z: 0.095, s: [1, 1, 0.8] });
    for (const [x, c] of [[0.035, 1], [0.105, 0.88]] as const) k.add(sweep([{ at: [0.065, 0.415, 0.105], w: 0.018, h: 0.01 }, { at: [x + 0.01, 0.33, 0.142], w: 0.032, h: 0.009 }, { at: [x + 0.015, 0.235, 0.15], w: 0.036, h: 0.008 }], { sides: 6 }), shade(banner, c));
    head(k, banner);
  });
}

const lick = (a: number, k: number): Pose => ({
  ...(Object.fromEntries(LICKS.map((name, i) => [name, { rx: Math.sin(a + i * 2.2) * 0.22 * k, rz: Math.cos(a + i * 1.7) * 0.22 * k, s: 1 + Math.sin(a + i * 1.9) * 0.16 * k }])) as Pose),
  x2: { rz: Math.sin(a - 1) * 0.3 * k, rx: Math.cos(a - 1) * 0.12 * k },
});

export const EFREET_GAIT: Gait = {
  walk: "hover",
  strike: "slash",
  shoot: "cast",
  own: {
    walk: (at, cells, offset) => {
      const [a, k] = [(at + offset * 0.2) * TAU, envelope(at, cells, 0.25)];
      const s = Math.sin(a) * k;
      // He leans into it and the flame trails.
      return { ...lick(a, k), body: { rx: 0.22 * k, y: s * 0.03 }, x1: { rx: 0.4 * k + Math.sin(a - 0.8) * 0.07 * k, rz: s * 0.1 }, chest: { ry: s * 0.08 }, head: { rx: -0.16 * k }, armL: { rx: s * 0.08 }, armR: { rx: -s * 0.08 } };
    },
    shoot: (p) => {
      const arm = curve(p, [[0, 0], [LOOSE * 0.75, 0.75], [LOOSE + 0.04, -0.75], [0.62, -0.7], [1, 0]]);
      const turn = curve(p, [[0, 0], [LOOSE * 0.75, 0.5], [LOOSE + 0.04, -0.5], [0.62, -0.45], [1, 0]]);
      const lean = curve(p, [[0, 0], [LOOSE * 0.75, -0.16], [LOOSE + 0.04, 0.22], [0.62, 0.2], [1, 0]]);
      return { ...lick(p * TAU * 2, envelope(p, 1, 0.3)), body: { rx: lean, y: curve(p, [[0, 0], [LOOSE, 0.05], [1, 0]]) }, x1: { rx: -lean * 0.8 }, chest: { ry: turn }, head: { ry: -turn * 0.8, rx: -lean * 0.4 }, armL: { rx: arm }, foreL: { rx: curve(p, [[0, 0], [LOOSE * 0.75, -0.5], [LOOSE + 0.04, 0.3], [0.62, 0.25], [1, 0]]) }, spark: { s: curve(p, [[0, 1], [LOOSE * 0.9, 1.7], [LOOSE + 0.03, 0.15], [0.66, 0.15], [1, 1]]) }, armR: { rx: -lean * 0.8 } };
    },
    hit: (p) => {
      const k = curve(p, [[0, 0], [0.3, 1], [1, 0]]);
      return { ...lick(p * TAU * 2, k * 0.8), body: { z: -k * 0.04 }, chest: { rx: -k * 0.3 }, head: { rx: k * 0.2 }, armL: { rx: -k * 0.3 }, x1: { rx: k * 0.25 } };
    },
    idle: (p) => {
      const [a, k] = [p * TAU * 2, envelope(p, 1, 0.2)];
      return { ...lick(a, k), body: { y: Math.sin(a) * 0.02 * k }, head: { ry: Math.sin(p * TAU) * 0.35 * k }, spark: { s: 1 + Math.sin(a) * 0.2 * k }, x1: { rx: Math.sin(a - 0.6) * 0.1 * k }, armR: { rx: -0.2 * k } };
    },
  },
};
