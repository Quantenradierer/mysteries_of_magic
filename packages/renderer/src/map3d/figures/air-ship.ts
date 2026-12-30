// The Air Ship (docs/art/models-3d.md, D): a fat balloon with fins in the owner's colour, a wooden boat on ropes under it, a
// propeller at the stern and a stone thrower on the bow. It hovers: the keel is just over y = 0, the views lift it.
import { type Kit, shape } from "../kit";
import { curve, envelope, LOOSE, TAU } from "../motion";
import type { Gait, Pose } from "../rig";
import { lathe, sheet, smooth, sweep, type V3 } from "../shapes";
import { DARK_OAK, HALF, IRON, line, OAK, ROPE, rolled, stoneAt, thrown } from "./machines";
import { hull, onHull, sailor, type Station, stationAt } from "./ships";
import { both, CREAM, GOLD, shade } from "./soldier";

const STATIONS: readonly Station[] = [
  { z: -0.36, water: 0.03, rail: 0.1, y: 0.33 },
  { z: -0.24, water: 0.05, rail: 0.135, y: 0.305 },
  { z: 0, water: 0.055, rail: 0.15, y: 0.29 },
  { z: 0.2, water: 0.045, rail: 0.13, y: 0.3 },
  { z: 0.34, water: 0.02, rail: 0.07, y: 0.32 },
  { z: 0.42, water: 0.006, rail: 0.012, y: 0.345 },
];
const KEEL = 0.05;
const SILK = 0xf0b64a;
/** The balloon: its middle, its half length and its half width. */
const [MID, LONG, WIDE]: [V3, number, number] = [[0, 0.93, 0.02], 0.6, 0.345];
const [PROP, ARM, STONE, FIN] = ["x1", "x2", "x3", "x4"] as const;

const spin = (p: number, turns: number): number => rolled(p, 1, turns);
/** The boat swings a little behind the balloon; the balloon is what the whole hangs on. */
const float = (a: number, k: number): Pose => ({ body: { y: Math.sin(a) * 0.022 * k, rz: Math.sin(a * 0.5 + 0.5) * 0.03 * k }, x16: { rx: Math.sin(a - 0.6) * 0.035 * k, rz: -Math.sin(a * 0.5) * 0.04 * k } });

export const AIR_SHIP: Gait = {
  walk: "fly",
  strike: "bite",
  shoot: "cast",
  own: {
    walk: (at, cells, offset) => {
      const k = envelope(at, cells, 0.35);
      const way = float((at + offset * 0.3) * TAU * 0.8, k);
      return { ...way, body: { ...way.body, rx: 0.07 * k }, [PROP]: { rz: rolled(at, cells, 2.5) }, [FIN]: { ry: Math.sin(at * 3) * 0.2 * k } };
    },
    // It drops its bow on the enemy's head.
    strike: (p) => ({ body: { rx: curve(p, [[0, 0], [0.32, -0.16], [0.55, 0.24], [0.7, 0.2], [1, 0]]), y: curve(p, [[0, 0], [0.32, 0.08], [0.56, -0.1], [0.72, -0.07], [1, 0]]) }, x16: { rx: curve(p, [[0, 0], [0.35, 0.05], [0.6, -0.12], [0.8, 0.05], [1, 0]]) }, [PROP]: { rz: spin(p, 3) } }),
    shoot: (p) => ({ [ARM]: { rx: thrown(p, 1.55) }, [STONE]: { s: stoneAt(p) }, x16: { rx: curve(p, [[LOOSE - 0.03, 0], [LOOSE + 0.1, -0.07], [LOOSE + 0.28, 0.035], [0.88, -0.01], [1, 0]]) }, body: { z: curve(p, [[LOOSE, 0], [LOOSE + 0.12, -0.035], [1, 0]]) }, [PROP]: { rz: spin(p, 2) } }),
    hit: (p) => ({ body: { rz: curve(p, [[0, 0], [0.25, 0.13], [0.6, -0.06], [1, 0]]), z: curve(p, [[0, 0], [0.25, -0.05], [1, 0]]) }, x16: { rz: curve(p, [[0, 0], [0.3, -0.14], [0.65, 0.07], [1, 0]]) } }),
    idle: (p) => ({ ...float(p * TAU * 2, envelope(p, 1, 0.3)), [PROP]: { rz: spin(p, 3) }, [FIN]: { ry: Math.sin(p * TAU) * 0.3 * envelope(p, 1, 0.3) } }),
  },
};

export function airShip(k: Kit, banner: number): void {
  // The balloon, in gores: gold with broad ones in the owner's colour, tied by three hoops.
  const outline = [[0.09, -0.985], [0.33, -0.86], [0.62, -0.66], [0.86, -0.38], [0.985, -0.06], [0.985, 0.2], [0.86, 0.5], [0.6, 0.76], [0.3, 0.92], [0.07, 0.99]] as const;
  const skin = smooth(outline.map(([r, y]) => ({ at: [0, y * LONG, 0] as V3, w: r * WIDE })), 16);
  k.add(sweep(skin, { sides: 20, ends: [0.006, 0.006], turn: Math.PI / 20 }), (x, y, z) => {
    // The silk is dull where the gores are sewn, and paler on the broad of its back.
    const gore = Math.floor(((Math.atan2(z, x) + TAU) / TAU) * 20 + 0.5) % 20;
    const light = (gore % 2 ? 0.95 : 1.05) * (1.02 - 0.12 * (y / LONG) ** 2);
    if (y > LONG * 0.8 || y < -LONG * 0.8) return shade(banner, light);
    return shade(gore % 5 < 2 ? banner : SILK, light);
  }, { x: MID[0], y: MID[1], z: MID[2], rx: HALF, crisp: true, shine: 0.12 });
  // A cap of gold on the nose, and cords along the belly that the ropes hang from.
  k.add(lathe([[0.13, 0], [0.085, 0.035], [0.03, 0.055]], 12, { ends: ["open", 0.004] }), GOLD, { y: MID[1], z: MID[2] + LONG * 0.935, rx: HALF, shine: 0.5 });
  both((s) => k.add(sweep([-0.62, -0.4, -0.1, 0.2, 0.45, 0.68].map((t) => { const a = -0.72; const r = Math.sqrt(1 - Math.abs(t) ** 2.4) * WIDE * 1.012; return { at: [s * Math.cos(a) * r, MID[1] + Math.sin(a) * r, MID[2] + t * LONG] as V3, w: 0.009 }; }), { sides: 4 }), 0x9a6a38));
  for (const [t, r] of [[-0.38, 0.86], [0.07, 0.99], [0.5, 0.86]] as const) k.add(sweep(Array.from({ length: 21 }, (_, i) => ({ at: [Math.cos((i / 20) * TAU) * WIDE * r * 1.012, MID[1] + Math.sin((i / 20) * TAU) * WIDE * r * 1.012, MID[2] + t * LONG] as V3, w: 0.011 })), { sides: 4, side: [0, 0, 1], ends: ["open", "open"] }), 0x9a6a38);
  k.add(shape.gem(0.034), GOLD, { y: MID[1], z: MID[2] + LONG * 1.01, s: [1, 1, 1.4], shine: 0.7 });
  // The fins at its tail; the upright ones steer.
  const fin = (turn: number): Kit => k.group({ x: 0, y: MID[1], z: MID[2], rz: turn }, () => {
    const row = (x: number, a: number, b: number): V3[] => [0, 0.5, 1].map((t): V3 => [x, 0, a + (b - a) * t]);
    k.add(sheet([row(0.1, -0.6, -0.3), row(0.2, -0.66, -0.36), row(0.29, -0.72, -0.46), row(0.36, -0.76, -0.6)], 0.012), (x) => (x > 0.3 ? GOLD : x > 0.19 ? shade(banner, 0.9) : banner), { crisp: true });
    // Spars that stretch its cloth.
    line(k, [0.08, 0, -0.33], [0.365, 0, -0.62], 0.009, 0x9a6a38, { sides: 4 });
    line(k, [0.08, 0, -0.56], [0.365, 0, -0.75], 0.009, 0x9a6a38, { sides: 4 });
  });
  fin(0);
  fin(Math.PI);
  k.part(FIN, [0, MID[1], MID[2] - 0.45], () => { fin(HALF); fin(-HALF); });
  // The boat hangs on a part of its own, so that it can swing.
  k.part("x16", [0, 0.7, 0], () => {
    hull(k, STATIONS, { wood: 0xb27743, low: 0x85552f, band: 0xc98d54, rail: GOLD, deck: 0xd2a568, sunk: 0.05, keel: KEEL });
    k.add(sweep([{ at: [0, 0.07, -0.37], w: 0.018, h: 0.03 }, { at: [0, KEEL + 0.005, -0.2], w: 0.022, h: 0.025 }, { at: [0, KEEL + 0.005, 0.25], w: 0.022, h: 0.025 }, { at: [0, 0.12, 0.42], w: 0.016, h: 0.03 }], { sides: 4, turn: Math.PI / 4 }), DARK_OAK, { facet: true });
    both((s) => {
      // Round windows, sacks of sand on the rail, and the ropes to the balloon.
      for (let i = 0; i < 4; i++) {
        const [x, y, z] = onHull(STATIONS, stationAt(STATIONS, -0.22 + i * 0.13), 0.62, s, KEEL);
        k.group({ x, y, z, rz: -s * (HALF + 0.25) }, () => k.add(lathe([[0.031, -0.008], [0.031, 0.008]], 8), GOLD, { shine: 0.5 }).add(lathe([[0.021, 0], [0.021, 0.011]], 7), 0x9fdcf0, { glow: true }));
      }
      for (const [z, to] of [[-0.3, -0.36], [-0.1, -0.2], [0.12, 0.2], [0.3, 0.36]] as const) line(k, onHull(STATIONS, stationAt(STATIONS, z), 1, s, KEEL), [s * 0.24, 0.93 - 0.2, to], 0.007, ROPE, { sides: 3 });
      for (const z of [-0.17, 0.04]) k.add(lathe([[0.02, -0.05], [0.032, -0.03], [0.024, 0.012], [0.012, 0.022]], 6), 0xd9c49a, { x: s * 0.17, y: 0.275, z });
    });
    // The propeller on its shaft behind the stern.
    line(k, [0, 0.2, -0.33], [0, 0.2, -0.5], 0.022, IRON, { sides: 6, shine: 0.5 });
    k.part(PROP, [0, 0.2, -0.5], () => {
      k.add(lathe([[0.034, -0.02], [0.034, 0.012], [0.012, 0.045]], 8), GOLD, { y: 0.2, z: -0.5, rx: -HALF, shine: 0.7 });
      for (let i = 0; i < 4; i++) k.group({ y: 0.2, z: -0.5, rz: i * HALF + 0.4 }, () => k.add(sweep([{ at: [0, 0.02, 0], w: 0.014, h: 0.007 }, { at: [0, 0.1, 0.006], w: 0.036, h: 0.007 }, { at: [0, 0.17, 0.01], w: 0.03, h: 0.006 }], { sides: 4, ends: ["open", 0.012] }), (_x, y) => (y > 0.13 ? banner : CREAM), { crisp: true, ry: 0.5 }));
    });
    // The stone thrower on the bow, and two of the crew.
    k.group({ y: 0.255, z: 0.14 }, () => {
      k.add(shape.box(0.14, 0.024, 0.18), DARK_OAK, { y: 0.03 });
      both((s) => { line(k, [s * 0.05, 0.03, -0.04], [s * 0.05, 0.135, 0.02], 0.014, OAK, { sides: 4 }); line(k, [s * 0.05, 0.03, 0.08], [s * 0.05, 0.135, 0.02], 0.014, OAK, { sides: 4 }); });
      k.add(shape.cylinder(0.014, 0.014, 0.15, 6), IRON, { y: 0.135, z: 0.02, rz: HALF, shine: 0.5 });
      k.part(ARM, [0, 0.135, 0.02], () => {
        line(k, [0, 0.165, 0.09], [0, 0.09, -0.16], 0.014, 0xc48a50, { sides: 4 });
        k.add(shape.cylinder(0.046, 0.026, 0.028, 8), DARK_OAK, { y: 0.095, z: -0.17 });
        k.part(STONE, [0, 0.13, -0.17], () => k.add(shape.rock(0.046), 0xb4ada2, { y: 0.135, z: -0.17, facet: true }));
      });
    });
    sailor(k, [0.045, 0.265, -0.2], banner, { hat: 0x96683f, s: 1.35 });
    sailor(k, [-0.075, 0.245, 0.02], banner, { hat: 0x96683f, turn: 0.4, s: 1.3 });
  });
}
