// The Trireme (docs/art/models-3d.md, D): long and low, three rows of oars, a bronze ram with an eye above it, one square sail.
import { type Kit, shape } from "../kit";
import type { Gait } from "../rig";
import { sweep, type V3 } from "../shapes";
import { DARK_OAK, line, OAK, ROPE } from "./machines";
import { type Banks, boardShield, foam, heel, HULL, hull, mast, oars, onHull, pennant, ram, sail, shrouds, squareSail, type Station, swell } from "./ships";
import { both, CREAM, GOLD, shade } from "./soldier";

const STATIONS: readonly Station[] = [
  { z: -0.62, water: 0.012, rail: 0.03, y: 0.215 },
  { z: -0.54, water: 0.045, rail: 0.07, y: 0.17 },
  { z: -0.4, water: 0.075, rail: 0.104, y: 0.145 },
  { z: -0.2, water: 0.09, rail: 0.12, y: 0.135 },
  { z: 0.05, water: 0.092, rail: 0.122, y: 0.135 },
  { z: 0.28, water: 0.078, rail: 0.106, y: 0.142 },
  { z: 0.46, water: 0.046, rail: 0.066, y: 0.16 },
  { z: 0.6, water: 0.01, rail: 0.014, y: 0.2 },
];
const BANKS: Banks = [["x1", "x2"], ["x3", "x4"], ["x5", "x6"]];
const FLAGS = ["x7"] as const;
const BRONZE = 0xd2913c;

export const TRIREME: Gait = {
  walk: "ride",
  strike: "bite",
  own: { walk: (at, cells, offset) => sail(at, cells, offset, BANKS, FLAGS), strike: (p) => ram(p, BANKS), hit: heel, idle: (p) => swell(p, FLAGS) },
};

export function trireme(k: Kit, banner: number): void {
  foam(k, STATIONS);
  k.part(HULL, [0, 0, 0], () => {
    hull(k, STATIONS, { wood: 0xb87a45, low: 0x86552f, band: 0xc98d54, rail: GOLD, deck: 0xd2a568, sunk: 0.03 });
    // The ram, just over the water, and the stem that curls up over it.
    k.add(sweep([{ at: [0, 0.03, 0.54], w: 0.03, h: 0.034 }, { at: [0, 0.026, 0.65], w: 0.024, h: 0.026 }, { at: [0, 0.03, 0.75], w: 0.008, h: 0.01 }], { sides: 6, ends: ["open", 0.006] }), BRONZE, { shine: 0.8, facet: true });
    k.add(sweep([{ at: [0, 0.16, 0.6], w: 0.016, h: 0.022 }, { at: [0, 0.25, 0.65], w: 0.014, h: 0.02 }, { at: [0, 0.315, 0.63], w: 0.012, h: 0.016 }, { at: [0, 0.31, 0.585], w: 0.007, h: 0.008 }], { sides: 6, ends: ["open", 0.006] }), GOLD, { shine: 0.6 });
    // The stern sweeps up and forward into a fan.
    for (const [dx, dz, h] of [[0, 0, 0.44], [0.022, 0.03, 0.4], [-0.022, 0.03, 0.4]] as const) k.add(sweep([{ at: [dx * 0.3, 0.19, -0.61], w: 0.014, h: 0.018 }, { at: [dx * 0.8, 0.31, -0.69 + dz], w: 0.013, h: 0.02 }, { at: [dx * 1.3, h - 0.02, -0.65 + dz], w: 0.012, h: 0.02 }, { at: [dx * 1.6, h, -0.57 + dz], w: 0.003, h: 0.006 }], { sides: 5, ends: ["open", 0.004] }), dx === 0 ? GOLD : banner, { shine: dx === 0 ? 0.6 : 0 });
    both((s) => {
      // An eye on the bow, as on every ship of its kind.
      const [x, y, z] = onHull(STATIONS, 6.25, 0.72, s);
      k.group({ x: x + s * 0.002, y, z, ry: s * 1.25 }, () => k.add(shape.gem(0.024), 0xf6efdf, { s: [1.3, 0.85, 0.35] }).add(shape.gem(0.012), 0x24303c, { z: 0.007, s: [1, 1, 0.6] }));
      // The outrigger: a beam over the oars with a row of shields on it.
      k.add(sweep([{ at: [s * 0.1, 0.118, -0.42], w: 0.02, h: 0.014 }, { at: [s * 0.142, 0.118, -0.33], w: 0.024, h: 0.015 }, { at: [s * 0.142, 0.118, 0.22], w: 0.024, h: 0.015 }, { at: [s * 0.1, 0.122, 0.32], w: 0.02, h: 0.014 }], { sides: 4, turn: Math.PI / 4, ends: [0, 0] }), OAK, { facet: true });
      for (let i = 0; i < 7; i++) boardShield(k, [s * 0.164, 0.135, -0.33 + i * 0.09], 0.034, i % 2 ? CREAM : banner, GOLD);
      oars(k, s > 0 ? "x1" : "x2", s, [0.15, 0.106, -0.3], 7, 0.085, [0.17, 0.098, 0.05]);
      oars(k, s > 0 ? "x3" : "x4", s, [0.128, 0.082, -0.33], 7, 0.085, [0.145, 0.078, 0.05], { wood: shade(OAK, 0.88) });
      oars(k, s > 0 ? "x5" : "x6", s, [0.106, 0.058, -0.36], 7, 0.085, [0.12, 0.054, 0.05], { wood: shade(OAK, 0.78) });
      // Steering oars.
      line(k, [s * 0.062, 0.24, -0.5], [s * 0.1, 0.004, -0.6], 0.009, DARK_OAK);
    });
    // A gangway down the middle, over the benches.
    k.add(shape.box(0.05, 0.012, 0.66), 0xe0b878, { y: 0.122, z: -0.02 });
    for (let i = 0; i < 8; i++) k.add(shape.box(0.2, 0.01, 0.02), 0x9a6638, { y: 0.113, z: -0.33 + i * 0.085 });
    // A cabin with a striped roof at the stern.
    k.add(shape.box(0.09, 0.05, 0.1), 0xa06c3c, { y: 0.17, z: -0.45 });
    k.add(shape.cylinder(0.062, 0.062, 0.12, 8), (_x, y) => (Math.abs(y) > 0.03 ? banner : CREAM), { y: 0.195, z: -0.45, rx: Math.PI / 2, s: [1, 1, 0.75], crisp: true });
    mast(k, 0.04, 0.1, 0.86);
    squareSail(k, [0, 0.76, 0.045], { wide: 0.5, high: 0.4, foot: 0.92, belly: 0.13, brace: 0.42, paint: (u, v) => (v > 0.8 || v < 0.2 ? CREAM : Math.abs(u) > 0.8 ? CREAM : banner) });
    shrouds(k, STATIONS, 0.04, 0.8, 0.12);
    line(k, [0, 0.21, 0.6], [0, 0.82, 0.05], 0.0045, ROPE, { sides: 3 });
    line(k, [0, 0.26, -0.6], [0, 0.82, 0.03], 0.0045, ROPE, { sides: 3 });
    pennant(k, "x7", [0, 0.845, 0.045] as V3, 0.2, 0.07, banner);
  });
}
