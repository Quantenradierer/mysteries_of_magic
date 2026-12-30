// The shape of a terrain edge piece: where a higher terrain reaches into a lower tile (docs/art/terrain.md section 4).
// Pure and import-free: the asset pipeline imports this very file to name and draw the pieces the renderer asks for.

/** Where a higher terrain touches a tile. Side bits: 1 = N, 2 = E, 4 = S, 8 = W. Corner bits: 1 = NW, 2 = NE, 4 = SE, 8 = SW. */
export interface EdgeShape {
  sides: number;
  /** Corners touched by the diagonal neighbour alone; one beside a set side is part of that side. */
  corners: number;
}

/** The two sides that meet at each corner, by corner index. */
export const CORNER_SIDES = [8 | 1, 1 | 2, 2 | 4, 4 | 8];

/** The edge shape of a tile, from the terrain test of its eight neighbours; undefined when none matches. */
export function edgeShape(isT: (dx: number, dy: number) => boolean): EdgeShape | undefined {
  const bits = (tests: boolean[]): number => tests.reduce((m, t, i) => (t ? m | (1 << i) : m), 0);
  const sides = bits([isT(0, -1), isT(1, 0), isT(0, 1), isT(-1, 0)]);
  const diagonals = [isT(-1, -1), isT(1, -1), isT(1, 1), isT(-1, 1)];
  const corners = bits(diagonals.map((t, i) => t && (sides & CORNER_SIDES[i]!) === 0));
  return sides === 0 && corners === 0 ? undefined : { sides, corners };
}

/** The shape's segment in a frame key: `terrain/<id>/edge/<sides>-<corners>`. */
export function shapeKey(s: EdgeShape): string {
  return `${s.sides}-${s.corners}`;
}

/** Every shape a tile can have: 46. */
export function allEdgeShapes(): EdgeShape[] {
  const out: EdgeShape[] = [];
  for (let sides = 0; sides < 16; sides++)
    for (let corners = 0; corners < 16; corners++) {
      if (sides === 0 && corners === 0) continue;
      if (CORNER_SIDES.every((s, i) => (corners & (1 << i)) === 0 || (sides & s) === 0)) out.push({ sides, corners });
    }
  return out;
}
