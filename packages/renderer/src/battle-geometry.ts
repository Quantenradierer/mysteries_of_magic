// The battlefield's geometry (T-045): pure functions over the field the seat's battle view gives.
// Cells are whole tiles of the battle, not overland tiles; the field never wraps.
import type { BattleView, CombatantView, Field } from "client-sdk";

/** Pixels per battlefield cell on screen. */
export const CELL_PX = 48;

export interface Cell {
  x: number;
  y: number;
}

/** Isometric diamond tile size (T-830a): a cell is a 2:1 diamond, `ISO_W` wide and `ISO_H` tall. */
export const ISO_W = 64;
export const ISO_H = 32;
/** Headroom above the field so tall walls and figures at the back row are not cut off. */
export const ISO_PAD = 28;

/** The canvas size of a `width` x `height` field projected as an isometric diamond. */
export function isoSize(width: number, height: number): { width: number; height: number } {
  return { width: ((width + height) * ISO_W) / 2, height: ((width + height) * ISO_H) / 2 + ISO_PAD };
}

/** The canvas point at the centre of `cell`'s diamond on a `height`-row field. */
export function cellCentre(cell: Cell, height: number): { x: number; y: number } {
  return {
    x: ((cell.x - cell.y + height) * ISO_W) / 2,
    y: ISO_PAD + ((cell.x + cell.y + 1) * ISO_H) / 2,
  };
}

/** The four corners of `cell`'s diamond: top, right, bottom, left. */
export function cellDiamond(cell: Cell, height: number): [number, number, number, number, number, number, number, number] {
  const c = cellCentre(cell, height);
  return [c.x, c.y - ISO_H / 2, c.x + ISO_W / 2, c.y, c.x, c.y + ISO_H / 2, c.x - ISO_W / 2, c.y];
}

/** The cell under a point of the canvas (isometric diamonds), or undefined off the field. */
export function cellAt(px: number, py: number, width: number, height: number): Cell | undefined {
  const u = (px - (height * ISO_W) / 2) / (ISO_W / 2);
  const v = (py - ISO_PAD) / (ISO_H / 2);
  const x = Math.floor((u + v) / 2);
  const y = Math.floor((v - u) / 2);
  return x >= 0 && y >= 0 && x < width && y < height ? { x, y } : undefined;
}

/** What the pointer would do on a hovered cell: nothing, step, strike in melee, shoot, an invalid cell, breach a wall, or cast a spell. */
export const Hover = { None: 0, Move: 1, Melee: 2, Ranged: 3, Invalid: 4, Breach: 5, Cast: 6 } as const;
export type Hover = (typeof Hover)[keyof typeof Hover];

/** The hover marker for `cell`, from the page's selection: `reach` cells step, `targets` strike/cast or `rangedTargets` shoot. */
export function hoverKind(
  view: BattleView,
  sel: { unit?: number; reach?: readonly Cell[]; targets?: readonly number[]; rangedTargets?: readonly number[]; breachCells?: readonly Cell[]; ranged?: boolean; cast?: "friendly" | "enemy" },
  cell: Cell | undefined,
): Hover {
  if (!cell || (sel.unit === undefined && !sel.cast)) return Hover.None;
  const there = combatantAt(view, cell);
  if (sel.cast) {
    return there && sel.targets?.includes(there.unit) ? Hover.Cast : Hover.Invalid;
  }
  // A breachable wall answers Breach even when the stack could also step around it ():
  // the breach is the act the wall cell asks for, so it is checked before the step reach.
  if (sel.breachCells?.some((c) => c.x === cell.x && c.y === cell.y)) return Hover.Breach;
  if (sel.reach?.some((r) => r.x === cell.x && r.y === cell.y)) return Hover.Move;
  if (there && sel.rangedTargets?.includes(there.unit)) return Hover.Ranged;
  if (there && sel.targets?.includes(there.unit)) return sel.ranged ? Hover.Ranged : Hover.Melee;
  if (there && there.side === view.active) return Hover.None;
  return Hover.Invalid;
}

/** The cells next to `cell` on a field of `width` × `height`: all eight, where they exist. */
export function neighbours(cell: Cell, width: number, height: number): Cell[] {
  const out: Cell[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const x = cell.x + dx;
      const y = cell.y + dy;
      if (x >= 0 && y >= 0 && x < width && y < height) out.push({ x, y });
    }
  }
  return out;
}

/** The combatant standing on `cell`, if one does. */
export function combatantAt(view: BattleView, cell: Cell): CombatantView | undefined {
  return view.combatants.find((c) => c.at.x === cell.x && c.at.y === cell.y);
}

/** One city structure placed on an interior cell of a city battlefield (T-113). */
export interface StructurePlacement {
  cell: Cell;
  building: string;
}

/** Every standing city wall cell on `field` (CMB-12, T-113), row-major. */
export function wallCells(field: Pick<Field, "width" | "height" | "walls">): Cell[] {
  const walls = field.walls ?? [];
  const out: Cell[] = [];
  for (let y = 0; y < field.height; y++) {
    for (let x = 0; x < field.width; x++) {
      if ((walls[y * field.width + x] ?? 0) !== 0) out.push({ x, y });
    }
  }
  return out;
}

/** Every in-bounds cell of a city block `[x, y, size]` on `field`. */
export function cityBlockCells(field: Pick<Field, "width" | "height">, block: readonly [number, number, number]): Cell[] {
  const [bx, by, size] = block;
  const out: Cell[] = [];
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) {
      const x = bx + dx;
      const y = by + dy;
      if (x >= 0 && y >= 0 && x < field.width && y < field.height) out.push({ x, y });
    }
  }
  return out;
}

/**
 * Deterministic cells for city structures inside the city block (T-113): places each non-wall
 * building on an interior non-wall cell so walls and structures are drawn clearly on the field.
 */
export function structurePlacements(
  field: Pick<Field, "width" | "height" | "walls">,
  block: readonly [number, number, number],
  buildings: readonly string[],
): StructurePlacement[] {
  const [bx, by, size] = block;
  const walls = field.walls ?? [];
  const isWall = (x: number, y: number): boolean => (walls[y * field.width + x] ?? 0) !== 0;
  const interior: Cell[] = [];
  const edge: Cell[] = [];
  for (let dy = 0; dy < size; dy++) {
    for (let dx = 0; dx < size; dx++) {
      const x = bx + dx;
      const y = by + dy;
      if (x < 0 || y < 0 || x >= field.width || y >= field.height || isWall(x, y)) continue;
      if (dx > 0 && dy > 0 && dx < size - 1 && dy < size - 1) interior.push({ x, y });
      else edge.push({ x, y });
    }
  }
  const slots = [...interior, ...edge];
  const structures = buildings.filter((b) => !b.endsWith("/city-walls"));
  const out: StructurePlacement[] = [];
  for (let i = 0; i < structures.length && i < slots.length; i++) {
    out.push({ cell: slots[i]!, building: structures[i]! });
  }
  return out;
}
