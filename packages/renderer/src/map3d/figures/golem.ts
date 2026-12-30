// The Golem (docs/art/models-3d.md, D): the dwarves' walking furnace. Blocks of stone held by riveted iron, huge fists, a
// small head sunk between the shoulders, a fire behind the grate in its chest and two chimneys on its back.
import { type Kit, shape } from "../kit";
import { curve, envelope, TAU } from "../motion";
import type { Gait, Pose } from "../rig";
import { lathe, plate, sweep, type V3 } from "../shapes";
import { between, HALF, puff } from "./machines";
import { both, GOLD, shade } from "./soldier";

const STONE = 0xa9a49b;
const PALE = 0xc3bdb1;
const IRON = 0x788390;
const FIRE = 0xff8a22;
const [SMOKE, HEART] = ["x1", "x2"] as const;

const smoke = (t: number): Pose => ({ [SMOKE]: { y: t * 0.13, z: -t * 0.05, s: 1 + t * 1.2 } });

const walk = (at: number, cells: number): Pose => {
  // Slow, heavy steps: the trunk sways over the standing leg and drops onto each foot.
  const k = envelope(at, cells, 0.3);
  const a = at * TAU * 1.05;
  const s = Math.sin(a) * k;
  const up = (phase: number): number => Math.max(0, Math.cos(phase)) * k;
  return {
    body: { y: (Math.abs(Math.cos(a)) * 0.028 - 0.006) * k, rz: -Math.cos(a) * 0.055 * k, rx: 0.06 * k },
    legL: { rx: -s * 0.55 - up(a) * 0.15 }, legR: { rx: s * 0.55 - up(a + Math.PI) * 0.15 },
    shinL: { rx: up(a) * 0.6 }, shinR: { rx: up(a + Math.PI) * 0.6 },
    chest: { ry: s * 0.2 }, head: { ry: -s * 0.18 },
    armL: { rx: s * 0.4 }, armR: { rx: -s * 0.4 },
    foreL: { rx: -Math.max(0, -s) * 0.3 }, foreR: { rx: -Math.max(0, s) * 0.3 },
    ...smoke(k * (0.75 + 0.25 * Math.sin(at * 9))),
  };
};
/** Both fists go up over the head and come down together. */
const strike = (p: number): Pose => {
  const arm = curve(p, [[0, 0], [0.36, -2.75], [0.44, -2.75], [0.58, -0.75], [0.72, -0.7], [1, 0]]);
  const fore = curve(p, [[0, 0], [0.36, -0.6], [0.44, -0.6], [0.58, 0.05], [1, 0]]);
  const lean = curve(p, [[0, 0], [0.38, -0.16], [0.58, 0.34], [0.74, 0.3], [1, 0]]);
  return {
    body: { rx: lean * 0.45, y: curve(p, [[0, 0], [0.4, 0.02], [0.58, -0.01], [1, 0]]) }, chest: { rx: lean }, head: { rx: -lean * 0.6 },
    armL: { rx: arm, rz: -curve(p, [[0, 0], [0.36, 0.25], [0.58, 0.3], [1, 0]]) }, armR: { rx: arm, rz: curve(p, [[0, 0], [0.36, 0.25], [0.58, 0.3], [1, 0]]) },
    foreL: { rx: fore }, foreR: { rx: fore }, legL: { rx: -lean * 0.8 }, legR: { rx: lean * 0.5 }, shinL: { rx: Math.max(0, lean) * 0.8 },
    [HEART]: { s: 1 + curve(p, [[0, 0], [0.45, 0.14], [1, 0]]) }, ...smoke(curve(p, [[0, 0], [0.5, 1], [0.7, 1], [1, 0]])),
  };
};
export const GOLEM: Gait = {
  walk: "march",
  strike: "chop",
  own: {
    walk,
    strike,
    idle: (p) => {
      const look = Math.sin(p * TAU) * envelope(p, 1, 0.25);
      return { head: { ry: look * 0.5 }, chest: { ry: look * 0.08 }, foreL: { rx: -envelope(p, 1, 0.4) * 0.5 }, foreR: { rx: -envelope(p, 1, 0.4) * 0.5 }, [HEART]: { s: 1 + 0.1 * Math.sin(p * TAU * 2) ** 2 * envelope(p, 1, 0.2) }, ...smoke(curve(p, [[0, 0], [0.4, 1], [0.6, 0.9], [1, 0]])) };
    },
  },
};

/** A hewn block along a line, broader where the rings say. */
const block = (k: Kit, points: readonly (readonly [at: V3, w: number, h?: number])[], colour: number, sides = 6, turn = 0.4): void => void k.add(sweep(points.map(([at, w, h]) => ({ at, w, h: h ?? w })), { sides, turn, ends: [0.006, 0.006] }), (x, y, z) => ((Math.sin(x * 91) + Math.sin(y * 67) + Math.sin(z * 83)) > 0.7 ? shade(colour, 1.13) : (Math.sin(x * 57 + 2) + Math.sin(y * 73 + 1) + Math.sin(z * 61)) > 0.9 ? shade(colour, 0.88) : colour), { facet: true, crisp: true });
/** An iron band round a limb, with rivets. */
function band(k: Kit, a: V3, b: V3, t: number, w: number, wide = 0.022): void {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  k.add(sweep([{ at: between(a, b, t - wide / long), w }, { at: between(a, b, t + wide / long), w }], { sides: 8, ends: [0, 0] }), IRON, { shine: 0.55 });
  const [x, y, z] = between(a, b, t);
  for (const d of [-0.6, 0, 0.6, HALF, -HALF, Math.PI - 0.6, Math.PI, Math.PI + 0.6]) k.add(shape.gem(0.012), GOLD, { x: x + Math.sin(d) * w, y, z: z + Math.cos(d) * w, shine: 0.6 });
}

export function golem(k: Kit, banner: number): void {
  both((s) => {
    const [hip, knee, foot]: V3[] = [[s * 0.11, 0.35, 0], [s * 0.135, 0.2, 0.025], [s * 0.145, 0.05, 0]];
    k.part(s > 0 ? "legL" : "legR", hip!, () => {
      block(k, [[[s * 0.105, 0.37, 0], 0.07], [[s * 0.12, 0.29, 0.01], 0.085], [knee!, 0.066]], STONE);
      k.part(s > 0 ? "shinL" : "shinR", knee!, () => {
        // A knee plate drawn to a point, with a boss on it.
        k.add(plate([[-0.034, 0.055], [-0.056, 0.012], [-0.038, -0.045], [0, -0.075], [0.038, -0.045], [0.056, 0.012], [0.034, 0.055]], 0.02, 0.008), (_x, y) => shade(IRON, 1 + y * 2.4), { x: knee![0], y: knee![1], z: knee![2] + 0.072, rx: -0.12, shine: 0.55 });
        k.add(shape.gem(0.02), GOLD, { x: knee![0], y: knee![1] + 0.008, z: knee![2] + 0.09, shine: 0.6 });
        block(k, [[knee!, 0.066], [[s * 0.142, 0.12, 0.005], 0.092], [[s * 0.145, 0.045, 0], 0.082]], PALE);
        band(k, knee!, foot!, 0.55, 0.102);
        k.add(sweep([{ at: [s * 0.15, 0.036, -0.085], w: 0.075, h: 0.036 }, { at: [s * 0.15, 0.045, 0.02], w: 0.092, h: 0.045 }, { at: [s * 0.155, 0.032, 0.13], w: 0.088, h: 0.032 }], { sides: 4, turn: Math.PI / 4, square: 9, ends: [0.01, 0.014] }), IRON, { shine: 0.45, facet: true });
      });
    });
  });
  // The hips, and a cloth in the owner's colour before them.
  block(k, [[[0, 0.3, 0], 0.13, 0.095], [[0, 0.37, 0], 0.17, 0.12], [[0, 0.43, 0], 0.14, 0.11]], STONE, 8);
  k.add(sweep([{ at: [0, 0.375, 0], w: 0.186, h: 0.137 }, { at: [0, 0.42, 0], w: 0.176, h: 0.137 }], { sides: 10 }), IRON, { shine: 0.5 });
  for (const z of [1, -1]) k.add(plate([[-0.062, 0.03], [-0.07, -0.13], [0, -0.17], [0.07, -0.13], [0.062, 0.03]], 0.014, 0.003), banner, { y: 0.375, z: z * 0.148, rx: -z * 0.12 }).add(shape.gem(0.036), GOLD, { y: 0.395, z: z * 0.146, s: [1, 1, 0.5], shine: 0.7 });
  // Plates over each hip.
  both((s) => k.add(plate([[-0.06, 0.03], [-0.068, -0.07], [0, -0.1], [0.068, -0.07], [0.06, 0.03]], 0.016, 0.005), (_x, y) => shade(IRON, 1.02 + y * 1.6), { x: s * 0.186, y: 0.385, ry: s * HALF, rz: 0, shine: 0.5 }));
  k.part("chest", [0, 0.42, 0], () => {
    // Two lames over the belly, one under the other.
    for (const [y, w, h] of [[0.43, 0.168, 0.14], [0.468, 0.192, 0.158]] as const) k.add(sweep([{ at: [0, y - 0.022, 0.004], w: w + 0.008, h: h + 0.008 }, { at: [0, y + 0.024, 0.006], w, h }], { sides: 14, square: 2.5 }), (_x, py) => shade(IRON, py < y ? 0.8 : 1.12), { shine: 0.5 });
    // A collar round the neck.
    k.add(sweep([{ at: [0, 0.775, 0.005], w: 0.165, h: 0.145 }, { at: [0, 0.825, 0.02], w: 0.142, h: 0.13 }, { at: [0, 0.83, 0.02], w: 0.115, h: 0.105 }], { sides: 12 }), (_x, y) => (y > 0.815 ? GOLD : shade(IRON, 0.85)), { shine: 0.55, crisp: true });
    // On its back the door of the boiler with a wheel to close it, and hot vents below.
    k.group({ y: 0.605, z: -0.176, ry: Math.PI }, () => {
      k.add(lathe([[0.084, 0], [0.084, 0.016], [0.066, 0.024]], 14, { ends: ["open", 0.004] }), (x, _y, z) => (Math.hypot(x, z) > 0.07 ? 0x59626c : shade(IRON, 1.12)), { rx: HALF, shine: 0.5, crisp: true });
      for (let i = 0; i < 6; i++) k.add(shape.gem(0.011), GOLD, { x: Math.cos((i / 6) * TAU) * 0.075, y: Math.sin((i / 6) * TAU) * 0.075, z: 0.02, shine: 0.6 });
      k.add(sweep(Array.from({ length: 11 }, (_, i) => ({ at: [Math.cos((i / 10) * TAU) * 0.038, Math.sin((i / 10) * TAU) * 0.038, 0.044] as V3, w: 0.009 })), { sides: 4, ends: ["open", "open"], side: [0, 0, 1] }), GOLD, { shine: 0.6 });
      for (const rz of [0, HALF]) k.add(shape.box(0.074, 0.01, 0.01), GOLD, { z: 0.042, rz, shine: 0.6 });
      k.add(shape.cylinder(0.012, 0.012, 0.03, 6), 0x59626c, { z: 0.032, rx: HALF });
    });
    // The trunk: a riveted iron barrel between shoulders of stone.
    k.add(sweep([{ at: [0, 0.41, 0], w: 0.15, h: 0.125 }, { at: [0, 0.52, 0.01], w: 0.215, h: 0.175 }, { at: [0, 0.66, 0.008], w: 0.245, h: 0.185 }, { at: [0, 0.76, -0.01], w: 0.2, h: 0.15 }, { at: [0, 0.81, -0.02], w: 0.11, h: 0.1 }], { sides: 16, square: 2.6, ends: ["open", 0] }), (_x, y) => shade(IRON, 0.9 + (y - 0.41) * 0.7), { shine: 0.5 });
    for (const [y, w, h] of [[0.5, 0.21, 0.172], [0.71, 0.238, 0.182]] as const) {
      k.add(sweep([{ at: [0, y - 0.018, 0.006], w, h }, { at: [0, y + 0.018, 0.006], w: w + 0.008, h: h + 0.004 }], { sides: 12, square: 2.6 }), shade(IRON, 0.82), { shine: 0.5 });
      for (const a of [-0.95, -0.55, 0.55, 0.95, Math.PI - 0.95, Math.PI - 0.5, Math.PI, Math.PI + 0.5, Math.PI + 0.95]) k.add(shape.gem(0.016), GOLD, { x: Math.sin(a) * w * 1.12, y, z: 0.006 + Math.cos(a) * h * 1.12, shine: 0.6 });
    }
    // The fire behind its grate.
    k.group({ y: 0.6, z: 0.188, rx: -0.06 }, () => {
      k.part(HEART, [0, 0, 0], () => k.add(plate(Array.from({ length: 10 }, (_, i): [number, number] => [Math.cos((i / 10) * TAU) * 0.082, Math.sin((i / 10) * TAU) * 0.082]), 0.012), (x, y) => (Math.hypot(x, y) < 0.05 ? 0xffe48a : FIRE), { glow: true, z: 0.004 }));
      k.add(sweep(Array.from({ length: 13 }, (_, i) => ({ at: [Math.cos((i / 12) * TAU) * 0.094, Math.sin((i / 12) * TAU) * 0.094, 0.01] as V3, w: 0.018 })), { sides: 5, ends: ["open", "open"], side: [0, 0, 1] }), 0x59626c, { shine: 0.5 });
      for (const x of [-0.045, 0, 0.045]) k.add(shape.box(0.015, 0.17 - Math.abs(x) * 0.7, 0.014), 0x4c545d, { x, z: 0.022 });
    });
    // Two chimneys.
    both((s) => {
      k.add(sweep([{ at: [s * 0.09, 0.68, -0.14], w: 0.045 }, { at: [s * 0.095, 0.95, -0.165], w: 0.036 }, { at: [s * 0.095, 0.97, -0.166], w: 0.052 }, { at: [s * 0.095, 1.01, -0.168], w: 0.052 }, { at: [s * 0.095, 1.012, -0.168], w: 0.032 }], { sides: 8, ends: ["open", 0] }), (_x, y) => (y > 0.96 ? 0x59626c : IRON), { shine: 0.45 });
    });
    k.part(SMOKE, [0, 0.95, -0.165], () => both((s) => puff(k, 0.032, 0xf0ede6, { x: s * 0.095, y: 0.965, z: -0.166 })));
    k.part("head", [0, 0.8, 0.03], () => {
      block(k, [[[0, 0.79, 0.035], 0.085, 0.08], [[0, 0.86, 0.045], 0.1, 0.092], [[0, 0.93, 0.03], 0.085, 0.078]], PALE, 8);
      // A visor of iron with burning eyes, and a heavy jaw.
      k.add(sweep([{ at: [0, 0.895, 0.042], w: 0.108, h: 0.1 }, { at: [0, 0.935, 0.035], w: 0.1, h: 0.092 }, { at: [0, 0.965, 0.028], w: 0.06, h: 0.055 }], { sides: 8, turn: 0.4, ends: [0, 0.008] }), IRON, { shine: 0.55, facet: true });
      k.add(shape.box(0.14, 0.036, 0.02), 0x2c2826, { y: 0.873, z: 0.128 });
      both((s) => k.add(shape.box(0.036, 0.024, 0.012), 0xffb83a, { x: s * 0.036, y: 0.873, z: 0.137, glow: true }));
      k.add(shape.box(0.13, 0.05, 0.05), IRON, { y: 0.82, z: 0.112, shine: 0.45 });
    });
    both((s) => {
      const [shoulder, elbow, fist]: V3[] = [[s * 0.265, 0.72, -0.005], [s * 0.36, 0.52, 0.015], [s * 0.37, 0.29, 0.07]];
      k.part(s > 0 ? "armL" : "armR", shoulder!, () => {
        // The shoulder: a boulder under a plate in the owner's colour with an iron edge.
        block(k, [[[s * 0.2, 0.72, -0.005], 0.09], [[s * 0.28, 0.725, -0.005], 0.125], [[s * 0.36, 0.69, 0], 0.085]], STONE, 7);
        k.group({ x: s * 0.285, y: 0.75, z: -0.004, rz: -s * 0.42 }, () => {
          // Three plates, each over the next: iron below, then the owner's colour, a gold boss on top.
          k.add(lathe([[0.15, -0.042], [0.154, -0.03], [0.136, 0.008]], 14, { ends: ["open", "open"] }), (_x, y) => shade(IRON, y < -0.035 ? 0.8 : 1.1), { shine: 0.5 });
          k.add(lathe([[0.143, -0.002], [0.147, 0.006], [0.141, 0.018]], 14, { ends: ["open", "open"] }), GOLD, { shine: 0.6 });
          k.add(lathe([[0.139, 0.014], [0.126, 0.046], [0.108, 0.064]], 14, { ends: ["open", "open"] }), (_x, y) => shade(banner, y < 0.03 ? 0.88 : 1.04), { shine: 0.3 });
          k.add(lathe([[0.113, 0.056], [0.112, 0.066], [0.085, 0.088], [0.045, 0.101]], 14, { ends: ["open", 0.006] }), (_x, y) => (y < 0.062 ? GOLD : shade(banner, 1.08)), { shine: 0.3 });
          k.add(lathe([[0.032, 0.098], [0.026, 0.112]], 8, { ends: ["open", 0.01] }), GOLD, { shine: 0.7 });
          for (let i = 0; i < 8; i++) k.add(shape.gem(0.012), GOLD, { x: Math.cos((i / 8) * TAU) * 0.147, y: -0.018, z: Math.sin((i / 8) * TAU) * 0.147, shine: 0.6 });
        });
        block(k, [[between(shoulder!, elbow!, 0.25), 0.066], [between(shoulder!, elbow!, 0.75), 0.076], [elbow!, 0.06]], PALE);
        k.part(s > 0 ? "foreL" : "foreR", elbow!, () => {
          k.add(shape.rock(0.066, 1), IRON, { x: elbow![0], y: elbow![1], z: elbow![2], shine: 0.5 });
          block(k, [[elbow!, 0.06], [between(elbow!, fist!, 0.5), 0.1], [between(elbow!, fist!, 0.78), 0.09]], STONE, 7);
          band(k, elbow!, fist!, 0.5, 0.112, 0.026);
          // The fist: a block with four fingers.
          k.group({ x: fist![0], y: fist![1], z: fist![2], rx: -0.25 }, () => {
            k.add(sweep([{ at: [0, -0.07, 0], w: 0.07, h: 0.08 }, { at: [0, 0, 0], w: 0.092, h: 0.1 }, { at: [0, 0.055, 0], w: 0.07, h: 0.08 }], { sides: 4, turn: Math.PI / 4, square: 6, ends: [0.01, 0.01] }), PALE, { facet: true });
            for (let i = 0; i < 4; i++) k.add(shape.box(0.05, 0.05, 0.043), STONE, { x: -s * 0.045, y: -0.075, z: -0.07 + i * 0.047 });
            k.add(shape.box(0.05, 0.075, 0.045), STONE, { x: -s * 0.055, y: -0.02, z: 0.09 });
          });
        });
      });
    });
  });
}
