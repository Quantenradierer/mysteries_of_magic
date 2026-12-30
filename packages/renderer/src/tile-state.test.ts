import { describe, expect, it } from "vitest";
import { dirtyChunks, fogLevel, tileStates, UNEXPLORED } from "./tile-state";

const W = 60;
const H = 40;

describe("tile states", () => {
  it("is unexplored where the seat knows no terrain, and combines terrain with fog otherwise", () => {
    const states = tileStates(W, H, new Map([[5, 2]]), [5]);
    expect(states[0]).toBe(UNEXPLORED);
    expect(fogLevel(states[5])).toBe(2); // visible
    const remembered = tileStates(W, H, new Map([[5, 2]]), []);
    expect(fogLevel(remembered[5])).toBe(1);
    expect(fogLevel(UNEXPLORED)).toBe(0);
  });

  it("changes when the terrain or the fog level changes", () => {
    const a = tileStates(W, H, new Map([[5, 2]]), [5]);
    const b = tileStates(W, H, new Map([[5, 3]]), [5]);
    const c = tileStates(W, H, new Map([[5, 2]]), []);
    expect(a[5]).not.toBe(b[5]);
    expect(a[5]).not.toBe(c[5]);
  });
});

describe("dirty chunks", () => {
  it("is every chunk on the first draw", () => {
    const next = tileStates(W, H, new Map(), []);
    expect(dirtyChunks(undefined, next, W, H)).toHaveLength(12);
  });

  it("is only the chunks whose tiles changed", () => {
    const before = tileStates(W, H, new Map([[3, 0]]), [3]);
    // A unit moves from tile 3 to tile 5 on row 0: tiles in chunk 0,0 change, nothing else.
    const after = tileStates(W, H, new Map([[3, 0], [5, 0]]), [5]);
    expect(dirtyChunks(before, after, W, H)).toEqual(["0,0"]);
  });

  it("is empty when nothing changed", () => {
    const a = tileStates(W, H, new Map([[3, 0]]), [3]);
    const b = tileStates(W, H, new Map([[3, 0]]), [3]);
    expect(dirtyChunks(a, b, W, H)).toEqual([]);
  });

  it("finds changes in the partial chunks at the map's edges", () => {
    const before = tileStates(W, H, new Map(), []);
    const after = tileStates(W, H, new Map([[59 + 39 * W, 1]]), [59 + 39 * W]);
    // The corner tile also dirties the chunk across the east-west wrap (edges and feature overhang read it).
    expect(dirtyChunks(before, after, W, H)).toEqual(["0,2", "3,2"]);
  });

  it("dirties the chunk below when a tile on the bottom row of a chunk changes, and only that one for an inner tile", () => {
    const before = tileStates(W, H, new Map(), []);
    const border = tileStates(W, H, new Map([[20 + 15 * W, 1]]), [20 + 15 * W]);
    expect(dirtyChunks(before, border, W, H)).toEqual(["1,0", "1,1"]);
    const inner = tileStates(W, H, new Map([[20 + 21 * W, 1]]), [20 + 21 * W]);
    expect(dirtyChunks(before, inner, W, H)).toEqual(["1,1"]);
  });
});
