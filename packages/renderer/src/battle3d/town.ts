// The city on the battlefield (docs/art/models-3d.md, H): the house, the paving of the block, and a temple and a keep for the
// buildings of those kinds. All are low, so that a stack behind them can be seen.
import { type Kit, type ModelGeometry, shape } from "../map3d/kit";
import { faces } from "../map3d/places/parts";
import { lathe, plate } from "../map3d/shapes";
import { chance, scenic, tone } from "./scenic";

const { box, cylinder, rock } = shape;
const HALF = Math.PI / 2;
const TIMBER = 0x86603f;
const PLASTER = 0xf1e5cb;
const FOOT = 0xa8a196;
const LIGHT = 0xffd37a;
const MARBLE = 0xefe9dc;

export type TownKind = "house" | "temple" | "keep";
/** Which model stands for a city building. */
export function townKind(building: string): TownKind {
  if (/shrine|temple|parthenon|cathedral|oracle/.test(building)) return "temple";
  if (/barracks|armory|fighters|war-college|wizards-guild/.test(building)) return "keep";
  return "house";
}

/** Roofs of the houses of one town: tile, slate and thatch. */
export const ROOFS = [0xc65f42, 0x6f82a8, 0xcfa658] as const;

/** A gable roof along x: courses of tiles, each lying over the one below. */
function gable(k: Kit, long: number, half: number, rise: number, colour: number): void {
  const slope = Math.hypot(half, rise);
  const turn = Math.atan2(rise, half);
  const rows = 4;
  for (const s of [-1, 1])
    for (let i = 0; i < rows; i++) {
      const t = (i + 0.5) / rows;
      k.add(box(long, 0.022, slope / rows + 0.02), tone(colour, 0.9 + ((i + (s > 0 ? 1 : 0)) % 2) * 0.12), { y: rise * (1 - t) + 0.008, z: s * half * t, rx: s * (turn - 0.09) });
    }
  k.add(cylinder(0.02, 0.02, long + 0.02, 6), tone(colour, 0.8), { y: rise + 0.012, rz: HALF });
}

function house(k: Kit, roof: number): void {
  const [w, d, h] = [0.5, 0.36, 0.22];
  k.add(box(w + 0.03, 0.05, d + 0.03), FOOT, { y: 0.025 }).add(box(w, h, d), PLASTER, { y: h / 2 });
  k.group({ y: h, ry: HALF }, () => k.add(plate([[-d / 2, 0], [d / 2, 0], [0, 0.165]], w), PLASTER));
  // The timber frame: posts, rails, and braces on the long sides.
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.add(box(0.036, h, 0.036), TIMBER, { x: (x * w) / 2, y: h / 2, z: (z * d) / 2 });
  for (const z of [-1, 1]) {
    k.add(box(w, 0.028, 0.016), TIMBER, { y: h - 0.01, z: (z * d) / 2 + z * 0.006 });
    k.add(box(0.026, 0.19, 0.016), TIMBER, { x: 0.19, y: 0.135, z: (z * d) / 2 + z * 0.004, rz: 0.55 });
  }
  for (const x of [-1, 1]) k.add(box(0.016, 0.028, d), TIMBER, { x: (x * w) / 2 + x * 0.006, y: h - 0.01 }).add(box(0.016, 0.16, 0.028), TIMBER, { x: (x * w) / 2 + x * 0.004, y: h + 0.07 });
  // Door with a step, and windows with shutters.
  k.add(box(0.1, 0.165, 0.02), 0x9b5a34, { x: -0.12, y: 0.085, z: d / 2 + 0.006 }).add(box(0.13, 0.02, 0.05), FOOT, { x: -0.12, y: 0.182, z: d / 2 + 0.014 }).add(box(0.14, 0.025, 0.07), FOOT, { x: -0.12, y: 0.012, z: d / 2 + 0.04 }).add(rock(0.009), 0xf0c14e, { x: -0.085, y: 0.085, z: d / 2 + 0.02 });
  const pane = (x: number, z: number, ry: number): void =>
    void k.group({ x, y: 0.135, z, ry }, () => {
      k.add(box(0.075, 0.075, 0.012), LIGHT, { glow: true }).add(box(0.012, 0.075, 0.018), TIMBER).add(box(0.1, 0.014, 0.03), TIMBER, { y: -0.044 });
      for (const s of [-1, 1]) k.add(box(0.032, 0.085, 0.014), 0x5f9a86, { x: s * 0.056, z: 0.003 });
    });
  pane(0.065, d / 2 + 0.006, 0);
  pane(-0.05, -d / 2 - 0.006, Math.PI);
  pane(w / 2 + 0.006, 0, HALF);
  k.group({ y: h - 0.012 }, () => gable(k, w + 0.1, d / 2 + 0.055, 0.215, roof));
  k.add(box(0.075, 0.2, 0.075), 0xa99c90, { x: 0.13, y: 0.4, z: -0.085 }).add(box(0.095, 0.025, 0.095), 0xc2b6a8, { x: 0.13, y: 0.5, z: -0.085 });
}

function temple(k: Kit): void {
  k.add(box(0.72, 0.035, 0.6), 0xc9c2b2, { y: 0.017 }).add(box(0.64, 0.035, 0.52), 0xdbd4c4, { y: 0.05 }).add(box(0.42, 0.24, 0.3), MARBLE, { y: 0.18, z: -0.04 });
  for (const x of [-0.25, -0.085, 0.085, 0.25]) for (const z of x === -0.25 || x === 0.25 ? [-0.2, 0, 0.2] : [0.2]) k.add(lathe([[0.034, 0], [0.026, 0.03], [0.023, 0.2], [0.034, 0.24]], 5, { ends: ["open", "open"] }), 0xfaf5ea, { x, y: 0.065, z });
  k.add(box(0.62, 0.035, 0.5), 0xdbd4c4, { y: 0.318 });
  k.group({ y: 0.335, ry: HALF }, () => k.add(plate([[-0.25, 0], [0.25, 0], [0, 0.13]], 0.56), MARBLE));
  k.group({ y: 0.332 }, () => gable(k, 0.62, 0.275, 0.14, 0x6fae9f));
  k.add(box(0.11, 0.17, 0.02), 0xa9743c, { y: 0.15, z: 0.112 }).add(rock(0.036, 1), 0xffd86b, { y: 0.525, glow: true });
}

function keep(k: Kit): void {
  k.add(box(0.5, 0.05, 0.5), 0x9b9588, { y: 0.025 }).add(box(0.42, 0.36, 0.42), (_x, y) => tone(0xb9b3a8, y > 0 ? 1 : 0.86), { y: 0.18 });
  k.add(box(0.48, 0.04, 0.48), 0xd2ccbe, { y: 0.375 });
  for (let i = 0; i < 4; i++) {
    k.group({ ry: i * HALF }, () => {
      for (const x of [-0.2, -0.067, 0.067]) k.add(box(0.075, 0.07, 0.055), 0xd2ccbe, { x, y: 0.43, z: 0.21 });
      k.add(box(0.05, 0.09, 0.012), LIGHT, { x: 0.1, y: 0.24, z: 0.212, glow: true }).add(box(0.07, 0.02, 0.03), 0xd2ccbe, { x: 0.1, y: 0.188, z: 0.212 });
      // Single stones stand out of the plaster.
      for (const [n, [x, y, w]] of ([[-0.13, 0.3, 0.07], [0.02, 0.32, 0.06], [0.1, 0.12, 0.08], [-0.15, 0.075, 0.05], [0.12, 0.34, 0.05], [0.035, 0.07, 0.05]] as const).entries()) k.add(faces([[[x - w / 2, y - 0.017, 0], [x + w / 2, y - 0.017, 0], [x + w / 2, y + 0.017, 0], [x - w / 2, y + 0.017, 0]]]), tone(0xb9b3a8, 0.88 + chance(n, i) * 0.3), { z: 0.2112 });
      for (const y of [0.09, 0.19, 0.29]) k.add(box(0.06, 0.055, 0.06), 0xcac3b5, { x: 0.192, y, z: 0.192 });
    });
  }
  k.add(box(0.13, 0.19, 0.02), 0x94643a, { x: -0.06, y: 0.1, z: 0.215 }).add(box(0.13, 0.02, 0.026), 0x6e757e, { x: -0.06, y: 0.13, z: 0.217 });
  // Crossed swords over the door say what it is.
  for (const s of [-1, 1]) k.add(box(0.15, 0.018, 0.012), 0xd4dbe3, { x: -0.06, y: 0.265, z: 0.218, rz: s * 0.7, shine: 1 });
}

export const townModel = (kind: TownKind, variant = 0): ModelGeometry => scenic((k) => (kind === "keep" ? keep(k) : kind === "temple" ? temple(k) : house(k, ROOFS[variant % ROOFS.length]!)));

/** The paving of a city block: one cell of flagstones, flat on the ground. */
export const pavingModel = (): ModelGeometry =>
  scenic((k) => {
    k.add(box(1, 0.012, 1), 0x8b8475, { y: 0.008 });
    // Stones in units of an eighth of a cell: x, z, width, depth.
    const stones = [[0, 0, 3, 2], [3, 0, 2, 3], [5, 0, 3, 2], [0, 2, 2, 3], [2, 3, 3, 2], [2, 2, 1, 1], [5, 2, 2, 2], [7, 2, 1, 3], [5, 4, 2, 2], [0, 5, 3, 3], [3, 5, 2, 1], [3, 6, 2, 2], [5, 6, 3, 2], [7, 5, 1, 1]] as const;
    stones.forEach(([x, z, w, d], i) => {
      const [sx, sz] = [w / 8 - 0.018, d / 8 - 0.018];
      k.add(plate([[-sx / 2, -sz / 2], [sx / 2, -sz / 2], [sx / 2, sz / 2], [-sx / 2, sz / 2]], 0.022, 0.007), tone(0xc0b7a4, 0.86 + chance(i, 12) * 0.22), { x: (x + w / 2) / 8 - 0.5, y: 0.021, z: (z + d / 2) / 8 - 0.5, rx: HALF });
    });
  });
