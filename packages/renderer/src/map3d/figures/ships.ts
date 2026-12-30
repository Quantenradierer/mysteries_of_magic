// The ships of batch 13 (docs/art/models-3d.md, D) are put together from these: a planked hull that ends at the water line,
// sails, oars that row, and a sea that rocks them. The hull hangs on a part of its own, so the foam round it stays flat.
import { type Kit, shape } from "../kit";
import { curve, envelope, TAU } from "../motion";
import type { PartName, Pose, Turn } from "../rig";
import { lathe, sheet, sweep, type V3 } from "../shapes";
import { between, DARK_OAK, HALF, line, OAK, ROPE } from "./machines";
import { both, CREAM, shade } from "./soldier";

/** A cross-section of a hull, listed from stern to bow: half its width at the water and at the rail, and the height of the rail. */
export interface Station {
  z: number;
  water: number;
  rail: number;
  y: number;
}
/** Just under the water, so that a rolling hull shows no gap. */
const DRAUGHT = -0.018;
export const HULL: PartName = "x16";
const FOAM: PartName = "x15";

/** A point on the side of a hull: `t` along its stations, `f` from the water (0) to the rail (1). */
export function onHull(stations: readonly Station[], t: number, f: number, s: number, low = DRAUGHT): V3 {
  const i = Math.min(stations.length - 2, Math.max(0, Math.floor(t)));
  const [a, b, u] = [stations[i]!, stations[i + 1]!, t - i];
  // A fair curve through the stations, so that neither the rail nor the water line has a corner.
  const [o, c] = [stations[Math.max(0, i - 1)]!, stations[Math.min(stations.length - 1, i + 2)]!];
  const of = (key: keyof Station): number => (key === "z" ? a.z * (1 - u) + b.z * u : Math.max(0.002, 0.5 * (2 * a[key] + (b[key] - o[key]) * u + (2 * o[key] - 5 * a[key] + 4 * b[key] - c[key]) * u * u + (3 * a[key] - o[key] - 3 * b[key] + c[key]) * u * u * u)));
  return [s * (of("water") + (of("rail") - of("water")) * f ** 0.6), low + (of("y") - low) * f, of("z")];
}
/** The station number of a place along the hull. */
export function stationAt(stations: readonly Station[], z: number): number {
  const i = Math.max(1, stations.findIndex((s) => s.z >= z));
  return i - 1 + (z - stations[i - 1]!.z) / (stations[i]!.z - stations[i - 1]!.z);
}

export interface HullLook {
  wood: number;
  /** The planks next to the water, and the band under the rail. */
  low: number;
  band: number;
  rail: number;
  deck: number;
  /** How far the deck lies under the rail. */
  sunk?: number;
  /** The lowest edge, for a hull that hangs in the air. */
  keel?: number;
}
export function hull(k: Kit, stations: readonly Station[], { wood, low, band, rail, deck, sunk = 0.04, keel = DRAUGHT }: HullLook): void {
  // Planks from the water up: each has its own shade; a dark wale runs over the lowest ones, a painted band under the rail.
  const heights = [0, 0.15, 0.3, 0.35, 0.49, 0.63, 0.77, 1];
  const last = stations.length - 1;
  const paint = (row: number): number => [shade(low, 0.88), low, 0x3a2a20, shade(wood, 0.88), shade(wood, 1.05), shade(wood, 0.95), band][row]!;
  const steps = Array.from({ length: last * 2 + 1 }, (_, i) => i / 2);
  both((s) => {
    // One strip for each plank, so that every one has a sharp edge.
    for (let f = 0; f < heights.length - 1; f++) k.add(sheet(steps.map((t) => [heights[f]!, heights[f + 1]!].map((h) => onHull(stations, t, h, s, keel))[s > 0 ? "slice" : "reverse"]()), 0), paint(f));
    k.add(sweep(steps.map((t) => ({ at: onHull(stations, t, 1, s, keel), w: 0.012, h: 0.01 })), { sides: 4, turn: Math.PI / 4 }), rail, { shine: 0.2 });
  });
  // The deck, planked along the ship.
  const planks = [-1, -0.6, -0.2, 0.2, 0.6, 1];
  for (let i = 1; i < planks.length; i++) k.add(sheet(steps.map((t) => [planks[i]!, planks[i - 1]!].map((s): V3 => { const [x, y, z] = onHull(stations, t, 1, 1, keel); return [s * x * 0.94, y - sunk, z]; })), 0), shade(deck, i % 2 ? 0.92 : 1.06));
  const [end] = stations;
  if (end!.rail > 0.02) for (let f = 0; f < heights.length - 1; f++) k.add(sheet([-1, 1].map((s) => [heights[f]!, heights[f + 1]!].map((h) => onHull(stations, 0, h, s, keel))), 0), paint(f));
  // Stem and stern post.
  k.add(sweep([0, 0.5, 1].map((f) => ({ at: onHull(stations, last, f, 0, keel), w: 0.014, h: 0.016 })), { sides: 4 }), shade(wood, 0.75));
}

/** The white water round a hull; it stays flat while the ship rocks. */
export function foam(k: Kit, stations: readonly Station[]): void {
  k.part(FOAM, [0, 0, 0], () => {
    const row = (out: number, y: number): V3[] => {
      const side = (s: number): V3[] => stations.map((_, t) => { const [x, , z] = onHull(stations, t, 0.1, s); const wave = 1 + 0.35 * Math.sin(t * 2.7 + s); return [x + s * out * wave, y, z + (t === 0 ? -out : t === stations.length - 1 ? out : 0)]; });
      const round = [...side(1), ...side(-1).reverse()];
      return [...round, round[0]!];
    };
    k.add(sheet([row(0.034, 0.003), row(-0.01, 0.012)], 0), 0xe6f4f6);
  });
}

/** A mast from the deck up, with its top. */
export function mast(k: Kit, z: number, y0: number, y1: number, w = 0.016): void {
  k.add(sweep([{ at: [0, y0, z], w }, { at: [0, y1, z], w: w * 0.6 }], { sides: 6, ends: [0, 0.01] }), DARK_OAK);
}
/** Ropes from the rails to a mast. */
export function shrouds(k: Kit, stations: readonly Station[], z: number, top: number, reach = 0.07): void {
  both((s) => {
    const feet = [-reach, 0.01].map((d) => onHull(stations, stationAt(stations, z + d), 1, s));
    for (const foot of feet) line(k, foot, [0, top, z], 0.0045, ROPE, { sides: 3 });
    // Rungs between them: the crew climbs here.
    for (let i = 1; i < 6; i++) line(k, between(feet[0]!, [0, top, z], i * 0.13), between(feet[1]!, [0, top, z], i * 0.13), 0.0028, ROPE, { sides: 3 });
  });
}

/** One smooth piece of cloth of `cols` × `rows` patches, each patch in one colour, so that stripes have sharp edges. */
function canvas(k: Kit, cols: number, rows: number, point: (i: number, j: number) => V3, paint: (u: number, v: number) => number): void {
  const cloth = sheet(Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols + 1 }, (_, i) => point(i, j))), 0);
  // The kit asks for the colours corner by corner: two triangles for each patch, row by row.
  let corner = 0;
  k.add(cloth, () => {
    const patch = Math.floor(corner++ / 6);
    const [i, j] = [patch % cols, Math.floor(patch / cols)];
    // Seams between the lengths of cloth; the wind lights its belly and leaves the edges in shade.
    const [u, v] = [(i + 0.5) / cols, (j + 0.5) / rows];
    return shade(paint(u, v), (i % 2 ? 0.93 : 1.03) * (0.9 + 0.12 * Math.sin(Math.PI * v)));
  });
}

/** A square sail on its yard, full of wind from behind; `brace` turns it round the mast. */
export function squareSail(k: Kit, at: V3, { wide, high, foot = 1, belly, brace = 0, paint, yard = DARK_OAK }: { wide: number; high: number; foot?: number; belly: number; brace?: number; paint(u: number, v: number): number; yard?: number }): void {
  k.group({ x: at[0], y: at[1], z: at[2], ry: brace }, () => {
    const [cols, rows] = [10, 6];
    const point = (i: number, j: number): V3 => {
      const [u, v] = [(i / cols) * 2 - 1, j / rows];
      return [u * (wide / 2) * (foot + (1 - foot) * v), -high * (1 - v) + (1 - u * u) * 0.025 * (1 - v) * (high / 0.3), 0.016 + belly * (1 - u ** 4 * 0.75) * Math.sin(Math.PI * (0.12 + 0.8 * (1 - v))) ** 0.8 * (0.75 + 0.25 * (1 - v))];
    };
    canvas(k, cols, rows, point, (u, v) => paint(u * 2 - 1, v));
    // Lashings hold the cloth to the yard, ropes hold the yard to the mast.
    for (const u of [-0.8, -0.4, 0.4, 0.8]) k.add(shape.box(0.007, 0.03, 0.026), ROPE, { x: u * wide * 0.5, y: 0, z: 0.015 });
    both((s) => line(k, [s * wide * 0.5, 0.004, 0.014], [0, wide * 0.2, 0], 0.0035, ROPE, { sides: 3 }));
    k.add(sweep([{ at: [-wide * 0.56, 0, 0.014], w: 0.007 }, { at: [0, 0.004, 0.014], w: 0.012 }, { at: [wide * 0.56, 0, 0.014], w: 0.007 }], { sides: 5, side: [0, 0, 1] }), yard);
  });
}

/** A three-cornered sail along the ship: `low` and `high` are the ends of its slanting yard, `sheetAt` its free corner. */
export function lateen(k: Kit, low: V3, high: V3, sheetAt: V3, belly: number, paint: (t: number, v: number) => number): void {
  const [n, rows] = [10, 8];
  const point = (i: number, j: number): V3 => {
    const [t, v] = [i / n, j / rows];
    const [p, q] = [between(low, high, t), between(low, sheetAt, t)];
    const [x, y, z] = between(p, q, v);
    return [x + belly * Math.sin(Math.PI * Math.min(1, t * 0.92)) * Math.sin(Math.PI * v * 0.88), y, z];
  };
  canvas(k, n, rows, point, paint);
  k.add(sweep([{ at: between(low, high, -0.07), w: 0.006 }, { at: between(low, high, 0.45), w: 0.013 }, { at: between(low, high, 1.05), w: 0.005 }], { sides: 5 }), DARK_OAK);
}

/** A long pennant at a masthead, streaming forward with the wind that fills the sails. */
export function pennant(k: Kit, name: PartName, at: V3, long: number, high: number, colour: number): void {
  const [x, y, z] = at;
  k.part(name, at, () => k.soft((_x, _y, pz) => (pz - z) / long, () => k.add(sheet([0, 1].map((v) => [0, 0.33, 0.66, 1].map((t): V3 => [x + Math.sin(t * 5) * 0.022, y + (v - 0.5) * high * (1 - t * 0.85), z + t * long])), 0), colour)));
}

/** A bank of oars on one side. The part swings only their blades: at the rail the soft joint holds them. */
export function oars(k: Kit, name: PartName, s: 1 | -1, from: V3, count: number, step: number, reach: V3, { wood = OAK, blade = CREAM } = {}): void {
  const [x, y, z] = from;
  k.part(name, [s * x, y, z], () => k.soft((px) => Math.abs(px - s * x) / reach[0], () => {
    for (let i = 0; i < count; i++) {
      const a: V3 = [s * (x - 0.02), y + 0.006, z + i * step];
      const b: V3 = [s * (x + reach[0]), y - reach[1], z + i * step - reach[2]];
      k.add(sweep([{ at: a, w: 0.006 }, { at: between(a, b, 0.74), w: 0.0055 }, { at: between(a, b, 0.78), w: 0.017, h: 0.005 }, { at: b, w: 0.019, h: 0.005 }], { sides: 4, side: [0, 0, 1], ends: ["open", 0] }), (px) => (Math.abs(px) > x + reach[0] * 0.75 ? blade : wood), { crisp: true });
    }
  }));
}
/** One bank under way: the blades go forward through the air and back through the water. `a` is the phase, `k` how much of it. */
export const stroke = (a: number, k: number, s: 1 | -1, swing = 0.09): Turn => ({ z: Math.sin(a) * swing * k, rz: s * (Math.cos(a) * 0.17 + 0.05) * k });

/** Strokes for each cell of the way. */
const STROKES = 1.5;
/** The banks of oars of a ship, port and starboard, in the order they dip. */
export type Banks = readonly (readonly [port: PartName, starboard: PartName])[];

function rowed(banks: Banks, a: number, k: number): Pose {
  const out: Pose = {};
  banks.forEach(([port, starboard], i) => {
    out[port] = stroke(a - i * 0.7, k, 1);
    out[starboard] = stroke(a - i * 0.7, k, -1);
  });
  return out;
}

/** The sea under a ship and the wind in its pennants. */
export function sail(at: number, cells: number, offset: number, banks: Banks, flags: readonly PartName[]): Pose {
  const k = envelope(at, cells, 0.3);
  const a = (at * STROKES + offset * 0.2) * TAU;
  const out: Pose = { ...rowed(banks, a, k), [HULL]: { rx: Math.sin(a * 0.5) * 0.028 * k - 0.012 * k, rz: Math.sin(a * 0.36 + 1) * 0.035 * k, y: (Math.sin(a * 0.5 + 1) * 0.007 - 0.012) * k }, [FOAM]: { s: 1 + (0.1 + Math.sin(a) * 0.025) * k } };
  flags.forEach((f, i) => (out[f] = { ry: Math.sin(a * 1.3 + i) * 0.32 * k }));
  return out;
}
/** Rams: draws back with the oars, then drives its bow in. */
export function ram(p: number, banks: Banks): Pose {
  const pull = curve(p, [[0, 0], [0.3, 1], [0.52, -1], [0.7, -0.6], [1, 0]]);
  const out: Pose = { [HULL]: { rx: curve(p, [[0, 0], [0.3, -0.05], [0.55, 0.055], [0.72, -0.03], [1, 0]]), z: curve(p, [[0, 0], [0.32, -0.06], [0.55, 0.09], [0.7, 0.06], [1, 0]]), y: curve(p, [[0, 0], [0.55, -0.012], [1, 0]]) }, [FOAM]: { s: 1 + curve(p, [[0, 0], [0.55, 0.14], [1, 0]]) } };
  for (const [port, starboard] of banks) {
    out[port] = { z: pull * 0.09, rz: curve(p, [[0, 0], [0.18, 0.2], [0.35, 0], [1, 0]]) };
    out[starboard] = { z: pull * 0.09, rz: -curve(p, [[0, 0], [0.18, 0.2], [0.35, 0], [1, 0]]) };
  }
  return out;
}
/** Struck, it heels over and rights itself. */
export const heel = (p: number): Pose => ({ [HULL]: { rz: curve(p, [[0, 0], [0.25, 0.12], [0.55, -0.06], [0.8, 0.02], [1, 0]]), rx: curve(p, [[0, 0], [0.25, -0.03], [1, 0]]), y: curve(p, [[0, 0], [0.3, -0.015], [1, 0]]) } });
/** One long swell, and the pennants stir. */
export function swell(p: number, flags: readonly PartName[]): Pose {
  const k = envelope(p, 1, 0.25);
  const out: Pose = { [HULL]: { rz: Math.sin(p * TAU) * 0.04 * k, rx: Math.sin(p * TAU * 2) * 0.014 * k, y: -0.008 * k } };
  flags.forEach((f, i) => (out[f] = { ry: Math.sin(p * TAU * 2 + i) * 0.35 * k }));
  return out;
}

/** Someone of the crew: a coat in the owner's colour, a head and a hat. About 60 triangles. */
export function sailor(k: Kit, at: V3, banner: number, { hat = 0x9aa4ae, turn = 0, s = 1 } = {}): void {
  k.group({ x: at[0], y: at[1], z: at[2], ry: turn, s }, () => {
    k.add(lathe([[0.03, 0], [0.024, 0.045], [0.027, 0.075], [0.012, 0.092]], 6, { ends: ["open", 0] }), banner);
    k.add(shape.rock(0.0225), 0xe0ac7e, { y: 0.108, z: 0.003 });
    k.add(lathe([[0.027, 0.112], [0.02, 0.132]], 6, { ends: ["open", 0.008] }), hat, { shine: 0.5 });
  });
}
/** A round shield hung on the rail. */
export const boardShield = (k: Kit, [x, y, z]: V3, r: number, colour: number, rim: number): void => {
  const s = Math.sign(x);
  k.add(lathe([[r, 0], [r * 0.82, 0.006], [r * 0.3, 0.011]], 8, { ends: ["open", 0.006] }), (px, _y, pz) => (Math.hypot(px, pz) > r * 0.85 ? rim : colour), { x, y, z, rz: -s * (HALF - 0.12), crisp: true });
};
