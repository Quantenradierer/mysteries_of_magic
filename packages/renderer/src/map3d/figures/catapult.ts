// The Catapult (docs/art/models-3d.md, D): a heavy wooden frame on four wheels. Its arm lies back with the stone in the cup
// and throws at the moment the shot leaves.
import { type Kit, shape } from "../kit";
import { curve, LOOSE } from "../motion";
import type { Gait, Pose } from "../rig";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { boulder, stony } from "../places/parts";
import { DARK_OAK, HALF, IRON, jolt, lashing, line, rivets, OAK, ROPE, rolled, shaken, spoked, stoneAt, thrown, turnsOf } from "./machines";
import { both, CREAM, GOLD, shade } from "./soldier";

const R = 0.135;
const AXLES = [["wheel", 0.235], ["wheelB", -0.235]] as const;
const FRAME = "x16";
const PIN: V3 = [0, 0.27, -0.02];
const FLAG = "x3";

const roll = (rx: number): Pose => ({ wheel: { rx }, wheelB: { rx } });
const shoot = (p: number): Pose => {
  // It jumps as the arm strikes the bar, rolls back and is pushed forward again.
  const back = curve(p, [[LOOSE, 0], [LOOSE + 0.12, -0.055], [0.7, -0.05], [1, 0]]);
  return {
    arm: { rx: thrown(p, 1.72, 0.06) },
    x1: { s: stoneAt(p) },
    // The winch lets go, and winds the arm down again.
    x2: { rx: curve(p, [[LOOSE - 0.08, 0], [LOOSE + 0.12, 2.6], [0.68, 2.6], [1, 0]]) },
    [FRAME]: { rx: curve(p, [[LOOSE - 0.02, 0], [LOOSE + 0.06, 0.075], [LOOSE + 0.16, -0.025], [LOOSE + 0.26, 0.01], [1, 0]]), y: curve(p, [[LOOSE - 0.02, 0], [LOOSE + 0.06, 0.02], [LOOSE + 0.15, 0], [1, 0]]), z: back },
    ...roll(back / R),
    [FLAG]: { ry: curve(p, [[LOOSE, 0], [LOOSE + 0.12, 0.6], [0.8, -0.2], [1, 0]]) },
  };
};
export const CATAPULT: Gait = {
  walk: "ride",
  strike: "chop",
  shoot: "cast",
  own: {
    shoot,
    walk: (at, cells) => ({ ...roll(rolled(at, cells, turnsOf(R))), [FRAME]: jolt(at, cells), arm: { rx: jolt(at, cells).rx! * 1.5 }, [FLAG]: { ry: jolt(at, cells).rx! * 18 } }),
    // Close by, it rolls into the enemy and lets the arm come down.
    strike: (p) => {
      const z = curve(p, [[0, 0], [0.3, -0.07], [0.55, 0.08], [0.7, 0.06], [1, 0]]);
      return { [FRAME]: { z, rx: curve(p, [[0, 0], [0.3, -0.05], [0.56, 0.1], [0.75, -0.02], [1, 0]]) }, ...roll(z / R), arm: { rx: curve(p, [[0, 0], [0.3, 0], [0.55, 1.3], [0.68, 1.3], [1, 0]]) } };
    },
    hit: (p) => ({ [FRAME]: shaken(p), ...roll(shaken(p).z! / R) }),
    idle: (p) => ({ arm: { rx: curve(p, [[0, 0], [0.3, 0.14], [0.45, 0.14], [0.8, 0], [1, 0]]) }, x2: { rx: curve(p, [[0, 0], [0.3, -0.9], [0.45, -0.9], [0.8, 0], [1, 0]]) }, [FLAG]: { ry: Math.sin(p * Math.PI * 4) * 0.3 * curve(p, [[0, 0], [0.3, 1], [0.7, 1], [1, 0]]) } }),
  },
};

export function catapult(k: Kit, banner: number): void {
  k.part(FRAME, [0, 0, 0], () => {
    for (const [name, z] of AXLES) {
      line(k, [-0.25, R, z], [0.25, R, z], 0.018, DARK_OAK);
      k.part(name, [0, R, z], () => both((s) => k.group({ x: s * 0.262, y: R, z }, () => spoked(k, R, s, { wide: 0.024, spokes: 4, thick: 0.26, round: 20 }))));
    }
    // The bed: two long beams with cross-beams, iron on their ends.
    both((s) => {
      k.add(shape.box(0.062, 0.075, 0.74), (_x, _y, z) => (Math.abs(z) > 0.34 ? IRON : OAK), { x: s * 0.185, y: 0.185 });
      k.add(shape.box(0.07, 0.083, 0.05), IRON, { x: s * 0.185, y: 0.185, z: 0.352, shine: 0.4 }).add(shape.box(0.07, 0.083, 0.05), IRON, { x: s * 0.185, y: 0.185, z: -0.352, shine: 0.4 });
      // The side frames: an upright with a brace before and behind it.
      k.add(sweep([{ at: [s * 0.185, 0.2, 0.05], w: 0.03, h: 0.045 }, { at: [s * 0.17, 0.63, 0.05], w: 0.026, h: 0.036 }], { sides: 4, turn: Math.PI / 4, square: 20 }), shade(OAK, 1.08), { facet: true });
      line(k, [s * 0.185, 0.21, 0.3], [s * 0.172, 0.56, 0.06], 0.033, OAK, { sides: 4 });
      line(k, [s * 0.185, 0.21, -0.23], [s * 0.172, 0.56, 0.03], 0.033, OAK, { sides: 4 });
      k.add(shape.box(0.07, 0.05, 0.09), IRON, { x: s * 0.17, y: 0.6, z: 0.05, shine: 0.4 });
      // Rope round the joints of the frame, and bolts through its irons.
      lashing(k, { x: s * 0.178, z: 0.05 }, 0.056, 0.505, 0.565);
      lashing(k, { x: s * 0.185, y: 0.21, z: 0.3, rx: -0.6 }, 0.05, 0.01, 0.06);
      lashing(k, { x: s * 0.185, y: 0.21, z: -0.23, rx: 0.66 }, 0.05, 0.01, 0.06);
      rivets(k, [[s * 0.222, 0.165, 0.352], [s * 0.222, 0.205, 0.352], [s * 0.222, 0.165, -0.352], [s * 0.222, 0.205, -0.352], [s * 0.207, 0.6, 0.027], [s * 0.207, 0.6, 0.073]], 0.011, 0xc3ccd4);
      // Struts under the bed, from the axles.
      for (const z of [0.12, -0.12]) line(k, [s * 0.15, R, z * 1.9], [s * 0.15, 0.17, z * 0.8], 0.014, DARK_OAK, { sides: 4 });
      // A cloth in the owner's colour hangs in each side frame.
      const cloth = (y: number, wide: number, out: number): V3[] => [-1, -0.33, 0.33, 1].map((t): V3 => [s * (0.212 + out + (t === -0.33 ? 0.012 : 0)), y - (y < 0.3 && Math.abs(t) < 0.5 ? 0.035 : 0), 0.045 + t * wide]);
      k.add(sheet([cloth(0.27, 0.115, 0.012), cloth(0.3, 0.112, 0.012), cloth(0.42, 0.095, 0.006), cloth(0.52, 0.075, 0)], 0), (_x, y) => (y < 0.29 ? GOLD : banner), { crisp: true });
      k.add(sweep([{ at: [s * 0.2, 0.2, PIN[2]], w: 0.052 }, { at: [s * 0.222, 0.2, PIN[2]], w: 0.052 }], { sides: 8, side: [0, 0, 1] }), IRON, { shine: 0.5 });
    });
    for (const z of [0.32, -0.32]) k.add(shape.box(0.4, 0.05, 0.06), DARK_OAK, { y: 0.19, z });
    for (let i = 0; i < 3; i++) k.add(shape.box(0.31, 0.02, 0.085), 0xc99258, { y: 0.215, z: 0.11 + i * 0.09 });
    // The bar that stops the arm, padded with hide.
    k.add(shape.box(0.42, 0.05, 0.05), shade(OAK, 1.1), { y: 0.645, z: 0.05 });
    both((s) => k.add(shape.box(0.05, 0.075, 0.07), IRON, { x: s * 0.194, y: 0.645, z: 0.05, shine: 0.4 }));
    k.add(sweep([-0.075, -0.06, 0, 0.06, 0.075].map((x, i) => ({ at: [x, 0.645, 0.044] as V3, w: i % 4 ? 0.05 : 0.036 })), { sides: 8, side: [0, 0, 1] }), 0xc8a57a);
    // The skein of twisted rope the arm sits in.
    k.add(sweep(Array.from({ length: 9 }, (_, i) => ({ at: [-0.16 + i * 0.04, PIN[1] - 0.03, PIN[2]] as V3, w: i % 2 ? 0.042 : 0.034 })), { sides: 7, side: [0, 0, 1] }), (x) => (Math.floor((x + 0.2) / 0.04) % 2 ? ROPE : shade(ROPE, 0.82)), { crisp: true });
    k.part("arm", [PIN[0], PIN[1] - 0.03, PIN[2]], () => {
      k.group({ y: PIN[1] - 0.03, z: PIN[2], rx: -1.12 }, () => {
        k.add(sweep([{ at: [0, -0.07, 0], w: 0.03 }, { at: [0, 0.1, 0], w: 0.036, h: 0.032 }, { at: [0, 0.42, 0], w: 0.026, h: 0.024 }], { sides: 4, turn: Math.PI / 4, square: 12 }), 0xc48a50, { facet: true });
        for (const y of [0.13, 0.4]) k.add(shape.box(0.066, 0.026, 0.06), IRON, { y, shine: 0.4 });
        lashing(k, {}, 0.043, 0.22, 0.31, 4);
        k.group({ y: 0.485, z: 0.012, rx: HALF - 0.45 }, () => k.add(lathe([[0.035, -0.045], [0.078, -0.012], [0.094, 0.032], [0.074, 0.028], [0.03, -0.012]], 9), (_x, y) => (y > 0.02 ? IRON : y < -0.02 ? shade(DARK_OAK, 0.9) : shade(DARK_OAK, 1.15)), { shine: 0.25, crisp: true }));
        k.part("x1", [0, 0.5, 0.05], () => k.add(boulder(0.088, 5, 1, { sunk: 9 }), stony(0x8d867c, 0xd0c9bc, 0.088), { y: 0.505, z: 0.055 }));
      });
    });
    // The winch behind, with four spokes and its rope to the arm.
    const w: V3 = [0, 0.255, -0.34];
    both((s) => k.add(shape.box(0.03, 0.12, 0.07), OAK, { x: s * 0.17, y: 0.25, z: w[2] }));
    k.part("x2", w, () => {
      k.add(sweep([{ at: [-0.24, w[1], w[2]], w: 0.016 }, { at: [0.24, w[1], w[2]], w: 0.016 }], { sides: 6, side: [0, 0, 1] }), DARK_OAK);
      k.add(sweep([{ at: [-0.07, w[1], w[2]], w: 0.03 }, { at: [0.07, w[1], w[2]], w: 0.03 }], { sides: 8, side: [0, 0, 1] }), ROPE);
      both((s) => { for (const rx of [0.4, 0.4 + HALF]) k.add(shape.box(0.016, 0.19, 0.018), OAK, { x: s * 0.235, y: w[1], z: w[2], rx }); });
    });
    // Stones ready on the bed, and the pennon of the owner on the frame.
    for (const [x, z, r] of [[-0.09, 0.2, 0.055], [0.06, 0.24, 0.06], [-0.01, 0.13, 0.05]] as const) k.add(boulder(r * 1.08, Math.round(z * 100), 1, { sunk: 0.7 }), stony(0x8d867c, 0xcdc6b9, r), { x, y: 0.225 + r * 0.7, z });
    line(k, [-0.17, 0.64, 0.05], [-0.17, 0.95, 0.05], 0.011, DARK_OAK, { sides: 5 });
    k.add(shape.gem(0.02), GOLD, { x: -0.17, y: 0.965, z: 0.05, shine: 0.6 });
    k.part(FLAG, [-0.17, 0.88, 0.05], () => k.add(sheet([[-0.17, 0.8, 0.04], [-0.155, 0.83, -0.08], [-0.18, 0.86, -0.2]].map((a, i) => [a as unknown as V3, [a[0]!, [0.94, 0.915, 0.875][i]!, a[2]!] as V3]), 0), banner));
    k.add(plate([[-0.06, -0.05], [0, -0.07], [0.06, -0.05], [0.06, 0.05], [-0.06, 0.05]], 0.014, 0.003), CREAM, { y: 0.2, z: 0.383 });
    k.add(plate([[-0.044, -0.036], [0, -0.052], [0.044, -0.036], [0.044, 0.036], [-0.044, 0.036]], 0.014, 0.003), banner, { y: 0.2, z: 0.39 });
  });
}
