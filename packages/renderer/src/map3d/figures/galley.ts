// The Galley (docs/art/models-3d.md, D): broader than the trireme, one row of long oars, two three-cornered sails and a
// platform for archers on the bow.
import { type Kit, shape } from "../kit";
import { curve, LOOSE } from "../motion";
import type { Gait, Pose } from "../rig";
import { sweep, type V3 } from "../shapes";
import { DARK_OAK, HALF, line } from "./machines";
import { type Banks, foam, heel, HULL, hull, lateen, mast, oars, onHull, pennant, ram, sail, sailor, shrouds, type Station, swell } from "./ships";
import { both, CREAM, GOLD } from "./soldier";

const STATIONS: readonly Station[] = [
  { z: -0.56, water: 0.07, rail: 0.115, y: 0.27 },
  { z: -0.44, water: 0.115, rail: 0.155, y: 0.235 },
  { z: -0.26, water: 0.142, rail: 0.185, y: 0.195 },
  { z: 0, water: 0.15, rail: 0.196, y: 0.18 },
  { z: 0.22, water: 0.135, rail: 0.182, y: 0.19 },
  { z: 0.4, water: 0.085, rail: 0.128, y: 0.215 },
  { z: 0.56, water: 0.012, rail: 0.018, y: 0.25 },
];
const BANKS: Banks = [["x1", "x2"]];
const FLAGS = ["x3", "x4"] as const;

/** The archers lean back to draw and forward as they loose. */
const loose = (p: number): Pose => ({
  x5: { rx: curve(p, [[0, 0], [LOOSE * 0.75, -0.3], [LOOSE - 0.02, -0.3], [LOOSE + 0.07, 0.16], [0.7, 0.08], [1, 0]]) },
  [HULL]: { rx: curve(p, [[LOOSE, 0], [LOOSE + 0.12, -0.012], [1, 0]]) },
});

export const GALLEY: Gait = {
  walk: "ride",
  strike: "bite",
  shoot: "bow",
  own: { walk: (at, cells, offset) => sail(at, cells, offset, BANKS, FLAGS), strike: (p) => ram(p, BANKS), shoot: loose, hit: heel, idle: (p) => swell(p, FLAGS) },
};

/** A sailor with a bow. */
function archer(k: Kit, at: V3, banner: number): void {
  sailor(k, at, banner, { s: 1.05 });
  k.group({ x: at[0] - 0.014, y: at[1] + 0.075, z: at[2] + 0.05 }, () => {
    k.add(sweep([-1, -0.5, 0, 0.5, 1].map((t) => ({ at: [0, t * 0.066, -t * t * 0.026] as V3, w: 0.0055 })), { sides: 4 }), 0x7a4a26);
    line(k, [0.014, 0, -0.036], [0, 0, 0.004], 0.009, banner, { sides: 4 });
  });
}

export function galley(k: Kit, banner: number): void {
  foam(k, STATIONS);
  k.part(HULL, [0, 0, 0], () => {
    hull(k, STATIONS, { wood: 0xa56a3a, low: 0x7a4b2b, band: banner, rail: GOLD, deck: 0xcfa066, sunk: 0.04 });
    both((s) => {
      oars(k, s > 0 ? "x1" : "x2", s, [0.17, 0.115, -0.3], 8, 0.082, [0.21, 0.108, 0.07]);
      line(k, onHull(STATIONS, 1, 0.9, s * 1.1), [s * 0.17, 0.006, -0.56], 0.012, DARK_OAK);
    });
    // The archers' platform on the bow: a floor on posts with a wall of boards, and three of them.
    k.group({ z: 0.33 }, () => {
      k.add(shape.box(0.25, 0.09, 0.2), 0x9a6638, { y: 0.225 });
      k.add(shape.box(0.29, 0.02, 0.24), 0xd2a568, { y: 0.278 });
      const board = (x: number, z: number, w: number, turn: number): void => {
        for (let i = 0; i < 4; i++) k.group({ x, y: 0.315, z, ry: turn }, () => k.add(shape.box(w / 4 - 0.006, i % 2 ? 0.055 : 0.075, 0.016), i % 2 ? CREAM : banner, { x: ((i - 1.5) * w) / 4, y: i % 2 ? 0 : 0.01 }));
      };
      board(0, 0.115, 0.29, 0);
      both((s) => board(s * 0.14, 0, 0.23, HALF));
      k.part("x5", [0, 0.288, -0.01], () => {
        archer(k, [0, 0.288, 0.05], banner);
        both((s) => archer(k, [s * 0.075, 0.288, -0.02], banner));
      });
    });
    // A cabin under a round awning at the stern.
    k.add(shape.box(0.22, 0.08, 0.17), 0x9a6638, { y: 0.255, z: -0.42 });
    k.add(sweep([-0.53, -0.5, -0.44, -0.4, -0.34, -0.31].map((z) => ({ at: [0, 0.29, z] as V3, w: 0.125, h: 0.075 })), { sides: 10 }), (_x, _y, z) => (z < -0.5 || z > -0.34 || (z < -0.4 && z > -0.44) ? GOLD : CREAM), { crisp: true });
    // Benches for the rowers, a chest and two barrels amidships.
    for (let i = 0; i < 6; i++) k.add(shape.box(0.29, 0.014, 0.024), 0x9a6638, { y: 0.158, z: -0.27 + i * 0.075 });
    k.add(shape.box(0.05, 0.034, 0.07), 0x7a4b2b, { x: -0.06, y: 0.17, z: 0.02 });
    // The beak over the bow.
    k.add(sweep([{ at: [0, 0.215, 0.5], w: 0.024, h: 0.022 }, { at: [0, 0.25, 0.64], w: 0.015, h: 0.015 }, { at: [0, 0.275, 0.74], w: 0.006, h: 0.006 }], { sides: 5, ends: ["open", 0.006] }), GOLD, { shine: 0.6 });
    // Two masts, each with a slanting yard. Stripes run with the yard, and the sails swing out, so that they show from ahead.
    const stripes = (_t: number, v: number): number => (v > 0.74 || (v > 0.25 && v < 0.5) ? CREAM : banner);
    mast(k, 0.1, 0.13, 0.9, 0.018);
    k.group({ z: 0.1, ry: -0.6 }, () => lateen(k, [0.024, 0.42, 0.3], [0.024, 1.13, -0.26], [0.06, 0.36, -0.25], 0.13, stripes));
    mast(k, -0.24, 0.14, 0.72, 0.015);
    k.group({ z: -0.24, ry: -0.6 }, () => lateen(k, [0.02, 0.4, 0.22], [0.02, 0.91, -0.19], [0.05, 0.41, -0.22], 0.1, stripes));
    shrouds(k, STATIONS, 0.1, 0.86, 0.1);
    shrouds(k, STATIONS, -0.24, 0.69, 0.09);
    pennant(k, "x3", [0, 0.9, 0.1], 0.17, 0.06, GOLD);
    pennant(k, "x4", [0, 0.72, -0.24], 0.14, 0.05, GOLD);
    sailor(k, [0.06, 0.15, -0.1], banner, { hat: 0xd9c49a });
  });
}
