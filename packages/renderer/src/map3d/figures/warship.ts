// The Warship (docs/art/models-3d.md, D): a tall dark sailing ship with three masts, castles fore and aft, and a stone
// thrower on each of them.
import { type Kit, shape } from "../kit";
import { curve, LOOSE } from "../motion";
import type { Gait, PartName, Pose } from "../rig";
import { lathe, plate, sheet, sweep, type V3 } from "../shapes";
import { DARK_OAK, HALF, IRON, line, OAK, ROPE, stoneAt, thrown } from "./machines";
import { type Banks, foam, heel, HULL, hull, mast, onHull, pennant, ram, sail, sailor, shrouds, squareSail, type Station, stationAt, swell } from "./ships";
import { both, CREAM, GOLD, shade } from "./soldier";

const STATIONS: readonly Station[] = [
  { z: -0.54, water: 0.1, rail: 0.15, y: 0.33 },
  { z: -0.4, water: 0.14, rail: 0.18, y: 0.3 },
  { z: -0.18, water: 0.165, rail: 0.194, y: 0.255 },
  { z: 0.06, water: 0.168, rail: 0.196, y: 0.245 },
  { z: 0.26, water: 0.145, rail: 0.18, y: 0.26 },
  { z: 0.42, water: 0.085, rail: 0.125, y: 0.29 },
  { z: 0.56, water: 0.012, rail: 0.018, y: 0.325 },
];
const NONE: Banks = [];
const FLAGS = ["x5", "x6", "x7"] as const;
const WOOD = 0x8a6750;

/** Both arms throw as the shot leaves; the ship gives way under them. */
const fire = (p: number): Pose => ({
  x1: { rx: thrown(p, 1.5) },
  x3: { rx: thrown(p, 1.5) },
  x2: { s: stoneAt(p) },
  x4: { s: stoneAt(p) },
  [HULL]: { rx: curve(p, [[LOOSE - 0.04, 0], [LOOSE + 0.08, 0.03], [LOOSE + 0.25, -0.012], [1, 0]]), z: curve(p, [[LOOSE - 0.02, 0], [LOOSE + 0.1, -0.02], [1, 0]]) },
});

export const WARSHIP: Gait = {
  walk: "ride",
  strike: "bite",
  shoot: "cast",
  own: { walk: (at, cells, offset) => sail(at, cells, offset, NONE, FLAGS), strike: (p) => ram(p, NONE), shoot: fire, hit: heel, idle: (p) => swell(p, FLAGS) },
};

/** A small stone thrower that throws forward; its arm and its stone are parts. */
function thrower(k: Kit, at: V3, arm: PartName, stone: PartName, s = 1): void {
  k.group({ x: at[0], y: at[1], z: at[2], s }, () => {
    k.add(shape.box(0.11, 0.022, 0.16), DARK_OAK, { y: 0.011 });
    both((x) => { line(k, [x * 0.043, 0.02, -0.03], [x * 0.043, 0.1, 0.022], 0.012, OAK, { sides: 4 }); line(k, [x * 0.043, 0.02, 0.07], [x * 0.043, 0.1, 0.026], 0.012, OAK, { sides: 4 }); });
    k.add(shape.cylinder(0.013, 0.013, 0.12, 6), IRON, { y: 0.1, z: 0.024, rz: HALF, shine: 0.5 });
    k.part(arm, [0, 0.1, 0.024], () => {
      line(k, [0, 0.125, 0.06], [0, 0.066, -0.13], 0.012, 0xc08a4e, { sides: 4 });
      k.add(shape.cylinder(0.034, 0.02, 0.022, 7), DARK_OAK, { y: 0.074, z: -0.14 });
      k.part(stone, [0, 0.1, -0.14], () => k.add(shape.rock(0.033), 0xb4ada2, { y: 0.1, z: -0.14, facet: true }));
    });
  });
}

export function warship(k: Kit, banner: number): void {
  foam(k, STATIONS);
  k.part(HULL, [0, 0, 0], () => {
    hull(k, STATIONS, { wood: WOOD, low: 0x5f4836, band: 0x957358, rail: GOLD, deck: 0xc79a62, sunk: 0.05 });
    both((s) => {
      // Ports along the side, a gold line over them.
      for (let i = 0; i < 6; i++) {
        const [x, y, z] = onHull(STATIONS, stationAt(STATIONS, -0.36 + i * 0.13), 0.55, s);
        k.add(shape.box(0.01, 0.042, 0.042), 0xd8a94a, { x, y, z }).add(shape.box(0.014, 0.028, 0.028), 0x241c1a, { x, y, z });
      }
    });
    // The stern castle: two storeys, lit windows behind.
    k.add(sweep([{ at: [0, 0.27, -0.43], w: 0.165, h: 0.115 }, { at: [0, 0.42, -0.45], w: 0.155, h: 0.125 }], { sides: 4, turn: Math.PI / 4, square: 20, side: [1, 0, 0] }), 0x9c7760, { facet: true });
    k.add(shape.box(0.35, 0.02, 0.29), GOLD, { y: 0.425, z: -0.45, shine: 0.3 });
    k.add(shape.box(0.325, 0.022, 0.265), 0xc79a62, { y: 0.428, z: -0.45 });
    for (const x of [-0.08, 0, 0.08]) k.add(shape.box(0.045, 0.06, 0.012), 0xffd982, { x, y: 0.355, z: -0.572, glow: true });
    // A lantern over the stern, a gallery of gold under the windows, and beams that stand out of the castle's sides.
    line(k, [0, 0.43, -0.575], [0, 0.53, -0.605], 0.009, DARK_OAK, { sides: 4 });
    k.add(lathe([[0.012, 0], [0.024, 0.012], [0.02, 0.05]], 6, { ends: ["open", 0.02] }), (_x, y) => (y > 0.045 ? GOLD : 0xffdf8a), { y: 0.525, z: -0.605, glow: true });
    k.add(shape.box(0.3, 0.018, 0.03), GOLD, { y: 0.312, z: -0.572, shine: 0.4 });
    both((s) => { for (let i = 0; i < 4; i++) k.add(shape.box(0.014, 0.12, 0.016), 0x6d4c3a, { x: s * 0.158, y: 0.355, z: -0.54 + i * 0.062 }); });
    // A hatch with a grating between the masts.
    k.add(shape.box(0.11, 0.016, 0.09), DARK_OAK, { y: 0.21, z: 0.125 });
    for (let i = 0; i < 4; i++) k.add(shape.box(0.1, 0.012, 0.01), 0xc79a62, { y: 0.217, z: 0.095 + i * 0.02 });
    // The bow castle.
    k.add(sweep([{ at: [0, 0.25, 0.36], w: 0.13, h: 0.09 }, { at: [0, 0.36, 0.37], w: 0.13, h: 0.1 }], { sides: 4, turn: Math.PI / 4, square: 20 }), 0x9c7760, { facet: true });
    k.add(shape.box(0.285, 0.02, 0.225), GOLD, { y: 0.365, z: 0.37, shine: 0.3 });
    // Battlements in the owner's colour.
    const teeth = (y: number, z: number, w: number, d: number): void => both((s) => { for (let i = 0; i < 3; i++) k.add(shape.box(0.016, 0.045, d / 4), banner, { x: (s * w) / 2, y, z: z + ((i - 1) * d) / 2.6 }); });
    teeth(0.455, -0.45, 0.33, 0.27);
    teeth(0.393, 0.37, 0.27, 0.21);
    thrower(k, [0, 0.439, -0.46], "x1", "x2", 1.1);
    // Far enough forward that its arm rises before the sail.
    thrower(k, [0, 0.375, 0.452], "x3", "x4", 0.76);
    // The bowsprit and a carved head.
    line(k, [0, 0.3, 0.5], [0, 0.44, 0.78], 0.015, DARK_OAK, { to: 0.008 });
    k.add(shape.rock(0.034, 1), GOLD, { y: 0.29, z: 0.585, s: [0.8, 1.2, 1], shine: 0.7 });
    // Three masts. The big lower sails show the owner, the topsails are cream with a stripe.
    const low = (_u: number, v: number): number => (v > 0.8 ? CREAM : banner);
    const top = (u: number): number => (Math.abs(u) < 0.25 ? banner : CREAM);
    const brace = 0.4;
    mast(k, 0.255, 0.2, 1.16, 0.017);
    squareSail(k, [0, 0.8, 0.26], { wide: 0.4, high: 0.3, belly: 0.1, brace, paint: low });
    squareSail(k, [0, 1.08, 0.26], { wide: 0.29, high: 0.22, foot: 1.25, belly: 0.07, brace, paint: top });
    mast(k, 0.02, 0.2, 1.32, 0.02);
    squareSail(k, [0, 0.87, 0.025], { wide: 0.48, high: 0.42, belly: 0.13, brace, paint: low });
    squareSail(k, [0, 1.23, 0.025], { wide: 0.34, high: 0.28, foot: 1.25, belly: 0.09, brace, paint: top });
    mast(k, -0.23, 0.2, 1.08, 0.015);
    squareSail(k, [0, 1, -0.225], { wide: 0.33, high: 0.31, foot: 1.12, belly: 0.09, brace, paint: low });
    // A small sail before the bow.
    const jib = (v: number): V3[] => [0, 0.25, 0.5, 0.75, 1].map((t): V3 => [Math.sin(Math.PI * t) * 0.05 * (0.6 + v * 0.4), 0.43 + t * (0.12 + v * 0.43) - Math.sin(Math.PI * t) * 0.03 * (1 - v), 0.74 - t * (0.38 + v * 0.08)]);
    for (let i = 0; i < 5; i++) k.add(sheet([jib(i / 5), jib((i + 1) / 5)], 0), shade(CREAM, i % 2 ? 0.93 : 1.02));
    shrouds(k, STATIONS, 0.255, 0.8, 0.09);
    shrouds(k, STATIONS, 0.02, 0.9, 0.11);
    shrouds(k, STATIONS, -0.23, 0.72, 0.09);
    line(k, [0, 0.44, 0.77], [0, 1.12, 0.26], 0.0045, ROPE, { sides: 3 });
    pennant(k, "x5", [0, 1.14, 0.255], 0.16, 0.055, banner);
    pennant(k, "x6", [0, 1.3, 0.02], 0.2, 0.065, banner);
    pennant(k, "x7", [0, 1.06, -0.23], 0.15, 0.05, banner);
    // The rudder.
    k.add(plate([[-0.03, 0], [0.03, 0], [0.024, 0.2], [-0.02, 0.2]], 0.02), shade(WOOD, 0.8), { y: -0.01, z: -0.555, ry: HALF });
    sailor(k, [0.09, 0.2, 0.13], banner, { turn: 0.6 });
    sailor(k, [-0.1, 0.2, -0.08], banner, { turn: -0.4 });
  });
}
