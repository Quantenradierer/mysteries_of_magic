// The battlefield's pure geometry (T-045): cells from pointer positions, the eight neighbours of a
// cell on the field, and the combatant on a cell. No canvas: these run under Vitest as they are.
import { describe, expect, it } from "vitest";
import type { BattleView, CombatantView } from "client-sdk";
import { Hover, ISO_H, ISO_PAD, ISO_W, cellAt, cellCentre, cellDiamond, cityBlockCells, combatantAt, hoverKind, isoSize, neighbours, structurePlacements, wallCells } from "./battle-geometry";

const combatant = (unit: number, x: number, y: number, side: number): CombatantView => ({
  unit,
  side,
  at: { x, y },
  moves: 2,
  waiting: false,
  done: false,
  figures: 1,
  wounds: 0,
  hits: 1,
  melee: 0,
  defence: 0,
  struck: false,
  ammo: 0,
});

const view = {
  battle: 1,
  x: 3,
  y: 0,
  field: { width: 6, height: 6, terrain: new Array(36).fill(0) },
  sides: [
    { seat: 1, units: [2] },
    { seat: 0, units: [3] },
  ],
  active: 0,
  turn: 1,
  combatants: [combatant(2, 1, 0, 0), combatant(3, 1, 5, 1)],
} as BattleView;

describe("battle geometry", () => {
  it("projects cells as isometric diamonds and picks them back, and nothing off the field", () => {
    const size = isoSize(6, 6);
    expect(size).toEqual({ width: 6 * ISO_W, height: 6 * ISO_H + ISO_PAD });
    // Every cell's centre picks that cell, and the diamond's corners lie on its centre's axes.
    for (let y = 0; y < 6; y++) {
      for (let x = 0; x < 6; x++) {
        const c = cellCentre({ x, y }, 6);
        expect(cellAt(c.x, c.y, 6, 6)).toEqual({ x, y });
        const d = cellDiamond({ x, y }, 6);
        expect([d[0], d[2], d[5], d[6]]).toEqual([c.x, c.x + ISO_W / 2, c.y + ISO_H / 2, c.x - ISO_W / 2]);
      }
    }
    // Neighbouring cells along x step down-right, along y step down-left.
    const o = cellCentre({ x: 2, y: 2 }, 6);
    expect(cellCentre({ x: 3, y: 2 }, 6)).toEqual({ x: o.x + ISO_W / 2, y: o.y + ISO_H / 2 });
    expect(cellCentre({ x: 2, y: 3 }, 6)).toEqual({ x: o.x - ISO_W / 2, y: o.y + ISO_H / 2 });
    // The corners of the canvas lie outside the diamond.
    expect(cellAt(1, 1, 6, 6)).toBeUndefined();
    expect(cellAt(size.width - 1, size.height - 1, 6, 6)).toBeUndefined();
    expect(cellAt(-1, 30, 6, 6)).toBeUndefined();
  });

  it("names the hover marker: step, melee, ranged, breach, friendly switch, or an invalid cell", () => {
    const sel = { unit: 2, reach: [{ x: 1, y: 1 }], targets: [3] };
    expect(hoverKind(view, sel, { x: 1, y: 1 })).toBe(Hover.Move);
    expect(hoverKind(view, sel, { x: 1, y: 5 })).toBe(Hover.Melee);
    expect(hoverKind(view, { ...sel, ranged: true }, { x: 1, y: 5 })).toBe(Hover.Ranged);
    expect(hoverKind(view, { unit: 2, rangedTargets: [3] }, { x: 1, y: 5 })).toBe(Hover.Ranged);
    expect(hoverKind(view, { unit: 2, breachCells: [{ x: 2, y: 2 }] }, { x: 2, y: 2 })).toBe(Hover.Breach);
    // A breachable wall answers Breach even when the cell is also in the step reach ().
    expect(hoverKind(view, { unit: 2, reach: [{ x: 2, y: 2 }], breachCells: [{ x: 2, y: 2 }] }, { x: 2, y: 2 })).toBe(Hover.Breach);
    expect(hoverKind(view, sel, { x: 1, y: 0 })).toBe(Hover.None);
    expect(hoverKind(view, sel, { x: 4, y: 4 })).toBe(Hover.Invalid);
    expect(hoverKind(view, { ...sel, unit: undefined }, { x: 4, y: 4 })).toBe(Hover.None);
    expect(hoverKind(view, sel, undefined)).toBe(Hover.None);
    expect(hoverKind(view, { targets: [3], cast: "enemy" }, { x: 1, y: 5 })).toBe(Hover.Cast);
    expect(hoverKind(view, { targets: [3], cast: "enemy" }, { x: 1, y: 0 })).toBe(Hover.Invalid);
    expect(hoverKind(view, { targets: [2], cast: "friendly" }, { x: 1, y: 0 })).toBe(Hover.Cast);
  });

  it("lists the eight neighbours of a cell that lie on the field", () => {
    expect(neighbours({ x: 2, y: 2 }, 6, 6)).toHaveLength(8);
    expect(neighbours({ x: 0, y: 0 }, 6, 6)).toEqual([
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ]);
    // The field does not wrap.
    expect(neighbours({ x: 5, y: 5 }, 6, 6)).toHaveLength(3);
  });

  it("finds the combatant standing on a cell", () => {
    expect(combatantAt(view, { x: 1, y: 0 })?.unit).toBe(2);
    expect(combatantAt(view, { x: 1, y: 1 })).toBeUndefined();
  });

  it("extracts standing wall cells and places city structures inside the city block", () => {
    const walls = new Array(36).fill(0);
    walls[1 * 6 + 1] = 1;
    walls[1 * 6 + 2] = 1;
    walls[1 * 6 + 3] = 1;
    const field = { width: 6, height: 6, walls };
    expect(wallCells(field)).toEqual([
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 3, y: 1 },
    ]);
    expect(cityBlockCells(field, [1, 1, 3])).toHaveLength(9);
    const placed = structurePlacements(field, [1, 1, 3], ["test:building/city-walls", "test:building/shrine", "test:building/granary"]);
    expect(placed).toHaveLength(2);
    expect(placed[0]).toEqual({ cell: { x: 2, y: 2 }, building: "test:building/shrine" });
    expect(placed.every((p) => walls[p.cell.y * 6 + p.cell.x] === 0)).toBe(true);
  });
});
