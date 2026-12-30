// The pure part of the 3D battlefield: ground heights and colours, formations, wall shapes and what kind of shot
// a unit fires. It draws nothing, so the tests need no canvas. One cell is one unit; x runs along the rows, z down them.
import type { BattleView, Field } from "client-sdk";
import { finished } from "../map3d/figures";
import type { Look } from "../map3d/looks";
import { SOLARIUS, LUNARIUS } from "../map3d/relief";
import { type PlaneName, terrainId, tileHash } from "../terrain-art";
import type { Cell } from "../battle-geometry";

/** How far the country goes on around the field, in cells. */
export const APRON = 16;

type Rgb = readonly [number, number, number];
/** On the battlefield water is a surface to stand ships on, not a sea bed. */
const COLOURS: Record<PlaneName, Record<string, Rgb>> = {
  solarius: { ...SOLARIUS, ocean: [44, 104, 146], shore: [82, 152, 166], river: [104, 154, 84] },
  lunarius: { ...LUNARIUS, ocean: [46, 42, 112], shore: [78, 74, 168] },
};
/** How high the country rises behind the field. */
const RISE: Record<string, number> = { ocean: 0, shore: 0, river: 0.2, swamp: 0.15, desert: 0.7, grassland: 0.5, tundra: 0.6, forest: 0.6, hills: 1.6, mountains: 2.6, volcano: 2.4 };

const lattice = (x: number, z: number): number => tileHash("solarius", x + 512, z + 512) / 4294967296;
const smooth = (t: number): number => t * t * (3 - 2 * t);
function noise(x: number, z: number): number {
  const [i, j] = [Math.floor(x), Math.floor(z)];
  const [u, v] = [smooth(x - i), smooth(z - j)];
  const [a, b, c, d] = [lattice(i, j), lattice(i + 1, j), lattice(i, j + 1), lattice(i + 1, j + 1)];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** The terrain of a cell; outside the field, of the nearest cell on its edge. */
export function terrainOfCell(field: Pick<Field, "width" | "height" | "terrain">, x: number, y: number): string {
  const cx = Math.min(field.width - 1, Math.max(0, x));
  const cy = Math.min(field.height - 1, Math.max(0, y));
  return terrainId(field.terrain[cy * field.width + cx] ?? 0) ?? "grassland";
}

/** The ground at a point: its height and its sRGB colour (0 to 1). The field itself is almost flat. */
export function battleGround(field: Pick<Field, "width" | "height" | "terrain">, x: number, z: number, plane: PlaneName = "solarius"): { height: number; colour: [number, number, number] } {
  const outside = Math.hypot(Math.max(0, -x, x - field.width), Math.max(0, -z, z - field.height));
  // Bent borders between two kinds of ground.
  const bx = x + (noise(x * 1.7, z * 1.7) - 0.5) * 0.9;
  const bz = z + (noise(x * 1.7 + 40, z * 1.7) - 0.5) * 0.9;
  const [cx, cz] = [Math.floor(bx), Math.floor(bz)];
  let sum = 0;
  let rise = 0;
  const colour: [number, number, number] = [0, 0, 0];
  for (let j = cz - 1; j <= cz + 1; j++)
    for (let i = cx - 1; i <= cx + 1; i++) {
      const id = terrainOfCell(field, i, j);
      const w = Math.exp(-((i + 0.5 - bx) ** 2 + (j + 0.5 - bz) ** 2) * 6) + 1e-9;
      sum += w;
      rise += (RISE[id] ?? 0) * w;
      const c = COLOURS[plane][id] ?? COLOURS[plane].grassland!;
      for (let k = 0; k < 3; k++) colour[k]! += (c[k]! / 255) * w;
    }
  rise /= sum;
  const far = smooth(Math.min(1, Math.max(0, outside - 0.5) / (APRON * 0.8)));
  const flat = Math.min(1, rise * 20);
  const height = flat * noise(x * 2, z * 2) * 0.03 + rise * far * (0.45 + noise(x * 0.35, z * 0.35) * 0.9);
  return { height, colour: [colour[0] / sum, colour[1] / sum, colour[2] / sum] };
}

export interface Formation {
  /** The size of each figure against its model. */
  scale: number;
  /** Where the figures stand around the middle of the cell; the stack faces +z. */
  spots: { x: number; z: number }[];
}

/** Up to nine figures in ranks, the front rank full. With `maxCount`, surviving figures keep their original size and spots. */
export function formation3d(count: number, maxCount = count): Formation {
  const n = Math.max(0, Math.min(9, Math.floor(count)));
  const max = Math.max(n, Math.min(9, Math.floor(maxCount)));
  if (max <= 1) return { scale: 1, spots: n === 1 ? [{ x: 0, z: 0 }] : [] };
  const cols = max <= 4 ? 2 : 3;
  const rows = Math.ceil(max / cols);
  const [dx, dz] = cols === 2 ? [0.4, 0.42] : [0.29, 0.3];
  const spots: { x: number; z: number }[] = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, max - row * cols);
    spots.push({ x: ((i % cols) - (inRow - 1) / 2) * dx, z: ((rows - 1) / 2 - row) * dz });
  }
  return { scale: max === 2 ? 0.76 : cols === 2 ? 0.7 : 0.68, spots };
}

/** For a unit whose figures are parts of one model (the heads of a hydra): how many that model has. Else 0. */
export const partsOf = (kind: string | undefined): number => finished(nameOf(kind))?.whole ?? 0;
/** The number of models drawn: a unit that is one model stands until its last figure falls. */
export const figuresDrawn = (kind: string | undefined, figures: number): number => (figures > 0 && partsOf(kind) > 0 ? 1 : figures);

/** Which sides of a wall cell go on as wall: 1 north, 2 east, 4 south, 8 west. */
export function wallMask(field: Pick<Field, "width" | "height" | "walls">, cell: Cell): number {
  const wall = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < field.width && y < field.height && (field.walls?.[y * field.width + x] ?? 0) !== 0;
  return (wall(cell.x, cell.y - 1) ? 1 : 0) | (wall(cell.x + 1, cell.y) ? 2 : 0) | (wall(cell.x, cell.y + 1) ? 4 : 0) | (wall(cell.x - 1, cell.y) ? 8 : 0);
}
/** A wall that runs straight on; every other shape gets a tower. */
export const straightWall = (mask: number): boolean => mask === 5 || mask === 10;

export type ShotKind = "arrow" | "stone" | "boulder" | "axe" | "spear" | "bolt" | "hex" | "breath" | "lightning";
const nameOf = (unit: string | undefined): string => unit?.slice(unit.indexOf("/") + 1) ?? "";
const ARROWS = /(bowmen$|^(thalindra|riven|centaurs|galley|titus|pegasai|rangers|kiri)$)/;
const BOULDERS = /^(air-ship|catapult|colossus|fire-giant|mortar|stone-giant|warship)$/;
/** What a unit shoots over a distance: by its content ID where that is known, else by its body. The tests compare it with the content. */
export function shotOf(look: Look, unit?: string): ShotKind {
  const name = nameOf(unit);
  if (name === "slingers") return "stone";
  if (name === "storm-giant") return "lightning";
  if (BOULDERS.test(name)) return "boulder";
  if (ARROWS.test(name)) return "arrow";
  // The dark elves' magic is violet, like the stones on their weapons and the warlocks' fire.
  if (/^(dark-elves-.*|warlocks|nightmares)$/.test(name)) return "hex";
  if (name) return "bolt";
  if (look.body === "engine" || look.body === "giant" || look.body === "airship" || look.body === "ship") return "boulder";
  if (look.body === "bow" || look.body === "rider" || look.body === "spear" || look.body === "sword") return "arrow";
  return "bolt";
}
/** What a unit throws or breathes at a neighbour before it strikes, or undefined for most. */
export function strikeShotOf(unit: string | undefined): ShotKind | undefined {
  const name = nameOf(unit);
  if (/^(clansfolk-(cavalry|spearmen|swordsmen)|berserkers|torvald|urgok)$/.test(name)) return "axe";
  if (name === "astrid") return "spear";
  if (/^(chimeras|ember-wyverns|sea-leviathan|claw|elder-wyrm|hell-hounds|hydra|iron-beetle|drakes-(engineers|halberdiers|spearmen|swordsmen))$/.test(name)) return "breath";
  if (name === "storm-drake") return "lightning";
  return undefined;
}

/** The way every stack looks at first: to the middle of the other side. */
export function firstFacing(view: Pick<BattleView, "combatants">, unit: { side: number; at: Cell }): number {
  const foes = view.combatants.filter((c) => c.side !== unit.side);
  if (foes.length === 0) return unit.side === 0 ? 0 : Math.PI;
  const mean = (f: (c: { at: Cell }) => number): number => foes.reduce((sum, c) => sum + f(c), 0) / foes.length;
  return Math.atan2(mean((c) => c.at.x) - unit.at.x, mean((c) => c.at.y) - unit.at.y);
}
