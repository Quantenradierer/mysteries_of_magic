import { describe, expect, it } from "vitest";
import { MapTiles } from "./map-tiles";

// 40 × 20 tiles: 3 chunks across, 2 down.
const model = (visible: number[]) => ({ width: 40, height: 20, terrain: new Map([[0, 1], [1, 1], [39, 2]]), visible });

describe("MapTiles", () => {
  it("draws every chunk first, then only the chunks whose tiles changed", () => {
    const tiles = new MapTiles();
    expect(tiles.update(model([0]))).toHaveLength(6);
    expect(tiles.stats()).toEqual({ redraws: 6, lastRedrawn: tiles.stats().lastRedrawn });
    // Tiles 0 and 39 sit on the chunk border and the map wraps, so the neighbouring chunk is redrawn too.
    expect(tiles.update(model([1]))).toEqual(["0,0", "2,0"]);
    expect(tiles.update(model([1, 39]))).toEqual(["0,0", "2,0"]);
    expect(tiles.stats()).toEqual({ redraws: 10, lastRedrawn: ["0,0", "2,0"] });
  });

  it("redraws the chunk of a new road, although its terrain stays the same", () => {
    const tiles = new MapTiles();
    tiles.update(model([0]));
    expect(tiles.update({ ...model([0]), ways: new Map([[5 * 40 + 20, 1]]) })).toEqual(["1,0"]);
    expect(tiles.update({ ...model([0]), ways: new Map([[5 * 40 + 20, 1]]) })).toEqual([]);
    // Two tiles from the border, new art reaches into the next chunk; fog alone does not.
    expect(tiles.update({ ...model([0]), ways: new Map([[5 * 40 + 17, 1]]) })).toEqual(["0,0", "1,0"]);
  });

  it("names the fog of a tile and knows the terrain of explored tiles only", () => {
    const tiles = new MapTiles();
    expect(() => tiles.fogAt(0, 0)).toThrow();
    tiles.update(model([0]));
    expect(tiles.fogAt(0, 0)).toBe("visible");
    expect(tiles.fogAt(5, 5)).toBe("unexplored");
    expect(tiles.terrainAt(39, 0)).toBe(2);
    expect(tiles.terrainAt(5, 5)).toBeUndefined();
  });
});
